import { getServerConfig } from "@/lib/env";
import { ensureDatabaseReady } from "@/lib/db";
import { statusTextFromLevel } from "@/lib/siagaops/status";
import { fetchMagmaPublic, fetchMagmaV2 } from "@/lib/magma/client";
import { stripHtmlToText } from "@/lib/security";

export interface DataFreshnessInfo {
  mode: "live" | "snapshot";
  fetchedAt: string;
  ageMinutes: number;
  level: "fresh" | "aging" | "stale";
  isStaleForLiveClaims: boolean;
  bannerText: string;
}

const SYNC_COOLDOWN_MS = 10_000; // Hormati batas polling >= 3 detik (dibuat 10 detik)

export async function getDataFreshness(): Promise<DataFreshnessInfo> {
  const cfg = getServerConfig();
  const db = await ensureDatabaseReady();

  const row = await db.queryOne<{ latest: string | null }>(
    "SELECT MAX(fetched_at) AS latest FROM volcanoes"
  );

  const fetchedAt = row?.latest || "2026-12-05T12:45:00+07:00";
  const parsedMs = new Date(fetchedAt).getTime();
  const ageMinutes = Number.isFinite(parsedMs)
    ? Math.max(0, Math.round((Date.now() - parsedMs) / 60_000))
    : 9999;

  if (cfg.dataMode === "snapshot") {
    return {
      mode: "snapshot",
      fetchedAt,
      ageMinutes,
      level: ageMinutes > 360 ? "stale" : "fresh",
      isStaleForLiveClaims: ageMinutes > 360,
      bannerText: "Mode Snapshot — menggunakan salinan lokal data resmi MAGMA PVMBG.",
    };
  }

  let level: "fresh" | "aging" | "stale" = "fresh";
  if (ageMinutes > 30) level = "stale";
  else if (ageMinutes > 15) level = "aging";

  return {
    mode: "live",
    fetchedAt,
    ageMinutes,
    level,
    isStaleForLiveClaims: ageMinutes > 30,
    bannerText:
      level === "stale"
        ? "Data sinkronisasi live melewati ambang 30 menit — klaim 'hari ini' tidak diberi label ✅."
        : "Mode Live — terhubung ke API MAGMA PVMBG via cache server.",
  };
}

