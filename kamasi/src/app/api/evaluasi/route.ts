import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { requireApi } from "@/lib/auth";
import { loadBuktiAturanB } from "@/lib/eval/bukti";
import { buildUjiMundurView } from "@/lib/eval/ujiMundur";

export const dynamic = "force-dynamic";

/** Bukti evaluasi untuk dasbor ESDM: uji mundur prioritas (M1) dan kepatuhan aturan usulan tim (B). */
export async function GET(req: Request) {
  const g = await requireApi(req, ["esdm", "admin"]);
  if (g.response) return g.response;
  const db = await ensureDatabaseReady();
  const aturanB = await loadBuktiAturanB(db);
  let ujiMundur = null;
  try {
    ujiMundur = buildUjiMundurView();
  } catch (err) {
    console.error("Data uji mundur tidak terbaca:", err);
  }
  return NextResponse.json({ aturanB, ujiMundur, dihitungPada: new Date().toISOString() });
}
