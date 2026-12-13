import { NextResponse } from "next/server";
import { ensureDatabaseReady, parseJsonField } from "@/lib/db";
import { getDataFreshness } from "@/lib/magma/sync";
import { requireApi } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await requireApi(req);
  if (g.response) return g.response;
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code")?.toUpperCase().trim();
  const region = searchParams.get("region")?.toLowerCase().trim();

  const db = await ensureDatabaseReady();
  const freshness = await getDataFreshness();

  if (code) {
    const volcano = await db.queryOne(
      "SELECT code, smithsonian_id, name, kab, prov, elev_m, lat, lon, status_level, status_text, status_since, has_vona, var_url, fetched_at FROM volcanoes WHERE code = $1",
      [code]
    );
    if (!volcano) {
      return NextResponse.json({ error: "Gunung api tidak ditemukan." }, { status: 404 });
    }
    const [latestVar, recentVens, recentVonas, recentPress, visuals] = await Promise.all([
      db.queryOne<Record<string, unknown>>(
        "SELECT * FROM var_reports WHERE volcano_code = $1 ORDER BY tanggal DESC NULLS LAST, fetched_at DESC LIMIT 1",
        [code]
      ),
      db.query("SELECT * FROM vens WHERE volcano_code = $1 ORDER BY occurred_at DESC LIMIT 5", [code]),
      db.query("SELECT * FROM vonas WHERE volcano_code = $1 ORDER BY issued_at DESC LIMIT 5", [code]),
      db.query("SELECT * FROM press_releases WHERE volcano_code = $1 ORDER BY published_at DESC LIMIT 5", [code]),
      db.query("SELECT * FROM visuals WHERE volcano_code = $1", [code]),
    ]);

    return NextResponse.json({
      freshness,
      volcano,
      latestVar: latestVar
        ? {
            ...latestVar,
            gempa: parseJsonField<string[]>(latestVar.gempa_json, []),
          }
        : null,
      recentVens,
      recentVonas,
      recentPress,
      visuals,
    });
  }

  let query = `
    SELECT v.code, v.smithsonian_id, v.name, v.kab, v.prov, v.elev_m, v.lat, v.lon,
           v.status_level, v.status_text, v.status_since, v.has_vona, v.var_url, v.fetched_at,
           vr.noticenumber AS var_noticenumber, vr.tanggal AS var_tanggal,
           vr.visual_text AS var_visual_text, vr.klimatologi_text AS var_klimatologi_text,
           vr.gempa_json AS var_gempa_json, vr.rekomendasi AS var_rekomendasi,
           vr.share_url AS var_share_url, vr.photo_url AS var_photo_url
    FROM volcanoes v
    -- Hanya VAR terbaru per gunung (var_reports menyimpan riwayat; join biasa menggandakan baris)
    LEFT JOIN LATERAL (
      SELECT * FROM var_reports r WHERE r.volcano_code = v.code ORDER BY r.tanggal DESC NULLS LAST, r.fetched_at DESC LIMIT 1
    ) vr ON TRUE
  `;
  if (region === "sumbar") {
    query += " WHERE v.code IN ('MAR', 'TAL', 'TAN', 'KER') ";
  }
  query += " ORDER BY v.status_level DESC, v.name ASC";

  const rows = await db.query(query);
  return NextResponse.json({ freshness, volcanoes: rows });
}
