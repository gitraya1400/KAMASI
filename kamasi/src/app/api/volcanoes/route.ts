import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { getDataFreshness } from "@/lib/magma/sync";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code")?.toUpperCase().trim();
  const region = searchParams.get("region")?.toLowerCase().trim();

  const db = ensureDatabaseReady();
  const freshness = getDataFreshness();

  if (code) {
    const volcano = db.prepare("SELECT * FROM volcanoes WHERE code = ?").get(code);
    if (!volcano) {
      return NextResponse.json({ error: "Gunung api tidak ditemukan." }, { status: 404 });
    }
    const latestVar = db
      .prepare("SELECT * FROM var_reports WHERE volcano_code = ? ORDER BY tanggal DESC LIMIT 1")
      .get(code) as Record<string, unknown> | undefined;
    const recentVens = db
      .prepare("SELECT * FROM vens WHERE volcano_code = ? ORDER BY occurred_at DESC LIMIT 5")
      .all(code);
    const recentVonas = db
      .prepare("SELECT * FROM vonas WHERE volcano_code = ? ORDER BY issued_at DESC LIMIT 5")
      .all(code);
    const recentPress = db
      .prepare("SELECT * FROM press_releases WHERE volcano_code = ? ORDER BY published_at DESC LIMIT 5")
      .all(code);
    const visuals = db.prepare("SELECT * FROM visuals WHERE volcano_code = ?").all(code);

    return NextResponse.json({
      freshness,
      volcano,
      latestVar: latestVar
        ? {
            ...latestVar,
            gempa: latestVar.gempa_json ? JSON.parse(String(latestVar.gempa_json)) : [],
          }
        : null,
      recentVens,
      recentVonas,
      recentPress,
      visuals,
    });
  }

  let query = `
    SELECT v.*, vr.noticenumber AS var_noticenumber, vr.tanggal AS var_tanggal,
           vr.visual_text AS var_visual_text, vr.klimatologi_text AS var_klimatologi_text,
           vr.gempa_json AS var_gempa_json, vr.rekomendasi AS var_rekomendasi,
           vr.share_url AS var_share_url, vr.photo_url AS var_photo_url
    FROM volcanoes v
    LEFT JOIN var_reports vr ON vr.volcano_code = v.code
  `;
  if (region === "sumbar") {
    query += " WHERE v.code IN ('MAR', 'TAL', 'TAN', 'KER') ";
  }
  query += " ORDER BY v.status_level DESC, v.name ASC";

  const rows = db.prepare(query).all();
  return NextResponse.json({ freshness, volcanoes: rows });
}
