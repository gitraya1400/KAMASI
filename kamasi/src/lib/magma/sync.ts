import { getServerConfig } from "@/lib/env";
import { ensureDatabaseReady } from "@/lib/db";
import { statusTextFromLevel } from "@/lib/db/seed";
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

export function getDataFreshness(): DataFreshnessInfo {
  const cfg = getServerConfig();
  const db = ensureDatabaseReady();

  const row = db
    .prepare("SELECT MAX(fetched_at) AS latest FROM volcanoes")
    .get() as { latest: string | null } | undefined;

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
  const db = ensureDatabaseReady();

  if (cfg.dataMode !== "live") {
    return {
      ok: true,
      mode: "snapshot",
      synced: {},
      message: "DATA_MODE=snapshot aktif. Sinkronisasi ke server MAGMA tidak dijalankan.",
    };
  }

  const lastRow = db
    .prepare("SELECT last_attempt_at FROM sync_state WHERE job_name = 'manual_or_cron_sync'")
    .get() as { last_attempt_at: string | null } | undefined;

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
  db.prepare(`
    INSERT INTO sync_state (job_name, last_attempt_at, status)
    VALUES ('manual_or_cron_sync', ?, 'running')
    ON CONFLICT(job_name) DO UPDATE SET last_attempt_at = excluded.last_attempt_at, status = 'running'
  `).run(now);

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

    db.exec("BEGIN");
    try {
      const insV = db.prepare(`
        INSERT OR REPLACE INTO volcanoes (
          code, smithsonian_id, name, kab, prov, elev_m, lat, lon,
          status_level, status_text, status_since, has_vona, var_url, fetched_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const v of volcanoList) {
        const statusNum = Number(v.ga_status ?? 1);
        const sinceObj = (v.since as { date?: string } | undefined) ?? undefined;
        insV.run(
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
          v.has_vona ? 1 : 0,
          v.url ? String(v.url) : null,
          fetchedAt
        );
      }
      synced.volcanoes = volcanoList.length;

      const insVen = db.prepare(`
        INSERT OR REPLACE INTO vens (
          id, volcano_code, volcano_name, occurred_at, local_datetime, tingkat_aktivitas,
          rekomendasi, visual_desc, instrumental_desc, foto_url, share_url, raw_payload, fetched_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const e of venResp.data ?? []) {
        const desc = (e.deskripsi as { visual?: string; instrumental?: string } | undefined) ?? {};
        const share = (e.share as { url?: string } | undefined) ?? {};
        insVen.run(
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
          fetchedAt
        );
      }
      synced.vens = (venResp.data ?? []).length;

      const insVona = db.prepare(`
        INSERT OR REPLACE INTO vonas (
          uuid, noticenumber, volcano_code, volcano_name, issued_at, cu_code, prev_code,
          vch_summit, vch_asl, description, type, share_url, raw_payload, fetched_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const vn of vonaResp.data ?? []) {
        const share = (vn.share as { url?: string } | undefined) ?? {};
        insVona.run(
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
          fetchedAt
        );
      }
      synced.vonas = (vonaResp.data ?? []).length;

      const insQ = db.prepare(`
        INSERT OR REPLACE INTO quake_studies (
          id, judul, occurred_at, local_datetime, magnitude, kedalaman_km, lat, lon,
          lokasi, kota_terdekat, berpotensi_tsunami, rekomendasi_text, deskripsi_text,
          share_url, raw_payload, fetched_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const q of quakeResp.data ?? []) {
        const share = (q.share as { url?: string } | undefined) ?? {};
        const localDt = q.local_datetime ? String(q.local_datetime) : null;
        insQ.run(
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
          q.berpotensi_tsunami ? 1 : 0,
          stripHtmlToText(q.rekomendasi as string),
          stripHtmlToText(q.deskripsi as string),
          share.url ?? null,
          JSON.stringify(q),
          fetchedAt
        );
      }
      synced.quakes = (quakeResp.data ?? []).length;

      const insGm = db.prepare(`
        INSERT OR REPLACE INTO ground_movements (
          id, judul, local_datetime, lat, lon, provinsi, kabupaten_kota, kecamatan,
          kelurahan, kerentanan, rekomendasi, share_url, raw_payload, fetched_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const gm of gmResp.data ?? []) {
        const share = (gm.share as { url?: string } | undefined) ?? {};
        insGm.run(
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
          fetchedAt
        );
      }
      synced.ground_movements = (gmResp.data ?? []).length;

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    if (scope === "full") {
      const [varList, pressList, rektek, stats, visuals] = await Promise.all([
        fetchMagmaV2<Array<Record<string, unknown>>>("/api/v2/volcano/var"),
        fetchMagmaV2<{ data?: Array<Record<string, unknown>> }>("/api/v2/press-release?limit=30"),
        fetchMagmaV2<Record<string, unknown>>("/api/v2/geohazard-dashboard/rektek"),
        fetchMagmaV2<Record<string, unknown>>("/api/v2/geohazard-dashboard/statistics?period=7"),
        fetchMagmaV2<{ data?: { data?: Array<Record<string, unknown>> } }>("/api/v2/volcano/visual?page=0&size=30"),
      ]);

      const insVar = db.prepare(`
        INSERT OR REPLACE INTO var_reports (
          noticenumber, volcano_code, tanggal, author, visual_text, klimatologi_text,
          gempa_json, rekomendasi, share_url, photo_url, raw_payload, fetched_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const item of varList) {
        const ga = item.gunung_api as { code?: string } | undefined;
        const lr = item.laporan_terakhir as Record<string, unknown> | undefined;
        if (!ga?.code || !lr?.noticenumber) continue;
        const vis = (lr.visual as { deskripsi?: string; lainnya?: string; foto?: string } | undefined) ?? {};
        const klim = (lr.klimatologi as { deskripsi?: string } | undefined) ?? {};
        const gmp = (lr.gempa as { deskripsi?: string[] } | undefined) ?? {};
        const share = (item.share as { url?: string; photo?: string } | undefined) ?? {};
        insVar.run(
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
          fetchedAt
        );
      }
      synced.vars = varList.length;

      const insPress = db.prepare(`
        INSERT OR REPLACE INTO press_releases (
          id, route, title, letter_number, published_at, volcano_code, volcano_name,
          detail_url, is_hoax_clarification, content_text, raw_payload, fetched_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const p of pressList.data ?? []) {
        const title = String(p.title ?? "");
        const route = String(p.route ?? "");
        const isHoax = /hoaks|hoax|klarifikasi|konfirmasi video/i.test(title) ? 1 : 0;
        const vol = (p.volcano as { code?: string; name?: string } | null) ?? null;
        // Fetch detail hanya jika klarifikasi hoaks atau Sumbar agar hemat kuota & hit count
        const existing = db
          .prepare("SELECT content_text FROM press_releases WHERE id = ?")
          .get(String(p.id)) as { content_text: string | null } | undefined;
        let contentText = existing?.content_text ?? "";
        if (!contentText && (isHoax === 1 || ["MAR", "TAL", "TAN", "KER"].includes(vol?.code ?? ""))) {
          try {
            const detail = await fetchMagmaV2<{ data?: { content?: string } }>(
              `/api/v2/press-release/${encodeURIComponent(route)}`
            );
            contentText = stripHtmlToText(detail.data?.content);
          } catch {
            // Biarkan kosong jika gagal, tetap simpan metadata
          }
        }
        insPress.run(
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
          fetchedAt
        );
      }
      synced.press_releases = (pressList.data ?? []).length;

      const insKv = db.prepare("INSERT OR REPLACE INTO kv_cache (cache_key, payload_json, fetched_at) VALUES (?, ?, ?)");
      insKv.run("rektek", JSON.stringify(rektek), fetchedAt);
      insKv.run("statistics", JSON.stringify(stats), fetchedAt);

      const insVis = db.prepare(`
        INSERT OR REPLACE INTO visuals (id, volcano_code, volcano_name, station, sensor, captured_at, image_url, fetched_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const vis of visuals.data?.data ?? []) {
        const urls = (vis.urls as string[] | undefined) ?? [];
        insVis.run(
          String(vis.id),
          String(vis.volcano_code),
          vis.volcano_name ? String(vis.volcano_name) : null,
          vis.station ? String(vis.station) : null,
          vis.sensor ? String(vis.sensor) : null,
          vis.captured_at ? String(vis.captured_at) : null,
          urls[0] ?? null,
          fetchedAt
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
        db.prepare("INSERT OR REPLACE INTO kv_cache (cache_key, payload_json, fetched_at) VALUES ('cap_feed_xml', ?, ?)").run(
          JSON.stringify({ xmlLength: xml.length, snippet: xml.slice(0, 2000) }),
          fetchedAt
        );
      }
    } catch {
      // Abaikan jika CAP sementara gagal
    }

    db.prepare(`
      UPDATE sync_state SET last_success_at = ?, status = 'ok', message = 'Sinkronisasi live berhasil'
      WHERE job_name = 'manual_or_cron_sync'
    `).run(fetchedAt);

    return {
      ok: true,
      mode: "live",
      synced,
      message: "Sinkronisasi data live MAGMA selesai dan tersimpan di cache lokal.",
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Kesalahan saat sinkronisasi MAGMA.";
    db.prepare(`
      UPDATE sync_state SET status = 'error', message = ?
      WHERE job_name = 'manual_or_cron_sync'
    `).run(msg);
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
