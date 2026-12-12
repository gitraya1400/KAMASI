import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { requireApi } from "@/lib/auth";
import { writeAudit } from "@/lib/ops/audit";
import { HAZARDS, TauInput } from "@/lib/ops/admin";

export const dynamic = "force-dynamic";

/** Menetapkan τ untuk satu bahaya (umum atau khusus satu kabupaten/kota). */
export async function PUT(req: Request) {
  const g = await requireApi(req, ["admin"]);
  if (g.response) return g.response;
  const parsed = TauInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "τ harus 5 menit sampai 7 hari." }, { status: 400 });
  const { hazard, kabCode, tauMenit, atasArahan } = parsed.data;
  const db = await ensureDatabaseReady();
  if (kabCode) {
    const k = await db.queryOne<{ level: string }>("SELECT level FROM admin_areas WHERE code = $1", [kabCode]);
    if (k?.level !== "city") return NextResponse.json({ error: "Wilayah kabupaten/kota tidak dikenal." }, { status: 400 });
  }
  return db.withTransaction(async (tx) => {
    const before = await tx.queryOne<Record<string, unknown> & { id: number }>(
      "SELECT * FROM pengaturan_tau WHERE hazard_type = $1 AND kab_code IS NOT DISTINCT FROM $2 FOR UPDATE",
      [hazard, kabCode]
    );
    if (before) {
      await tx.execute(
        "UPDATE pengaturan_tau SET tau_menit = $2, atas_arahan = $3, diubah_oleh = $4, diubah_at = NOW() WHERE id = $1",
        [before.id, tauMenit, atasArahan, g.session.email]
      );
    } else {
      await tx.execute(
        `INSERT INTO pengaturan_tau (hazard_type, kab_code, tau_menit, atas_arahan, diubah_oleh, diubah_at, is_simulation)
         VALUES ($1, $2, $3, $4, $5, NOW(), TRUE)`,
        [hazard, kabCode, tauMenit, atasArahan, g.session.email]
      );
    }
    await writeAudit(tx, g.session, "TAU_DIUBAH", "pengaturan_tau", `${hazard}:${kabCode ?? "umum"}`, before ?? null, {
      hazard, kab_code: kabCode, tau_menit: tauMenit, atas_arahan: atasArahan,
    });
    return NextResponse.json({ ok: true });
  });
}

/** Menghapus aturan τ khusus kabupaten (aturan umum per bahaya tidak bisa dihapus). */
export async function DELETE(req: Request) {
  const g = await requireApi(req, ["admin"]);
  if (g.response) return g.response;
  const url = new URL(req.url);
  const hazard = url.searchParams.get("hazard");
  const kab = url.searchParams.get("kab");
  if (!hazard || !(HAZARDS as readonly string[]).includes(hazard) || !kab) {
    return NextResponse.json({ error: "Hanya aturan khusus kabupaten yang bisa dihapus." }, { status: 400 });
  }
  const db = await ensureDatabaseReady();
  return db.withTransaction(async (tx) => {
    const before = await tx.queryOne<Record<string, unknown>>("SELECT * FROM pengaturan_tau WHERE hazard_type = $1 AND kab_code = $2", [hazard, kab]);
    if (!before) return NextResponse.json({ error: "Aturan tidak ditemukan." }, { status: 404 });
    await tx.execute("DELETE FROM pengaturan_tau WHERE hazard_type = $1 AND kab_code = $2", [hazard, kab]);
    await writeAudit(tx, g.session, "TAU_KHUSUS_DIHAPUS", "pengaturan_tau", `${hazard}:${kab}`, before, null);
    return NextResponse.json({ ok: true });
  });
}
