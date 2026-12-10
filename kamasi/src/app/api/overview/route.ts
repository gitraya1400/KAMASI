import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { getDataFreshness } from "@/lib/magma/sync";
import { getClaimsBarometer } from "@/lib/hilir/analytics";
import { getPadangShelters, getSumbarAreas } from "@/lib/geo/reference";
import { getServerConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

const SUMBAR_CODES = new Set(["MAR", "TAL", "TAN", "KER"]);

export async function GET() {
  try {
    const db = ensureDatabaseReady();
    const cfg = getServerConfig();
    const freshness = getDataFreshness();

    const volcanoes = db
      .prepare(`
        SELECT v.*, vr.noticenumber AS var_noticenumber, vr.tanggal AS var_tanggal,
               vr.visual_text AS var_visual_text, vr.rekomendasi AS var_rekomendasi,
               vr.share_url AS var_share_url, vr.photo_url AS var_photo_url
        FROM volcanoes v
        LEFT JOIN var_reports vr ON vr.volcano_code = v.code
        ORDER BY v.status_level DESC, v.name ASC
      `)
      .all() as Array<Record<string, unknown>>;

    const sumbarVolcanoes = volcanoes.filter((v) => SUMBAR_CODES.has(String(v.code)));
    const levelCounts = [4, 3, 2, 1].map((lvl) => ({
      level: lvl,
      count: volcanoes.filter((v) => Number(v.status_level) === lvl).length,
    }));

    const vens = db
      .prepare("SELECT * FROM vens ORDER BY occurred_at DESC LIMIT 12")
      .all();
    const vonas = db
      .prepare("SELECT * FROM vonas ORDER BY issued_at DESC LIMIT 12")
      .all();
    const pressReleases = db
      .prepare("SELECT * FROM press_releases ORDER BY published_at DESC LIMIT 10")
      .all();
    const quakes = db
      .prepare("SELECT * FROM quake_studies ORDER BY local_datetime DESC LIMIT 12")
      .all();
    const groundMovements = db
      .prepare("SELECT * FROM ground_movements ORDER BY local_datetime DESC LIMIT 10")
      .all();
    const visuals = db
      .prepare("SELECT * FROM visuals ORDER BY captured_at DESC LIMIT 12")
      .all();
    const helicorders = db
      .prepare("SELECT * FROM helicorders LIMIT 10")
      .all();

    const rektekRow = db
      .prepare("SELECT payload_json, fetched_at FROM kv_cache WHERE cache_key = 'rektek'")
      .get() as { payload_json: string; fetched_at: string } | undefined;
    const statsRow = db
      .prepare("SELECT payload_json, fetched_at FROM kv_cache WHERE cache_key = 'statistics'")
      .get() as { payload_json: string; fetched_at: string } | undefined;

    const { shelters, meta: shelterMeta } = getPadangShelters();
    const { areas } = getSumbarAreas();
    const barometer = getClaimsBarometer(5);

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
      rektek: rektekRow ? JSON.parse(rektekRow.payload_json) : null,
      statistics: statsRow ? JSON.parse(statsRow.payload_json) : null,
      shelters,
      shelterMeta,
      sumbarAreasCount: areas.length,
      barometer,
      attribution: {
        source: "MAGMA Indonesia, PVMBG",
        disclaimer: "Kamasi bukan kanal peringatan resmi PVMBG.",
      },
    });
  } catch (err) {
    console.error("GET /api/overview error:", err);
    return NextResponse.json({ error: "Gagal memuat ringkasan data." }, { status: 500 });
  }
}