export async function runMagmaSync(scope: "quick" | "full" = "quick"): Promise<{
  ok: boolean;
  mode: "live" | "snapshot";
  synced: Record<string, number>;
  message: string;
}> {
  const cfg = getServerConfig();
  const db = await ensureDatabaseReady();

  if (cfg.dataMode !== "live") {
    return {
      ok: true,
      mode: "snapshot",
      synced: {},
      message: "DATA_MODE=snapshot aktif. Sinkronisasi ke server MAGMA tidak dijalankan.",
    };
  }

  const lastRow = await db.queryOne<{ last_attempt_at: string | null }>(
    "SELECT last_attempt_at FROM sync_state WHERE job_name = 'manual_or_cron_sync'"
  );

  if (lastRow?.last_attempt_at) {
    const diff = Date.now() - new Date(lastRow.last_attempt_at).getTime();
    if (diff < SYNC_COOLDOWN_MS) {
      return {
        ok: false,
        mode: "live",
        synced: {},
        message: "Sinkronisasi baru saja dijalankan. Tunggu minimal 10 detik sebelum menyinkronkan ulang.",
      };
    }
  }

  const now = new Date().toISOString();
  await db.execute(
    `
    INSERT INTO sync_state (job_name, last_attempt_at, status)
    VALUES ('manual_or_cron_sync', $1, 'running')
    ON CONFLICT (job_name) DO UPDATE SET
      last_attempt_at = EXCLUDED.last_attempt_at,
      status = 'running'
    `,
    [now]
  );

  const synced: Record<string, number> = {};

  try {
    const [volcanoList, venResp, vonaResp, quakeResp, gmResp] = await Promise.all([
      fetchMagmaV2<Array<Record<string, unknown>>>("/api/v2/volcano/list"),
      fetchMagmaV2<{ data?: Array<Record<string, unknown>> }>("/api/v2/volcano/ven?page=1"),
      fetchMagmaV2<{ data?: Array<Record<string, unknown>> }>("/api/v2/volcano/vona?page=1"),
      fetchMagmaV2<{ data?: Array<Record<string, unknown>> }>("/api/v2/earthquake-tsunami?page=1"),
      fetchMagmaV2<{ data?: Array<Record<string, unknown>> }>("/api/v2/ground-movement?page=1"),
    ]);

    const fetchedAt = new Date().toISOString();

    await db.withTransaction(async (tx) => {
      for (const v of volcanoList) {
        const statusNum = Number(v.ga_status ?? 1);
        const sinceObj = (v.since as { date?: string } | undefined) ?? undefined;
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
            String(v.ga_code),
            v.smithsonian_id ? Number(v.smithsonian_id) : null,
            String(v.ga_nama_gapi),
            v.ga_kab_gapi ? String(v.ga_kab_gapi) : null,
            v.ga_prov_gapi ? String(v.ga_prov_gapi) : null,
            v.ga_elev_gapi ? Number(v.ga_elev_gapi) : null,
            Number(v.ga_lat_gapi),
            Number(v.ga_lon_gapi),
            statusNum,
            statusTextFromLevel(statusNum),
            sinceObj?.date ?? null,
            Boolean(v.has_vona),
            v.url ? String(v.url) : null,
            fetchedAt,
          ]
        );
      }
      synced.volcanoes = volcanoList.length;

      for (const e of venResp.data ?? []) {
        const desc = (e.deskripsi as { visual?: string; instrumental?: string } | undefined) ?? {};
        const share = (e.share as { url?: string } | undefined) ?? {};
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
            String(e.id),
            String(e.code_ga),
            String(e.nama_gunung_api),
            String(e.iso_datetime || e.local_datetime || fetchedAt),
            e.local_datetime ? String(e.local_datetime) : null,
            e.tingkat_aktivitas ? String(e.tingkat_aktivitas) : null,
            stripHtmlToText(e.rekomendasi as string),
            stripHtmlToText(desc.visual),
            stripHtmlToText(desc.instrumental),
            e.foto ? String(e.foto) : null,
            share.url ?? null,
            JSON.stringify(e),
            fetchedAt,
          ]
        );
      }
      synced.vens = (venResp.data ?? []).length;

      for (const vn of vonaResp.data ?? []) {
        const share = (vn.share as { url?: string } | undefined) ?? {};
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
            String(vn.uuid),
            String(vn.noticenumber),
            String(vn.code_id),
            String(vn.volcano ?? vn.code_id),
            String(vn.issued_utc || vn.issued || fetchedAt),
            vn.cu_code ? String(vn.cu_code) : null,
            vn.prev_code ? String(vn.prev_code) : null,
            typeof vn.vch_summit === "number" ? vn.vch_summit : null,
            typeof vn.vch_asl === "number" ? vn.vch_asl : null,
            stripHtmlToText(vn.description as string),
            vn.type ? String(vn.type) : "REAL",
            share.url ?? null,
            JSON.stringify(vn),
            fetchedAt,
          ]
        );
      }
      synced.vonas = (vonaResp.data ?? []).length;

      for (const q of quakeResp.data ?? []) {
        const share = (q.share as { url?: string } | undefined) ?? {};
        const localDt = q.local_datetime ? String(q.local_datetime) : null;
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
            String(q.id),
            String(q.judul),
            localDt ? `${localDt.replace(" ", "T")}+07:00` : fetchedAt,
            localDt,
            typeof q.magnitude === "number" ? q.magnitude : null,
            typeof q.kedalaman === "number" ? q.kedalaman : null,
            typeof q.latitude === "number" ? q.latitude : null,
            typeof q.longitude === "number" ? q.longitude : null,
            q.lokasi ? String(q.lokasi) : null,
            q.kota_terdekat ? String(q.kota_terdekat) : null,
            Boolean(q.berpotensi_tsunami),
            stripHtmlToText(q.rekomendasi as string),
            stripHtmlToText(q.deskripsi as string),
            share.url ?? null,
            JSON.stringify(q),
            fetchedAt,
          ]
        );
      }
      synced.quakes = (quakeResp.data ?? []).length;

      for (const gm of gmResp.data ?? []) {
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
            String(gm.id),
            String(gm.judul),
            gm.local_datetime ? String(gm.local_datetime) : null,
            typeof gm.latitude === "number" ? gm.latitude : null,
            typeof gm.longitude === "number" ? gm.longitude : null,
            gm.provinsi ? String(gm.provinsi) : null,
            gm.kabupaten_kota ? String(gm.kabupaten_kota) : null,
            gm.kecamatan ? String(gm.kecamatan) : null,
            gm.kelurahan ? String(gm.kelurahan) : null,
            stripHtmlToText(gm.kerentanan as string),
            stripHtmlToText(gm.rekomendasi as string),
            share.url ?? null,
            JSON.stringify(gm),
            fetchedAt,
          ]
        );
      }
      synced.ground_movements = (gmResp.data ?? []).length;
    });

    if (scope === "full") {
      const [varList, pressList, rektek, stats, visuals] = await Promise.all([
        fetchMagmaV2<Array<Record<string, unknown>>>("/api/v2/volcano/var"),
        fetchMagmaV2<{ data?: Array<Record<string, unknown>> }>("/api/v2/press-release?limit=30"),
        fetchMagmaV2<Record<string, unknown>>("/api/v2/geohazard-dashboard/rektek"),
        fetchMagmaV2<Record<string, unknown>>("/api/v2/geohazard-dashboard/statistics?period=7"),
        fetchMagmaV2<{ data?: { data?: Array<Record<string, unknown>> } }>("/api/v2/volcano/visual?page=0&size=30"),
      ]);

      for (const item of varList) {
        const ga = item.gunung_api as { code?: string } | undefined;
        const lr = item.laporan_terakhir as Record<string, unknown> | undefined;
        if (!ga?.code || !lr?.noticenumber) continue;
        const vis = (lr.visual as { deskripsi?: string; lainnya?: string; foto?: string } | undefined) ?? {};
        const klim = (lr.klimatologi as { deskripsi?: string } | undefined) ?? {};
        const gmp = (lr.gempa as { deskripsi?: string[] } | undefined) ?? {};
        const share = (item.share as { url?: string; photo?: string } | undefined) ?? {};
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
            String(lr.noticenumber),
            ga.code,
            lr.tanggal ? String(lr.tanggal) : null,
            lr.dibuat_oleh ? String(lr.dibuat_oleh) : null,
            stripHtmlToText([vis.deskripsi, vis.lainnya].filter(Boolean).join(" ")),
            stripHtmlToText(klim.deskripsi),
            JSON.stringify(gmp.deskripsi ?? []),
            stripHtmlToText(lr.rekomendasi as string),
            share.url ?? null,
            share.photo ?? vis.foto ?? null,
            JSON.stringify(item),
            fetchedAt,
          ]
        );
      }
      synced.vars = varList.length;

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
            // Biarkan kosong jika gagal, tetap simpan metadata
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
            fetchedAt,
          ]
        );
      }
      synced.press_releases = (pressList.data ?? []).length;

      const upsertKv = async (key: string, val: unknown) => {
        await db.execute(
          `
          INSERT INTO kv_cache (cache_key, payload_json, fetched_at)
          VALUES ($1, $2::jsonb, $3)
          ON CONFLICT (cache_key) DO UPDATE SET
            payload_json = EXCLUDED.payload_json,
            fetched_at = EXCLUDED.fetched_at
          `,
          [key, JSON.stringify(val), fetchedAt]
        );
      };
      await upsertKv("rektek", rektek);
      await upsertKv("statistics", stats);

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
            fetchedAt,
          ]
        );
      }
      synced.visuals = (visuals.data?.data ?? []).length;
    }

    // Uji ringan CAP feed publik (tidak memakan kuota v2)
    try {
      const capUrl = `${cfg.magmaBaseUrl}/api/public/cap/feed`;
      const capResp = await fetch(capUrl, { signal: AbortSignal.timeout(8_000) });
      if (capResp.ok) {
        const xml = await capResp.text();
        await db.execute(
          `
          INSERT INTO kv_cache (cache_key, payload_json, fetched_at)
          VALUES ('cap_feed_xml', $1::jsonb, $2)
          ON CONFLICT (cache_key) DO UPDATE SET
            payload_json = EXCLUDED.payload_json,
            fetched_at = EXCLUDED.fetched_at
          `,
          [JSON.stringify({ xmlLength: xml.length, snippet: xml.slice(0, 2000) }), fetchedAt]
        );
      }
    } catch {
      // Abaikan jika CAP sementara gagal
    }

    await db.execute(
      `
      UPDATE sync_state SET last_success_at = $1, status = 'ok', message = 'Sinkronisasi live berhasil'
      WHERE job_name = 'manual_or_cron_sync'
      `,
      [fetchedAt]
    );

    return {
      ok: true,
      mode: "live",
      synced,
      message: "Sinkronisasi data live MAGMA selesai dan tersimpan di cache PostgreSQL.",
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Kesalahan saat sinkronisasi MAGMA.";
    await db.execute(
      `
      UPDATE sync_state SET status = 'error', message = $1
      WHERE job_name = 'manual_or_cron_sync'
      `,
      [msg]
    );
    return { ok: false, mode: "live", synced, message: msg };
  }
}

export async function refreshPublicCapStatus(): Promise<{ available: boolean; note: string }> {
  try {
    const res = await fetchMagmaPublic<string>("/api/public/cap/feed");
    return { available: Boolean(res), note: "CAP feed aktif" };
  } catch {
    return { available: false, note: "CAP feed tidak dapat dijangkau" };
  }
}
