import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { requireApi } from "@/lib/auth";
import { writeAudit } from "@/lib/ops/audit";
import { KontakInput, validateKontak } from "@/lib/ops/admin";

export const dynamic = "force-dynamic";

/** Menambah kontak daerah berjenjang. */
export async function POST(req: Request) {
  const g = await requireApi(req, ["admin"]);
  if (g.response) return g.response;
  const parsed = KontakInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Isian kontak belum lengkap atau tidak sah." }, { status: 400 });
  const input = parsed.data;
  const db = await ensureDatabaseReady();
  const problem = await validateKontak(db, input, null);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const names = await db.query<{ code: string; name: string }>("SELECT code, name FROM admin_areas WHERE code = ANY($1)", [
    [input.kabCode, input.kecCode].filter(Boolean),
  ]);
  const nameOf = (c: string | null) => (c ? names.find((n) => n.code === c)?.name ?? null : null);
  const id = `ktk-${crypto.randomBytes(4).toString("hex")}`;
  const row = {
    id,
    kab_code: input.kabCode,
    kab_name: nameOf(input.kabCode)!,
    kec_code: input.kecCode,
    kec_name: nameOf(input.kecCode),
    jabatan: input.jabatan,
    instansi: input.instansi,
    user_id: input.userId,
    escalation_level: input.escalationLevel,
    eskalasi_ke_id: input.eskalasiKeId,
    hazard_scope: input.hazardScope,
    active: input.active,
  };
  await db.withTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO kontak_daerah (id, kab_code, kab_name, kec_code, kec_name, jabatan, instansi, channel, user_id,
                                  escalation_level, eskalasi_ke_id, hazard_scope, active, is_simulation)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'in_app',$8,$9,$10,$11::jsonb,$12,TRUE)`,
      [id, row.kab_code, row.kab_name, row.kec_code, row.kec_name, row.jabatan, row.instansi, row.user_id,
       row.escalation_level, row.eskalasi_ke_id, JSON.stringify(row.hazard_scope), row.active]
    );
    await writeAudit(tx, g.session, "KONTAK_DITAMBAH", "kontak_daerah", id, null, row);
  });
  return NextResponse.json({ ok: true, id });
}
