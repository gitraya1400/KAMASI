import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady } from "@/lib/db";
import { checkSameOrigin, getOpsSession, isWithinKabScope } from "@/lib/auth";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import { sanitizeTextInput } from "@/lib/security";

export const dynamic = "force-dynamic";

const ConfirmSchema = z.object({
  dispatchId: z.string().trim().min(3).max(80),
  action: z.enum(["confirm_t1", "confirm_t2", "confirm_t3", "report_kendala", "escalate"]),
  note: z.string().max(500).optional(),
});

export async function PATCH(req: Request) {
  if (!checkSameOrigin(req)) {
    return NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 });
  }
  const session = await getOpsSession();
  if (!session) {
    return NextResponse.json({ error: "Autentikasi peran diperlukan." }, { status: 401 });
  }
  if (session.role === "relawan") {
    return NextResponse.json(
      { error: "Konfirmasi T1–T3 atau eskalasi kartu hanya dapat dilakukan oleh Pemda atau ESDM." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }

  const parsed = ConfirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parameter konfirmasi tidak valid." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const existing = await db.queryOne<{
    id: string;
    lembar_id: string;
    kab_name: string;
    t1_received_at: string | null;
    t2_action_at: string | null;
    t3_completed_at: string | null;
    status: string;
  }>("SELECT * FROM pengiriman_konfirmasi WHERE id = $1", [parsed.data.dispatchId]);

  if (!existing) {
    return NextResponse.json({ error: "Kartu pengiriman tidak ditemukan." }, { status: 404 });
  }

  if (session.role === "pemda" && !isWithinKabScope(session, existing.kab_name)) {
    return NextResponse.json(
      { error: `Wilayah ${existing.kab_name} berada di luar cakupan kewenangan Pemda Anda.` },
      { status: 403 }
    );
  }

  const now = new Date().toISOString();
  const cleanNote = sanitizeTextInput(parsed.data.note || "", 500);

  if (parsed.data.action === "confirm_t1") {
    await db.execute(
      `
      UPDATE pengiriman_konfirmasi
      SET t1_received_at = COALESCE(t1_received_at, $1),
          t1_understood = TRUE,
          status = CASE WHEN t2_action_at IS NOT NULL THEN status ELSE 'diterima' END,
          confirmed_by = $2,
          updated_at = $1
      WHERE id = $3
      `,
      [now, session.email, existing.id]
    );
  } else if (parsed.data.action === "confirm_t2") {
    await db.execute(
      `
      UPDATE pengiriman_konfirmasi
      SET t1_received_at = COALESCE(t1_received_at, $1),
          t1_understood = TRUE,
          t2_action_at = COALESCE(t2_action_at, $1),
          t2_action_note = $2,
          status = 'ditindaklanjuti',
          confirmed_by = $3,
          updated_at = $1
      WHERE id = $4
      `,
      [now, cleanNote || "Tindak lanjut awal telah dijalankan oleh Pemda.", session.email, existing.id]
    );
  } else if (parsed.data.action === "confirm_t3") {
    await db.execute(
      `
      UPDATE pengiriman_konfirmasi
      SET t1_received_at = COALESCE(t1_received_at, $1),
          t1_understood = TRUE,
          t2_action_at = COALESCE(t2_action_at, $1),
          t3_completed_at = $1,
          t3_completion_note = $2,
          status = 'selesai',
          confirmed_by = $3,
          updated_at = $1
      WHERE id = $4
      `,
      [now, cleanNote || "Tindak lanjut dinyatakan selesai oleh Pemda.", session.email, existing.id]
    );
  } else if (parsed.data.action === "report_kendala") {
    await db.execute(
      `
      UPDATE pengiriman_konfirmasi
      SET t1_received_at = COALESCE(t1_received_at, $1),
          kendala_note = $2,
          status = 'kendala',
          confirmed_by = $3,
          updated_at = $1
      WHERE id = $4
      `,
      [now, cleanNote || "Dilaporkan terdapat kendala lapangan.", session.email, existing.id]
    );
  } else if (parsed.data.action === "escalate") {
    await db.execute(
      `
      UPDATE pengiriman_konfirmasi
      SET escalated_at = $1,
          escalated_to = 'BPBD Provinsi Sumatera Barat [SIMULASI]',
          status = 'eskalasi',
          updated_at = $1
      WHERE id = $2
      `,
      [now, existing.id]
    );
  }

  const updated = await db.queryOne("SELECT * FROM pengiriman_konfirmasi WHERE id = $1", [existing.id]);

  await db.execute(
    `
    INSERT INTO audit_logs (actor_email, actor_role, action, entity_type, entity_id, before_json, after_json, created_at)
    VALUES ($1, $2, $3, 'pengiriman_konfirmasi', $4, $5::jsonb, $6::jsonb, $7)
    `,
    [
      session.email,
      session.role,
      `DISPATCH_${parsed.data.action.toUpperCase()}`,
      existing.id,
      JSON.stringify(existing),
      JSON.stringify(updated ?? null),
      now,
    ]
  );

  emitPipelineEvent("konfirmasi_updated", {
    dispatchId: existing.id,
    lembarId: existing.lembar_id,
    action: parsed.data.action,
    kabName: existing.kab_name,
  });

  return NextResponse.json({ ok: true, updated });
}
