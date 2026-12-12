import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { requireApi } from "@/lib/auth";
import { loadLembarById } from "@/lib/ops/penugasan";
import { checkTaskZone } from "@/lib/ops/zona";

export const dynamic = "force-dynamic";

/** Pratinjau guardrail zona sebelum tugas disimpan: /api/tugas/zona?lembarId=…&lat=…&lon=… */
export async function GET(req: Request) {
  const g = await requireApi(req, ["pemda"]);
  if (g.response) return g.response;
  const url = new URL(req.url);
  const lembarId = url.searchParams.get("lembarId") ?? "";
  const lat = Number(url.searchParams.get("lat"));
  const lon = Number(url.searchParams.get("lon"));
  if (!lembarId || !Number.isFinite(lat) || !Number.isFinite(lon) || lat < -11.5 || lat > 6.5 || lon < 94.5 || lon > 141.5) {
    return NextResponse.json({ error: "Titik atau rekomendasi tidak valid." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const lembar = await loadLembarById(db, lembarId);
  if (!lembar || !lembar.kabCodes.some((k) => g.session.kabScope.includes(k))) {
    return NextResponse.json({ error: "Rekomendasi tidak ditemukan." }, { status: 404 });
  }
  const zona = await checkTaskZone(
    db,
    { hazard_type: lembar.hazard, volcano_code: lembar.volcanoCode, status_level: lembar.statusLevel, official_text: lembar.officialText },
    lat,
    lon
  );
  return NextResponse.json(zona);
}
