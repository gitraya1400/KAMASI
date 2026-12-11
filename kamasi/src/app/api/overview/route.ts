import { NextResponse } from "next/server";
import { ensureDatabaseReady, parseJsonField } from "@/lib/db";
import { getDataFreshness } from "@/lib/magma/sync";
import { getServerConfig } from "@/lib/env";
import { triggerSwrRefreshIfStale } from "@/lib/pipeline/jobs";

export const dynamic = "force-dynamic";

const SUMBAR_CODES = new Set(["MAR", "TAL", "TAN", "KER"]);

export async function GET() {
  try {
    const db = await ensureDatabaseReady();
    void triggerSwrRefreshIfStale();
    const cfg = getServerConfig();
    const freshness = await getDataFreshness();

    const volcanoes = await db.query<Record<string, unknown>>(`
      SELECT v.code, v.smithsonian_id, v.name, v.kab, v.prov, v.elev_m, v.lat, v.lon,
             v.status_level, v.status_text, v.status_since, v.has_vona, v.var_url, v.fetched_at,
             vr.noticenumber AS var_noticenumber, vr.tanggal AS var_tanggal,
             vr.visual_text AS var_visual_text, vr.rekomendasi AS var_rekomendasi,
             vr.share_url AS var_share_url, vr.photo_url AS var_photo_url
      FROM volcanoes v
      LEFT JOIN var_reports vr ON vr.volcano_code = v.code
      ORDER BY v.status_level DESC, v.name ASC
    `);

    const sumbarVolcanoes = volcanoes.filter((v) => SUMBAR_CODES.has(String(v.code)));
    const levelCounts = [4, 3, 2, 1].map((lvl) => ({
      level: lvl,
      count: volcanoes.filter((v) => Number(v.status_level) === lvl).length,
    }));

    const [
      vens,
      vonas,
      pressReleases,
      quakes,
      groundMovements,
      visuals,
      helicorders,
      rektekRow,
      lembarStats,
      dispatchStats,
      fieldReportStats,
    ] = await Promise.all([
      db.query("SELECT * FROM vens ORDER BY occurred_at DESC LIMIT 10"),
      db.query("SELECT * FROM vonas ORDER BY issued_at DESC LIMIT 10"),
      db.query("SELECT * FROM press_releases ORDER BY published_at DESC LIMIT 8"),
      db.query(
        "SELECT id, judul, occurred_at, local_datetime, magnitude, kedalaman_km, lat, lon, lokasi, kota_terdekat, berpotensi_tsunami, rekomendasi_text, deskripsi_text, share_url, fetched_at FROM quake_studies ORDER BY local_datetime DESC LIMIT 10"
      ),
      db.query(
        "SELECT id, judul, local_datetime, lat, lon, provinsi, kabupaten_kota, kecamatan, kelurahan, kerentanan, rekomendasi, share_url, fetched_at FROM ground_movements ORDER BY local_datetime DESC LIMIT 10"
      ),
      db.query("SELECT * FROM visuals ORDER BY captured_at DESC LIMIT 8"),
      db.query("SELECT * FROM helicorders LIMIT 8"),
      db.queryOne<{ payload_json: unknown; fetched_at: string }>(
        "SELECT payload_json, fetched_at FROM kv_cache WHERE cache_key = 'rektek'"
      ),
      db.queryOne<{ active_count: number }>(
        "SELECT COUNT(*) AS active_count FROM lembar_rekomendasi WHERE is_active = TRUE"
      ),
      db.queryOne<{ total: number; pending_t2: number; escalated: number }>(
        `
        SELECT COUNT(*) AS total,
               COUNT(*) FILTER (WHERE t2_action_at IS NULL) AS pending_t2,
               COUNT(*) FILTER (WHERE status = 'eskalasi') AS escalated
        FROM pengiriman_konfirmasi
        `
      ),
      db.queryOne<{ total: number; verified: number; unverified: number }>(
        `
        SELECT COUNT(*) AS total,
               COUNT(*) FILTER (WHERE verification_status = 'terverifikasi') AS verified,
               COUNT(*) FILTER (WHERE verification_status = 'belum_terverifikasi') AS unverified
        FROM laporan_lapangan
        `
      ),
    ]);

    return NextResponse.json({
      freshness,
      wmsConfigured: Boolean(cfg.magmaWmsLayers),
      wmsLayers: cfg.magmaWmsLayers,
      levelCounts,
      sumbarVolcanoes,
      allVolcanoes: volcanoes,
      vens,
      vonas,
      pressReleases,
      quakes,
      groundMovements,
      visuals,
      helicorders,
      rektek: rektekRow ? parseJsonField(rektekRow.payload_json, null) : null,
      opsSummary: {
        activeLembar: lembarStats?.active_count ?? 0,
        totalDispatches: dispatchStats?.total ?? 0,
        pendingT2: dispatchStats?.pending_t2 ?? 0,
        escalatedCount: dispatchStats?.escalated ?? 0,
        totalFieldReports: fieldReportStats?.total ?? 0,
        verifiedFieldReports: fieldReportStats?.verified ?? 0,
        unverifiedFieldReports: fieldReportStats?.unverified ?? 0,
      },
      attribution: {
        source: "MAGMA Indonesia, PVMBG",
        disclaimer:
          "SIAGA OPS bukan kanal peringatan resmi dan tidak menerbitkan atau mengubah status bencana.",
      },
    });
  } catch (err) {
    console.error("GET /api/overview error:", err);
    return NextResponse.json({ error: "Gagal memuat ringkasan data." }, { status: 500 });
  }
}
