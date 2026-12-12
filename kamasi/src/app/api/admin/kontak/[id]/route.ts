import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { requireApi } from "@/lib/auth";
import { writeAudit } from "@/lib/ops/audit";
import { KontakInput, validateKontak } from "@/lib/ops/admin";

export const dynamic = "force-dynamic";

/** Mengubah kontak daerah. Kontak tidak dihapus (riwayat pengiriman merujuknya); cukup dinonaktifkan. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, ["admin"]);
  if (g.response) return g.response;
  const { id } = await ctx.params;
  const parsed = KontakInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Isian kontak belum lengkap atau tidak sah." }, { status: 400 });
  const input = parsed.data;
  const db = await ensureDatabaseReady();
  const problem = await validateKontak(db, input, id);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  return db.withTransaction(async (tx) => {
    const before = await tx.queryOne<Record<string, unknown>>("SELECT * FROM kontak_daerah WHERE id = $1 FOR UPDATE", [id]);
    if (!before) return NextResponse.json({ error: "Kontak tidak ditemukan." }, { status: 404 });
    if (!input.active) {
      const dependants = await tx.queryOne<{ cnt: number }>(
        "SELECT COUNT(*)::int AS cnt FROM kontak_daerah WHERE eskalasi_ke_id = $1 AND active AND id <> $1",
        [id]
      );
      if ((dependants?.cnt ?? 0) > 0 && before.active) {
        return NextResponse.json({ error: `Masih menjadi tujuan eskalasi ${dependants!.cnt} kontak aktif. Pindahkan dulu tujuan eskalasinya.` }, { status: 409 });
      }
    }
    const names = await tx.query<{ code: string; name: string }>("SELECT code, name FROM admin_areas WHERE code = ANY($1)", [
      [input.kabCode, input.kecCode].filter(Boolean),
    ]);
    const nameOf = (c: string | null) => (c ? names.find((n) => n.code === c)?.name ?? null : null);
    await tx.execute(
      `UPDATE kontak_daerah SET kab_code=$2, kab_name=$3, kec_code=$4, kec_name=$5, jabatan=$6, instansi=$7, user_id=$8,
              escalation_level=$9, eskalasi_ke_id=$10, hazard_scope=$11::jsonb, active=$12
        WHERE id=$1`,
      [id, input.kabCode, nameOf(input.kabCode), input.kecCode, nameOf(input.kecCode), input.jabatan, input.instansi,
       input.userId, input.escalationLevel, input.eskalasiKeId, JSON.stringify(input.hazardScope), input.active]
    );
    const after = await tx.queryOne<Record<string, unknown>>("SELECT * FROM kontak_daerah WHERE id = $1", [id]);
    await writeAudit(tx, g.session, before.active && !input.active ? "KONTAK_DINONAKTIFKAN" : "KONTAK_DIUBAH", "kontak_daerah", id, before, after);
    return NextResponse.json({ ok: true });
  });
}
