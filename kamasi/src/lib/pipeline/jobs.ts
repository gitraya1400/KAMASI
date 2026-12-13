import crypto from "node:crypto";
import { ensureDatabaseReady, parseJsonField, type DbExecutor } from "@/lib/db";
import { statusTextFromLevel } from "@/lib/siagaops/status";
import { getServerConfig } from "@/lib/env";
import { fetchMagmaV2 } from "@/lib/magma/client";
import { entriPemicu, parseCapFeedXml } from "@/lib/pipeline/capParser";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import {
  kejadianTerlaluLama,
  recordAndDispatchAlert,
  recordVolcanoLevelChanges,
  rekomendasiVarBerubah,
  urutkanKejadian,
} from "@/lib/pipeline/changeDetector";
import { stripHtmlToText } from "@/lib/security";

export type PipelineJobName =
  | "cap_poll"
  | "ingest_latest"
  | "ingest_status"
  | "ingest_var_ref"
  | "ingest_area";

declare global {
  var __kamasiActiveJobLocks: Map<string, Promise<JobRunResult>> | undefined;
  var __kamasiWorkerStarted: boolean | undefined;
  var __kamasiWorkerIntervals: Array<ReturnType<typeof setInterval>> | undefined;
}

export interface JobRunResult {
  job: PipelineJobName;
  ok: boolean;
  mode: "live" | "snapshot";
  recordsProcessed: number;
  alertsCreated: number;
  message: string;
  ranAt: string;
}

function getJobLocks(): Map<string, Promise<JobRunResult>> {
  if (!globalThis.__kamasiActiveJobLocks) {
    globalThis.__kamasiActiveJobLocks = new Map();
  }
  return globalThis.__kamasiActiveJobLocks;
}

async function logRawProvenance(endpoint: string, cacheKey: string, payload: unknown): Promise<void> {
  const db = await ensureDatabaseReady();
  const payloadJson = JSON.stringify(payload);
  const sha256 = crypto.createHash("sha256").update(payloadJson).digest("hex");
  await db.execute(
    `
    INSERT INTO magma_raw (endpoint, cache_key, http_status, sha256, payload_json, fetched_at)
    VALUES ($1, $2, 200, $3, $4, $5)
    `,
    [endpoint, cacheKey, sha256, payloadJson.slice(0, 50_000), new Date().toISOString()]
  );
}

async function updateJobState(
  jobName: string,
  status: "ok" | "error" | "running" | "skipped",
  message: string,
  success: boolean
): Promise<void> {
  const db = await ensureDatabaseReady();
  const now = new Date().toISOString();
  await db.execute(
    `
    INSERT INTO sync_state (job_name, last_attempt_at, last_success_at, status, message, consecutive_errors)
    VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (job_name) DO UPDATE SET
      last_attempt_at = EXCLUDED.last_attempt_at,
      last_success_at = CASE WHEN $7::boolean THEN EXCLUDED.last_success_at ELSE sync_state.last_success_at END,
      status = EXCLUDED.status,
      message = EXCLUDED.message,
      consecutive_errors = CASE WHEN $7::boolean THEN 0 ELSE sync_state.consecutive_errors + 1 END
    `,
    [jobName, now, success ? now : null, status, message, success ? 0 : 1, success]
  );
}

