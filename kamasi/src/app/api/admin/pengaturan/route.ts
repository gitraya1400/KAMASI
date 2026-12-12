import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { requireApi } from "@/lib/auth";
import { loadAdminSettings } from "@/lib/ops/admin";

export const dynamic = "force-dynamic";

/** Semua bahan halaman Pengaturan Admin. */
export async function GET(req: Request) {
  const g = await requireApi(req, ["admin"]);
  if (g.response) return g.response;
  const db = await ensureDatabaseReady();
  return NextResponse.json(await loadAdminSettings(db));
}
