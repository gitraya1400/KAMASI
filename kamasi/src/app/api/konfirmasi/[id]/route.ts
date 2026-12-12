import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady } from "@/lib/db";
import { canActKab, requireApi } from "@/lib/auth";
import { writeAudit } from "@/lib/ops/audit";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import { sanitizeTextInput } from "@/lib/security";

export const dynamic = "force-dynamic";

const ActionSchema = z.discriminatedUnion("aksi", [
  z.object({ aksi: z.literal("terima"), paham: z.boolean().default(true) }),
  z.object({
    aksi: z.literal("tindak"),
    catatan: z.string().trim().min(3).max(600),
    penanggungJawab: z.string().trim().min(2).max(120),
  }),
  z.object({ aksi: z.literal("selesai"), catatan: z.string().trim().min(3).max(600) }),
  z.object({ aksi: z.literal("kendala"), catatan: z.string().trim().min(3).max(600) }),
]);

/** Konfirmasi T1 (diterima & dipahami), T2 (tindak lanjut pertama), T3 (selesai), atau kendala. Hanya Pemda di wilayahnya. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, ["pemda"]);
  if (g.response) return g.response;
  const { id } = await params;

  const parsed = ActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Data konfirmasi tidak valid." }, { status: 400 });
  const body = parsed.data;

  const db = await ensureDatabaseReady();
  const before = await db.queryOne<{
    id: string;
    kab_code: string;
    kec_name: string | null;
    status: string;
    t1_received_at: string | null;
    t2_action_at: string | null;
    t3_completed_at: string | null;
    kendala_note: string | null;
  }>(
    "SELECT id, kab_code, kec_name, status, t1_received_at, t2_action_at, t3_completed_at, kendala_note FROM pengiriman_konfirmasi WHERE id = $1",
    [id]
  );
  if (!before) return NextResponse.json({ error: "Pengiriman tidak ditemukan." }, { status: 404 });
  if (!canActKab(g.session, before.kab_code)) {
    return NextResponse.json({ error: "Pengiriman ini di luar wilayah kerja Anda." }, { status: 403 });
  }
  if (before.t3_completed_at) return NextResponse.json({ error: "Kartu sudah selesai." }, { status: 409 });

  const who = g.session.email;
  let n = 0;
  switch (body.aksi) {
    case "terima":
      if (before.t1_received_at) return NextResponse.json({ error: "Sudah dikonfirmasi diterima." }, { status: 409 });
      n = await db.execute(
        `UPDATE pengiriman_konfirmasi
            SET t1_received_at = NOW(), t1_understood = $2, status = CASE WHEN status = 'terkirim' OR status = 'eskalasi' THEN 'diterima' ELSE status END,
                confirmed_by = $3, updated_at = NOW()
          WHERE id = $1 AND t1_received_at IS NULL`,
        [id, body.paham, who]
      );
      break;
    case "tindak":
      if (!before.t1_received_at) return NextResponse.json({ error: "Konfirmasi diterima dulu." }, { status: 409 });
      if (before.t2_action_at) return NextResponse.json({ error: "Tindak lanjut pertama sudah tercatat." }, { status: 409 });
      n = await db.execute(
        `UPDATE pengiriman_konfirmasi
            SET t2_action_at = NOW(), t2_action_note = $2, penanggung_jawab = $3, status = 'ditindaklanjuti',
                confirmed_by = $4, updated_at = NOW()
          WHERE id = $1 AND t2_action_at IS NULL`,
        [id, sanitizeTextInput(body.catatan, 600), sanitizeTextInput(body.penanggungJawab, 120), who]
      );
      break;
    case "selesai":
      if (!before.t2_action_at) return NextResponse.json({ error: "Catat tindak lanjut pertama dulu." }, { status: 409 });
      n = await db.execute(
        `UPDATE pengiriman_konfirmasi
            SET t3_completed_at = NOW(), t3_completion_note = $2, status = 'selesai', confirmed_by = $3, updated_at = NOW()
          WHERE id = $1 AND t3_completed_at IS NULL`,
        [id, sanitizeTextInput(body.catatan, 600), who]
      );
      break;
    case "kendala":
      n = await db.execute(
        `UPDATE pengiriman_konfirmasi
            SET kendala_note = $2, status = CASE WHEN t2_action_at IS NULL THEN 'kendala' ELSE status END,
                confirmed_by = $3, updated_at = NOW()
          WHERE id = $1`,
        [id, sanitizeTextInput(body.catatan, 600), who]
      );
      break;
  }
  if (n === 0) return NextResponse.json({ error: "Status sudah berubah. Muat ulang." }, { status: 409 });

  const after = await db.queryOne("SELECT status, t1_received_at, t2_action_at, t3_completed_at, kendala_note, penanggung_jawab FROM pengiriman_konfirmasi WHERE id = $1", [id]);
  const auditAction = { terima: "KONFIRMASI_T1", tindak: "KONFIRMASI_T2", selesai: "KONFIRMASI_T3", kendala: "LAPOR_KENDALA" }[body.aksi];
  await writeAudit(db, g.session, auditAction, "pengiriman_konfirmasi", id, before, after);
  emitPipelineEvent("konfirmasi_updated", { id, aksi: body.aksi, kecamatan: before.kec_name });

  return NextResponse.json({ ok: true, pengiriman: after });
}