async function executeCapPoll(): Promise<JobRunResult> {
  const cfg = getServerConfig();
  const db = await ensureDatabaseReady();
  const ranAt = new Date().toISOString();

  if (cfg.dataMode !== "live") {
    return {
      job: "cap_poll",
      ok: true,
      mode: "snapshot",
      recordsProcessed: 0,
      alertsCreated: 0,
      message: "Mode Snapshot aktif; polling CAP feed dilewati.",
      ranAt,
    };
  }

  await updateJobState("cap_poll", "running", "Memeriksa /api/public/cap/feed", false);
  try {
    const resp = await fetch(`${cfg.magmaBaseUrl}/api/public/cap/feed`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) {
      throw new Error(`CAP feed mengembalikan HTTP ${resp.status}`);
    }
    const xml = await resp.text();
    const parsed = parseCapFeedXml(xml);

    // Pembanding: daftar entri pada bacaan feed sebelumnya (disimpan di kv_cache)
    const prevRow = await db.queryOne<{ payload_json: unknown }>(
      "SELECT payload_json FROM kv_cache WHERE cache_key = 'cap_feed_xml'"
    );
    const prevUrn = parseJsonField<{ urnIds?: unknown }>(prevRow?.payload_json, {}).urnIds;
    const urnSebelumnya = Array.isArray(prevUrn) ? new Set(prevUrn.map(String)) : null;
    const idDi = (kind: "VEN" | "VONA") => parsed.entries.filter((e) => e.kind === kind).map((e) => e.externalId);
    const sudahDiDb = new Set<string>([
      ...(await db.query<{ id: string }>("SELECT id FROM vens WHERE id = ANY($1::text[])", [idDi("VEN")])).map((r) => r.id),
      ...(
        await db.query<{ noticenumber: string }>("SELECT noticenumber FROM vonas WHERE noticenumber = ANY($1::text[])", [
          idDi("VONA"),
        ])
      ).map((r) => r.noticenumber),
    ]);
    const unseenCount = entriPemicu(parsed.entries, urnSebelumnya, sudahDiDb).length;

    await db.execute(
      `
      INSERT INTO kv_cache (cache_key, payload_json, fetched_at)
      VALUES ('cap_feed_xml', $1::jsonb, $2)
      ON CONFLICT (cache_key) DO UPDATE SET
        payload_json = EXCLUDED.payload_json,
        fetched_at = EXCLUDED.fetched_at
      `,
      [
        JSON.stringify({
          feedUpdated: parsed.feedUpdated,
          entryCount: parsed.entries.length,
          latestEntries: parsed.entries.slice(0, 5),
          urnIds: parsed.entries.map((e) => e.urnId),
        }),
        ranAt,
      ]
    );

    await updateJobState(
      "cap_poll",
      "ok",
      `CAP feed terbaca (${parsed.entries.length} entri, ${unseenCount} baru).`,
      true
    );

    let alertsCreated = 0;
    if (unseenCount > 0) {
      const latestRes = await runPipelineJob("ingest_latest");
      alertsCreated = latestRes.alertsCreated;
    }

    return {
      job: "cap_poll",
      ok: true,
      mode: "live",
      recordsProcessed: parsed.entries.length,
      alertsCreated,
      message: `CAP feed diperiksa (${parsed.entries.length} entri, ${unseenCount} entri baru).`,
      ranAt,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memeriksa CAP feed";
    await updateJobState("cap_poll", "error", msg, false);
    return {
      job: "cap_poll",
      ok: false,
      mode: "live",
      recordsProcessed: 0,
      alertsCreated: 0,
      message: msg,
      ranAt,
    };
  }
}

async function executeIngestLatest(): Promise<JobRunResult> {
  const cfg = getServerConfig();
  const db = await ensureDatabaseReady();
  const ranAt = new Date().toISOString();

  if (cfg.dataMode !== "live") {
    return {
      job: "ingest_latest",
      ok: true,
      mode: "snapshot",
      recordsProcessed: 0,
      alertsCreated: 0,
      message: "Mode Snapshot aktif; ingest_latest dilewati.",
      ranAt,
    };
  }

  await updateJobState("ingest_latest", "running", "Menarik data terkini VEN/VONA/Gempa/Longsor", false);
  try {
    const [venResp, vonaResp, quakeResp, gmResp] = await Promise.all([
      fetchMagmaV2<{ data?: Array<Record<string, unknown>> }>("/api/v2/volcano/ven?page=1"),
      fetchMagmaV2<{ data?: Array<Record<string, unknown>> }>("/api/v2/volcano/vona?page=1"),
      fetchMagmaV2<{ data?: Array<Record<string, unknown>> }>("/api/v2/earthquake-tsunami?page=1"),
      fetchMagmaV2<{ data?: Array<Record<string, unknown>> }>("/api/v2/ground-movement?page=1"),
    ]);

    await Promise.all([
      logRawProvenance("/api/v2/volcano/ven?page=1", "ven_latest_page1", venResp),
      logRawProvenance("/api/v2/volcano/vona?page=1", "vona_latest_page1", vonaResp),
      logRawProvenance("/api/v2/earthquake-tsunami?page=1", "quake_page1", quakeResp),
      logRawProvenance("/api/v2/ground-movement?page=1", "gm_page1", gmResp),
    ]);

    let processed = 0;
    let alertsCreated = 0;
    // Semua entri halaman 1 diteruskan; recordAndDispatchAlert menyaring yang sudah tercatat di alert_events.
    // (Dulu "baru" = belum ada di tabel sumber: bila proses terhenti setelah data tersimpan, kejadiannya hilang.)
    // kejadianAt: waktu kejadian menurut sumber, untuk urutan proses dan menyaring riwayat lama (kejadianTerlaluLama)
    const pendingAlerts: Array<Parameters<typeof recordAndDispatchAlert>[0] & { kejadianAt?: string | null }> = [];

    await db.withTransaction(async (tx) => {
      for (const e of venResp.data ?? []) {
        const id = String(e.id);
        const codeGa = String(e.code_ga);
        const name = String(e.nama_gunung_api);
        const desc = (e.deskripsi as { visual?: string; instrumental?: string } | undefined) ?? {};
        const share = (e.share as { url?: string } | undefined) ?? {};
        const visualText = stripHtmlToText(desc.visual);
        await tx.execute(
          `
          INSERT INTO vens (
            id, volcano_code, volcano_name, occurred_at, local_datetime, tingkat_aktivitas,
            rekomendasi, visual_desc, instrumental_desc, foto_url, share_url, raw_payload, fetched_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13)
          ON CONFLICT (id) DO UPDATE SET
            volcano_code = EXCLUDED.volcano_code,
            volcano_name = EXCLUDED.volcano_name,
            occurred_at = EXCLUDED.occurred_at,
            local_datetime = EXCLUDED.local_datetime,
            tingkat_aktivitas = EXCLUDED.tingkat_aktivitas,
            rekomendasi = EXCLUDED.rekomendasi,
            visual_desc = EXCLUDED.visual_desc,
            instrumental_desc = EXCLUDED.instrumental_desc,
            foto_url = EXCLUDED.foto_url,
            share_url = EXCLUDED.share_url,
            raw_payload = EXCLUDED.raw_payload,
            fetched_at = EXCLUDED.fetched_at
          `,
          [
            id,
            codeGa,
            name,
            String(e.iso_datetime || e.local_datetime || ranAt),
            e.local_datetime ? String(e.local_datetime) : null,
            e.tingkat_aktivitas ? String(e.tingkat_aktivitas) : null,
            stripHtmlToText(e.rekomendasi as string),
            visualText,
            stripHtmlToText(desc.instrumental),
            e.foto ? String(e.foto) : null,
            share.url ?? null,
            JSON.stringify(e),
            ranAt,
          ]
        );
        processed += 1;
        pendingAlerts.push({
          sourceType: "VEN",
          sourceId: id,
          kejadianAt: String(e.iso_datetime || e.local_datetime || ranAt),
          volcanoCode: codeGa,
          title: `Erupsi G. ${name} (${e.local_datetime || "-"})`,
          summary: visualText.slice(0, 220),
          officialText: stripHtmlToText(e.rekomendasi as string),
          shareUrl: share.url ?? null,
        });
      }

      for (const vn of vonaResp.data ?? []) {
        const uuid = String(vn.uuid);
        const codeId = String(vn.code_id);
        const volName = String(vn.volcano ?? codeId);
        const share = (vn.share as { url?: string } | undefined) ?? {};
        const desc = stripHtmlToText(vn.description as string);
        await tx.execute(
          `
          INSERT INTO vonas (
            uuid, noticenumber, volcano_code, volcano_name, issued_at, cu_code, prev_code,
            vch_summit, vch_asl, description, type, share_url, raw_payload, fetched_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14)
          ON CONFLICT (uuid) DO UPDATE SET
            noticenumber = EXCLUDED.noticenumber,
            volcano_code = EXCLUDED.volcano_code,
            volcano_name = EXCLUDED.volcano_name,
            issued_at = EXCLUDED.issued_at,
            cu_code = EXCLUDED.cu_code,
            prev_code = EXCLUDED.prev_code,
            vch_summit = EXCLUDED.vch_summit,
            vch_asl = EXCLUDED.vch_asl,
            description = EXCLUDED.description,
            type = EXCLUDED.type,
            share_url = EXCLUDED.share_url,
            raw_payload = EXCLUDED.raw_payload,
            fetched_at = EXCLUDED.fetched_at
          `,
          [
            uuid,
            String(vn.noticenumber),
            codeId,
            volName,
            String(vn.issued_utc || vn.issued || ranAt),
            vn.cu_code ? String(vn.cu_code) : null,
            vn.prev_code ? String(vn.prev_code) : null,
            typeof vn.vch_summit === "number" ? vn.vch_summit : null,
            typeof vn.vch_asl === "number" ? vn.vch_asl : null,
            desc,
            vn.type ? String(vn.type) : "REAL",
            share.url ?? null,
            JSON.stringify(vn),
            ranAt,
          ]
        );
        processed += 1;
        pendingAlerts.push({
          sourceType: "VONA",
          sourceId: uuid,
          kejadianAt: vn.issued_utc ? String(vn.issued_utc) : null,
          volcanoCode: codeId,
          title: `VONA ${volName} [${vn.cu_code || "-"}]`,
          summary: desc.slice(0, 220),
          shareUrl: share.url ?? null,
        });
      }

      for (const q of quakeResp.data ?? []) {
        const id = String(q.id);
        const share = (q.share as { url?: string } | undefined) ?? {};
        const localDt = q.local_datetime ? String(q.local_datetime) : null;
        const lokasi = q.lokasi ? String(q.lokasi) : null;
        const kota = q.kota_terdekat ? String(q.kota_terdekat) : null;
        const tsunamiPot = Boolean(q.berpotensi_tsunami);
        await tx.execute(
          `
          INSERT INTO quake_studies (
            id, judul, occurred_at, local_datetime, magnitude, kedalaman_km, lat, lon, geom,
            lokasi, kota_terdekat, berpotensi_tsunami, rekomendasi_text, deskripsi_text,
            share_url, raw_payload, fetched_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8,
            CASE WHEN $8::double precision IS NOT NULL AND $7::double precision IS NOT NULL
              THEN ST_SetSRID(ST_MakePoint($8::double precision, $7::double precision), 4326)
              ELSE NULL END,
            $9, $10, $11, $12, $13, $14, $15::jsonb, $16
          )
          ON CONFLICT (id) DO UPDATE SET
            judul = EXCLUDED.judul,
            occurred_at = EXCLUDED.occurred_at,
            local_datetime = EXCLUDED.local_datetime,
            magnitude = EXCLUDED.magnitude,
            kedalaman_km = EXCLUDED.kedalaman_km,
            lat = EXCLUDED.lat,
            lon = EXCLUDED.lon,
            geom = EXCLUDED.geom,
            lokasi = EXCLUDED.lokasi,
            kota_terdekat = EXCLUDED.kota_terdekat,
            berpotensi_tsunami = EXCLUDED.berpotensi_tsunami,
            rekomendasi_text = EXCLUDED.rekomendasi_text,
            deskripsi_text = EXCLUDED.deskripsi_text,
            share_url = EXCLUDED.share_url,
            raw_payload = EXCLUDED.raw_payload,
            fetched_at = EXCLUDED.fetched_at
          `,
          [
            id,
            String(q.judul),
            localDt ? `${localDt.replace(" ", "T")}+07:00` : ranAt,
            localDt,
            typeof q.magnitude === "number" ? q.magnitude : null,
            typeof q.kedalaman === "number" ? q.kedalaman : null,
            typeof q.latitude === "number" ? q.latitude : null,
            typeof q.longitude === "number" ? q.longitude : null,
            lokasi,
            kota,
            tsunamiPot,
            stripHtmlToText(q.rekomendasi as string),
            stripHtmlToText(q.deskripsi as string),
            share.url ?? null,
            JSON.stringify(q),
            ranAt,
          ]
        );
        processed += 1;
        const qLat = typeof q.latitude === "number" ? q.latitude : null;
        const qLon = typeof q.longitude === "number" ? q.longitude : null;
        // Seluruh Indonesia: wilayah terdampak = kecamatan dalam radius menurut magnitudo (radiusGempaKm)
        if (qLat !== null && qLon !== null) {
          pendingAlerts.push({
            sourceType: "QUAKE",
            sourceId: id,
            kejadianAt: localDt ? `${localDt.replace(" ", "T")}+07:00` : null,
            kabName: null,
            episenter: { lat: qLat, lon: qLon, magnitude: typeof q.magnitude === "number" ? q.magnitude : null },
            title: `Kajian gempa: ${String(q.judul).slice(0, 120)}`,
            officialText: stripHtmlToText(q.rekomendasi as string),
            summary: `M ${q.magnitude ?? "-"} • ${kota || lokasi || "-"} • ${tsunamiPot ? "Berpotensi Tsunami (Rujuk BMKG)" : "Tidak berpotensi tsunami"}`,
            shareUrl: share.url ?? null,
          });
        }
      }

      for (const gm of gmResp.data ?? []) {
        const id = String(gm.id);
        const prov = gm.provinsi ? String(gm.provinsi) : null;
        const kab = gm.kabupaten_kota ? String(gm.kabupaten_kota) : null;
        const share = (gm.share as { url?: string } | undefined) ?? {};
        await tx.execute(
          `
          INSERT INTO ground_movements (
            id, judul, local_datetime, lat, lon, geom, provinsi, kabupaten_kota, kecamatan,
            kelurahan, kerentanan, rekomendasi, share_url, raw_payload, fetched_at
          ) VALUES (
            $1, $2, $3, $4, $5,
            CASE WHEN $5::double precision IS NOT NULL AND $4::double precision IS NOT NULL
              THEN ST_SetSRID(ST_MakePoint($5::double precision, $4::double precision), 4326)
              ELSE NULL END,
            $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14
          )
          ON CONFLICT (id) DO UPDATE SET
            judul = EXCLUDED.judul,
            local_datetime = EXCLUDED.local_datetime,
            lat = EXCLUDED.lat,
            lon = EXCLUDED.lon,
            geom = EXCLUDED.geom,
            provinsi = EXCLUDED.provinsi,
            kabupaten_kota = EXCLUDED.kabupaten_kota,
            kecamatan = EXCLUDED.kecamatan,
            kelurahan = EXCLUDED.kelurahan,
            kerentanan = EXCLUDED.kerentanan,
            rekomendasi = EXCLUDED.rekomendasi,
            share_url = EXCLUDED.share_url,
            raw_payload = EXCLUDED.raw_payload,
            fetched_at = EXCLUDED.fetched_at
          `,
          [
            id,
            String(gm.judul),
            gm.local_datetime ? String(gm.local_datetime) : null,
            typeof gm.latitude === "number" ? gm.latitude : null,
            typeof gm.longitude === "number" ? gm.longitude : null,
            prov,
            kab,
            gm.kecamatan ? String(gm.kecamatan) : null,
            gm.kelurahan ? String(gm.kelurahan) : null,
            stripHtmlToText(gm.kerentanan as string),
            stripHtmlToText(gm.rekomendasi as string),
            share.url ?? null,
            JSON.stringify(gm),
            ranAt,
          ]
        );
        processed += 1;
        pendingAlerts.push({
          sourceType: "GROUNDMOVE",
          sourceId: id,
          // iso_datetime (UTC) bila ada; cadangan waktu lokal dianggap WIB (semua data 12 Des 2026 WIB)
          kejadianAt: gm.iso_datetime
            ? String(gm.iso_datetime)
            : gm.local_datetime
              ? `${String(gm.local_datetime).replace(" ", "T")}+07:00`
              : null,
          kabName: kab,
          provName: prov,
          title: `Gerakan tanah: ${String(gm.judul).slice(0, 110)}`,
          summary: `${gm.kecamatan || "-"}, ${kab || "-"}`,
          officialText: stripHtmlToText(gm.rekomendasi as string),
          kecName: gm.kecamatan ? String(gm.kecamatan) : null,
          shareUrl: share.url ?? null,
        });
      }
    });

    let riwayatDilewati = 0;
    const nowMs = Date.now();
    for (const { kejadianAt, ...pa } of urutkanKejadian(pendingAlerts)) {
      // Data tetap tersimpan; hanya tidak dijadikan lembar/pengiriman baru
      if (kejadianTerlaluLama(pa.sourceType, kejadianAt, nowMs)) {
        riwayatDilewati += 1;
        continue;
      }
      const res = await recordAndDispatchAlert(pa);
      if (res.created) alertsCreated += 1;
    }

    await updateJobState(
      "ingest_latest",
      "ok",
      `${processed} entri disinkronkan, ${alertsCreated} alert baru${riwayatDilewati ? `, ${riwayatDilewati} riwayat lama dilewati` : ""}.`,
      true
    );
    emitPipelineEvent("sync_complete", { job: "ingest_latest", processed, alertsCreated });

    return {
      job: "ingest_latest",
      ok: true,
      mode: "live",
      recordsProcessed: processed,
      alertsCreated,
      message: `ingest_latest selesai: ${processed} entri, ${alertsCreated} alert baru.`,
      ranAt,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal ingest_latest";
    await updateJobState("ingest_latest", "error", msg, false);
    return {
      job: "ingest_latest",
      ok: false,
      mode: "live",
      recordsProcessed: 0,
      alertsCreated: 0,
      message: msg,
      ranAt,
    };
  }
}

async function executeIngestStatus(): Promise<JobRunResult> {
  const cfg = getServerConfig();
  const db = await ensureDatabaseReady();
  const ranAt = new Date().toISOString();

  if (cfg.dataMode !== "live") {
    return {
      job: "ingest_status",
      ok: true,
      mode: "snapshot",
      recordsProcessed: 0,
      alertsCreated: 0,
      message: "Mode Snapshot aktif; ingest_status dilewati.",
      ranAt,
    };
  }

  await updateJobState("ingest_status", "running", "Memeriksa status gunung & dashboard rektek", false);
  try {
    const prevRows = await db.query<{ code: string; status_level: number }>(
      "SELECT code, status_level FROM volcanoes"
    );
    const prevMap = new Map(prevRows.map((r) => [r.code, r.status_level]));

    const [volcanoList, rektek, stats] = await Promise.all([
      fetchMagmaV2<Array<Record<string, unknown>>>("/api/v2/volcano/list"),
      fetchMagmaV2<Record<string, unknown>>("/api/v2/geohazard-dashboard/rektek"),
      fetchMagmaV2<Record<string, unknown>>("/api/v2/geohazard-dashboard/statistics?period=7"),
    ]);

    await Promise.all([
      logRawProvenance("/api/v2/volcano/list", "volcano_list", volcanoList),
      logRawProvenance("/api/v2/geohazard-dashboard/rektek", "rektek", rektek),
    ]);

    const nextList: Array<{
      code: string;
      name: string;
      statusLevel: number;
      statusText: string;
      sinceDate: string | null;
      kab: string | null;
    }> = [];

    await db.withTransaction(async (tx) => {
      for (const v of volcanoList) {
        const code = String(v.ga_code);
        const name = String(v.ga_nama_gapi);
        const statusLevel = Number(v.ga_status ?? 1);
        const statusText = statusTextFromLevel(statusLevel);
        const sinceDate = ((v.since as { date?: string } | undefined)?.date) ?? null;
        const kab = v.ga_kab_gapi ? String(v.ga_kab_gapi) : null;
        await tx.execute(
          `
          INSERT INTO volcanoes (
            code, smithsonian_id, name, kab, prov, elev_m, lat, lon, geom,
            status_level, status_text, status_since, has_vona, var_url, fetched_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8,
            ST_SetSRID(ST_MakePoint($8::double precision, $7::double precision), 4326),
            $9, $10, $11, $12, $13, $14
          )
          ON CONFLICT (code) DO UPDATE SET
            smithsonian_id = EXCLUDED.smithsonian_id,
            name = EXCLUDED.name,
            kab = EXCLUDED.kab,
            prov = EXCLUDED.prov,
            elev_m = EXCLUDED.elev_m,
            lat = EXCLUDED.lat,
            lon = EXCLUDED.lon,
            geom = EXCLUDED.geom,
            status_level = EXCLUDED.status_level,
            status_text = EXCLUDED.status_text,
            status_since = EXCLUDED.status_since,
            has_vona = EXCLUDED.has_vona,
            var_url = EXCLUDED.var_url,
            fetched_at = EXCLUDED.fetched_at
          `,
          [
            code,
            v.smithsonian_id ? Number(v.smithsonian_id) : null,
            name,
            kab,
            v.ga_prov_gapi ? String(v.ga_prov_gapi) : null,
            v.ga_elev_gapi ? Number(v.ga_elev_gapi) : null,
            Number(v.ga_lat_gapi),
            Number(v.ga_lon_gapi),
            statusLevel,
            statusText,
            sinceDate,
            Boolean(v.has_vona),
            v.url ? String(v.url) : null,
            ranAt,
          ]
        );
        nextList.push({ code, name, statusLevel, statusText, sinceDate, kab });
      }
      const upsertKv = async (key: string, val: unknown) => {
        await tx.execute(
          `
          INSERT INTO kv_cache (cache_key, payload_json, fetched_at)
          VALUES ($1, $2::jsonb, $3)
          ON CONFLICT (cache_key) DO UPDATE SET
            payload_json = EXCLUDED.payload_json,
            fetched_at = EXCLUDED.fetched_at
          `,
          [key, JSON.stringify(val), ranAt]
        );
      };
      await upsertKv("rektek", rektek);
      await upsertKv("statistics", stats);
    });

    // Perubahan level: ambil VAR terbaru dulu (1 request) agar lembar memakai teks rekomendasi terkini, bukan VAR
    // dari status lama yang tersimpan sampai ingest_var_ref berikutnya (tiap 60 menit). Bila gagal, VAR di DB dipakai.
    let varBerubah: VarBerubah[] = [];
    if (nextList.some((v) => prevMap.has(v.code) && prevMap.get(v.code) !== v.statusLevel)) {
      try {
        const varList = await fetchMagmaV2<Array<Record<string, unknown>>>("/api/v2/volcano/var");
        await logRawProvenance("/api/v2/volcano/var", "var_all", varList);
        varBerubah = await simpanVarList(db, varList, ranAt);
      } catch (err) {
        console.error("VAR terbaru gagal diambil saat perubahan level; memakai VAR tersimpan:", err);
      }
    }
    const alertsCreated = await recordVolcanoLevelChanges(prevMap, nextList);
    // Gunung lain yang teks VAR-nya ikut berubah pada tarikan ini (yang barusan berganti level sudah tertampung)
    await terbitkanVarBerubah(varBerubah);
    await updateJobState("ingest_status", "ok", `${nextList.length} gunung diperiksa, ${alertsCreated} perubahan level.`, true);
    emitPipelineEvent("sync_complete", { job: "ingest_status", processed: nextList.length, alertsCreated });

    return {
      job: "ingest_status",
      ok: true,
      mode: "live",
      recordsProcessed: nextList.length,
      alertsCreated,
      message: `ingest_status selesai (${nextList.length} gunung, ${alertsCreated} perubahan status).`,
      ranAt,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal ingest_status";
    await updateJobState("ingest_status", "error", msg, false);
    return {
      job: "ingest_status",
      ok: false,
      mode: "live",
      recordsProcessed: 0,
      alertsCreated: 0,
      message: msg,
      ranAt,
    };
  }
}

interface VarBerubah {
  code: string;
  name: string;
  noticenumber: string;
  tanggal: string | null;
  rekomendasi: string;
  shareUrl: string | null;
}

/**
 * Menyimpan laporan aktivitas terbaru tiap gunung dan mengembalikan gunung yang teks rekomendasinya berubah
 * dibanding laporan sebelumnya di DB (lihat rekomendasiVarBerubah).
 */
async function simpanVarList(db: DbExecutor, varList: Array<Record<string, unknown>>, ranAt: string): Promise<VarBerubah[]> {
  const sebelumnya = new Map(
    (
      await db.query<{ volcano_code: string; noticenumber: string; tanggal: string | null; rekomendasi: string | null }>(
        `SELECT DISTINCT ON (volcano_code) volcano_code, noticenumber, tanggal, rekomendasi
           FROM var_reports ORDER BY volcano_code, tanggal DESC NULLS LAST, fetched_at DESC`
      )
    ).map((r) => [r.volcano_code, r])
  );
  const berubah: VarBerubah[] = [];

  for (const item of varList) {
    const ga = item.gunung_api as { code?: string; nama?: string } | undefined;
    const lr = item.laporan_terakhir as Record<string, unknown> | undefined;
    if (!ga?.code || !lr?.noticenumber) continue;
    const vis = (lr.visual as { deskripsi?: string; lainnya?: string; foto?: string } | undefined) ?? {};
    const klim = (lr.klimatologi as { deskripsi?: string } | undefined) ?? {};
    const gmp = (lr.gempa as { deskripsi?: string[] } | undefined) ?? {};
    const share = (item.share as { url?: string; photo?: string } | undefined) ?? {};
    const noticenumber = String(lr.noticenumber);
    const tanggal = lr.tanggal ? String(lr.tanggal) : null;
    const rekomendasi = stripHtmlToText(lr.rekomendasi as string);
    await db.execute(
      `
      INSERT INTO var_reports (
        noticenumber, volcano_code, tanggal, author, visual_text, klimatologi_text,
        gempa_json, rekomendasi, share_url, photo_url, raw_payload, fetched_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11::jsonb, $12)
      ON CONFLICT (volcano_code, noticenumber) DO UPDATE SET
        tanggal = EXCLUDED.tanggal,
        author = EXCLUDED.author,
        visual_text = EXCLUDED.visual_text,
        klimatologi_text = EXCLUDED.klimatologi_text,
        gempa_json = EXCLUDED.gempa_json,
        rekomendasi = EXCLUDED.rekomendasi,
        share_url = EXCLUDED.share_url,
        photo_url = EXCLUDED.photo_url,
        raw_payload = EXCLUDED.raw_payload,
        fetched_at = EXCLUDED.fetched_at
      `,
      [
        noticenumber,
        ga.code,
        tanggal,
        lr.dibuat_oleh ? String(lr.dibuat_oleh) : null,
        stripHtmlToText([vis.deskripsi, vis.lainnya].filter(Boolean).join(" ")),
        stripHtmlToText(klim.deskripsi),
        JSON.stringify(gmp.deskripsi ?? []),
        rekomendasi,
        share.url ?? null,
        share.photo ?? vis.foto ?? null,
        JSON.stringify(item),
        ranAt,
      ]
    );
    if (rekomendasiVarBerubah(sebelumnya.get(ga.code), { noticenumber, tanggal, rekomendasi })) {
      berubah.push({ code: ga.code, name: ga.nama ?? ga.code, noticenumber, tanggal, rekomendasi, shareUrl: share.url ?? null });
    }
  }
  return berubah;
}

/**
 * Rekomendasi VAR yang berubah untuk gunung berstatus Waspada ke atas menjadi kejadian. Bila lembar aktif gunung itu
 * sudah memuat teks dan tingkat yang sama (mis. sudah terbawa VEN), kejadian hanya dicatat pada lembar tersebut.
 */
async function terbitkanVarBerubah(berubah: VarBerubah[]): Promise<number> {
  if (berubah.length === 0) return 0;
  const db = await ensureDatabaseReady();
  const level = new Map(
    (await db.query<{ code: string; status_level: number }>("SELECT code, status_level FROM volcanoes WHERE code = ANY($1::text[])", [
      berubah.map((b) => b.code),
    ])).map((r) => [r.code, r.status_level])
  );
  let created = 0;
  for (const v of berubah) {
    if ((level.get(v.code) ?? 0) < 2) continue;
    const res = await recordAndDispatchAlert({
      sourceType: "VAR",
      sourceId: `${v.code}-${v.noticenumber}`,
      volcanoCode: v.code,
      title: `G. ${v.name}: rekomendasi baru (laporan ${v.tanggal ?? "-"})`,
      summary: `Teks rekomendasi pada laporan aktivitas G. ${v.name} berubah dari laporan sebelumnya.`,
      officialText: v.rekomendasi,
      officialNumber: v.noticenumber,
      shareUrl: v.shareUrl,
    });
    if (res.created) created += 1;
  }
  return created;
}

async function executeIngestVarRef(): Promise<JobRunResult> {
  const cfg = getServerConfig();
  const db = await ensureDatabaseReady();
  const ranAt = new Date().toISOString();

  if (cfg.dataMode !== "live") {
    return {
      job: "ingest_var_ref",
      ok: true,
      mode: "snapshot",
      recordsProcessed: 0,
      alertsCreated: 0,
      message: "Mode Snapshot aktif; ingest_var_ref dilewati.",
      ranAt,
    };
  }

  await updateJobState("ingest_var_ref", "running", "Menyinkronkan VAR, Press Release, Visual & Helicorder", false);
  try {
    const [varList, pressList, visuals, helicorders] = await Promise.all([
      fetchMagmaV2<Array<Record<string, unknown>>>("/api/v2/volcano/var"),
      fetchMagmaV2<{ data?: Array<Record<string, unknown>> }>("/api/v2/press-release?limit=25"),
      fetchMagmaV2<{ data?: { data?: Array<Record<string, unknown>> } }>("/api/v2/volcano/visual?page=0&size=30"),
      fetchMagmaV2<{ data?: { data?: Array<Record<string, unknown>> } }>("/api/v2/volcano/helicorder?page=0&size=20"),
    ]);

    await Promise.all([
      logRawProvenance("/api/v2/volcano/var", "var_all", varList),
      logRawProvenance("/api/v2/press-release?limit=25", "press_list", pressList),
    ]);

    const varBerubah = await simpanVarList(db, varList, ranAt);
    const alertsCreated = await terbitkanVarBerubah(varBerubah);

    for (const p of pressList.data ?? []) {
      const title = String(p.title ?? "");
      const route = String(p.route ?? "");
      const isHoax = /hoaks|hoax|klarifikasi|konfirmasi video/i.test(title);
      const vol = (p.volcano as { code?: string; name?: string } | null) ?? null;
      const existing = await db.queryOne<{ content_text: string | null }>(
        "SELECT content_text FROM press_releases WHERE id = $1",
        [String(p.id)]
      );
      let contentText = existing?.content_text ?? "";
      if (!contentText && (isHoax || ["MAR", "TAL", "TAN", "KER"].includes(vol?.code ?? ""))) {
        try {
          const detail = await fetchMagmaV2<{ data?: { content?: string } }>(
            `/api/v2/press-release/${encodeURIComponent(route)}`
          );
          contentText = stripHtmlToText(detail.data?.content);
        } catch {
          // Lewati detail jika gagal sementara
        }
      }
      await db.execute(
        `
        INSERT INTO press_releases (
          id, route, title, letter_number, published_at, volcano_code, volcano_name,
          detail_url, is_hoax_clarification, content_text, raw_payload, fetched_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12)
        ON CONFLICT (id) DO UPDATE SET
          route = EXCLUDED.route,
          title = EXCLUDED.title,
          letter_number = EXCLUDED.letter_number,
          published_at = EXCLUDED.published_at,
          volcano_code = EXCLUDED.volcano_code,
          volcano_name = EXCLUDED.volcano_name,
          detail_url = EXCLUDED.detail_url,
          is_hoax_clarification = EXCLUDED.is_hoax_clarification,
          content_text = EXCLUDED.content_text,
          raw_payload = EXCLUDED.raw_payload,
          fetched_at = EXCLUDED.fetched_at
        `,
        [
          String(p.id),
          route,
          title,
          p.letter_number ? String(p.letter_number) : null,
          p.date ? String(p.date) : null,
          vol?.code ?? null,
          vol?.name ?? null,
          p.detail_url ? String(p.detail_url) : null,
          isHoax,
          contentText || null,
          JSON.stringify(p),
          ranAt,
        ]
      );
    }

    for (const vis of visuals.data?.data ?? []) {
      const urls = (vis.urls as string[] | undefined) ?? [];
      await db.execute(
        `
        INSERT INTO visuals (id, volcano_code, volcano_name, station, sensor, captured_at, image_url, fetched_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (id) DO UPDATE SET
          volcano_code = EXCLUDED.volcano_code,
          volcano_name = EXCLUDED.volcano_name,
          station = EXCLUDED.station,
          sensor = EXCLUDED.sensor,
          captured_at = EXCLUDED.captured_at,
          image_url = EXCLUDED.image_url,
          fetched_at = EXCLUDED.fetched_at
        `,
        [
          String(vis.id),
          String(vis.volcano_code),
          vis.volcano_name ? String(vis.volcano_name) : null,
          vis.station ? String(vis.station) : null,
          vis.sensor ? String(vis.sensor) : null,
          vis.captured_at ? String(vis.captured_at) : null,
          urls[0] ?? null,
          ranAt,
        ]
      );
    }

    for (const h of helicorders.data?.data ?? []) {
      const prev = (h.preview as { url?: string } | undefined) ?? {};
      await db.execute(
        `
        INSERT INTO helicorders (scnl, volcano_code, volcano_name, station, preview_url, fetched_at)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (scnl) DO UPDATE SET
          volcano_code = EXCLUDED.volcano_code,
          volcano_name = EXCLUDED.volcano_name,
          station = EXCLUDED.station,
          preview_url = EXCLUDED.preview_url,
          fetched_at = EXCLUDED.fetched_at
        `,
        [
          String(h.scnl),
          String(h.volcano_code),
          h.volcano_name ? String(h.volcano_name) : null,
          h.station ? String(h.station) : null,
          prev.url ?? null,
          ranAt,
        ]
      );
    }

    const total = varList.length + (pressList.data?.length ?? 0);
    await updateJobState(
      "ingest_var_ref",
      "ok",
      `VAR (${varList.length}) & referensi disinkronkan, ${varBerubah.length} rekomendasi berubah.`,
      true
    );
    emitPipelineEvent("sync_complete", { job: "ingest_var_ref", processed: total, alertsCreated });

    return {
      job: "ingest_var_ref",
      ok: true,
      mode: "live",
      recordsProcessed: total,
      alertsCreated,
      message: `ingest_var_ref selesai (${total} entri, ${varBerubah.length} rekomendasi berubah).`,
      ranAt,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal ingest_var_ref";
    await updateJobState("ingest_var_ref", "error", msg, false);
    return {
      job: "ingest_var_ref",
      ok: false,
      mode: "live",
      recordsProcessed: 0,
      alertsCreated: 0,
      message: msg,
      ranAt,
    };
  }
}

async function executeIngestArea(): Promise<JobRunResult> {
  // Gazetir wilayah = batas BPS seluruh Indonesia (data/gazetteer, dimuat saat seed). API wilayah MAGMA
  // tidak dipakai lagi: kodenya tidak selalu sama dengan kode BPS, sehingga kode wilayah bisa bercampur.
  const cfg = getServerConfig();
  return {
    job: "ingest_area",
    ok: true,
    mode: cfg.dataMode === "live" ? "live" : "snapshot",
    recordsProcessed: 0,
    alertsCreated: 0,
    message: "Wilayah memakai gazetir BPS nasional (data/gazetteer); sinkron wilayah MAGMA tidak dijalankan.",
    ranAt: new Date().toISOString(),
  };
}

/**
 * Single-flight job runner: mencegah eksekusi ganda ketika banyak request masuk bersamaan.
 */
export async function runPipelineJob(jobName: PipelineJobName): Promise<JobRunResult> {
  const locks = getJobLocks();
  const running = locks.get(jobName);
  if (running) {
    return running;
  }

  const executor = (() => {
    switch (jobName) {
      case "cap_poll":
        return executeCapPoll();
      case "ingest_latest":
        return executeIngestLatest();
      case "ingest_status":
        return executeIngestStatus();
      case "ingest_var_ref":
        return executeIngestVarRef();
      case "ingest_area":
        return executeIngestArea();
    }
  })();

  locks.set(jobName, executor);
  try {
    return await executor;
  } finally {
    locks.delete(jobName);
  }
}

/**
 * Stale-While-Revalidate (SWR) pasif: saat DATA_MODE=live dan data melebihi 60 detik,
 * picu background refresh 1x tanpa memblokir respons HTTP pengguna.
 */
export async function triggerSwrRefreshIfStale(): Promise<void> {
  const cfg = getServerConfig();
  if (cfg.dataMode !== "live") return;

  const db = await ensureDatabaseReady();
  const row = await db.queryOne<{ last_attempt_at: string | null }>(
    "SELECT last_attempt_at FROM sync_state WHERE job_name = 'ingest_latest'"
  );

  const lastMs = row?.last_attempt_at ? new Date(row.last_attempt_at).getTime() : 0;
  if (Date.now() - lastMs > 60_000) {
    void runPipelineJob("cap_poll");
  }
}

/**
 * Memulai penjadwal latar sesuai guide 11.5. Sapuan pengingat/eskalasi berjalan di semua mode
 * (hanya dijalankan sekali pada proses Node server saat DATA_MODE=live).
 */
export async function startPipelineWorker(): Promise<void> {
  if (globalThis.__kamasiWorkerStarted) return;
  const cfg = getServerConfig();
  await ensureDatabaseReady().catch((err) => {
    console.error("DB warmup error during instrumentation:", err);
  });

  globalThis.__kamasiWorkerStarted = true;
  const timers: Array<ReturnType<typeof setInterval>> = [];

  // Pengingat & eskalasi τ (guide 7.5) berjalan juga di mode snapshot agar alur demo hidup
  const { runEscalationSweep } = await import("@/lib/ops/escalation");
  const sweep = () => void runEscalationSweep().catch((err) => console.error("Sapuan eskalasi gagal:", err));
  const sweepStart = setTimeout(sweep, 3_000);
  sweepStart.unref?.();
  const sweepTimer = setInterval(sweep, 60_000);
  sweepTimer.unref?.();
  timers.push(sweepTimer);
  globalThis.__kamasiWorkerIntervals = timers;

  if (cfg.dataMode !== "live") {
    return;
  }

  const initTimer = setTimeout(() => {
    void runPipelineJob("ingest_status");
    void runPipelineJob("ingest_latest");
    void runPipelineJob("ingest_var_ref");
  }, 5_000);
  initTimer.unref?.();

  const capTimer = setInterval(() => void runPipelineJob("cap_poll"), 60_000);
  const latestTimer = setInterval(() => void runPipelineJob("ingest_latest"), 5 * 60_000);
  const statusTimer = setInterval(() => void runPipelineJob("ingest_status"), 15 * 60_000);
  const varTimer = setInterval(() => void runPipelineJob("ingest_var_ref"), 60 * 60_000);

  for (const t of [capTimer, latestTimer, statusTimer, varTimer]) {
    t.unref?.();
    timers.push(t);
  }
}

export function isPipelineWorkerRunning(): boolean {
  return Boolean(globalThis.__kamasiWorkerStarted);
}
