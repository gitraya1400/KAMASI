import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { isProvinsiSession, readScope, requireApi } from "@/lib/auth";
import { loadDasbor } from "@/lib/ops/dasbor";

export const dynamic = "force-dynamic";

/** Dasbor waktu komunikasi + antrean verifikasi. ESDM: lintas wilayah, jalur teknis. Pemda: wilayahnya (Kab/Kota atau Provinsi), jalur kebutuhan. */
export async function GET(req: Request) {
  const g = await requireApi(req, ["esdm", "pemda"]);
  if (g.response) return g.response;
  const db = await ensureDatabaseReady();
  const lane = g.session.role === "esdm" ? "teknis" : "kebutuhan";
  const scopeLevel = g.session.role === "esdm" ? "nasional" : isProvinsiSession(g.session) ? "provinsi" : "kabupaten";
  const data = await loadDasbor(db, readScope(g.session), lane);
  return NextResponse.json({ ...data, role: g.session.role, lane, scopeLevel, userName: g.session.name });
}
