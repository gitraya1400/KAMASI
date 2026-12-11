import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady, parseJsonField } from "@/lib/db";
import { checkSameOrigin, getOpsSession, isWithinKabScope } from "@/lib/auth";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import { extractRecommendationActions } from "@/lib/siagaops/extractor";

export const dynamic = "force-dynamic";

const CreateLembarSchema = z.object({
  volcanoCode: z.string().trim().min(2).max(10).optional(),
  hazardType: z.enum(["VOLCANO", "GROUNDMOVE", "QUAKE"]).default("VOLCANO"),
  title: z.string().trim().min(5).max(180),
  statusLabel: z.string().trim().min(3).max(80),
  statusLevel: z.number().int().min(1).max(4).nullable().optional(),
  officialText: z.string().trim().min(10).max(2500),
  officialNumber: z.string().trim().max(100).optional(),
  targetKabs: z.array(z.string().trim().min(3).max(80)).min(1).max(10),
  slaMinutes: z.number().int().min(10).max(240).default(30),
  isSimulation: z.boolean().default(true),
});

export async function GET() {
  const session = await getOpsSession();
  const db = await ensureDatabaseReady();

  const [lembarRows, dispatchRows, helicorders] = await Promise.all([
    db.query<{
      id: string;
      source_type: string;
      source_id: string;
      hazard_type: string;
      volcano_code: string | null;
      title: string;
      status_label: string;
      status_level: number | null;
      official_text: string;
      official_number: string | null;
      official_share_url: string | null;
      extracted_actions: unknown;
      affected_areas: unknown;
      t0_issued_at: string;
      sla_minutes: number;
      is_active: boolean;
      is_simulation: boolean;
    }>("SELECT * FROM lembar_rekomendasi ORDER BY t0_issued_at DESC LIMIT 20"),
    db.query<{
      id: string;
      lembar_id: string;
      kontak_id: string;
      kab_name: string;
      kec_code: string | null;
      kec_name: string | null;
      t0_at: string;
      sent_at: string;
      t1_received_at: string | null;
      t1_understood: boolean;
      t2_action_at: string | null;
      t2_action_note: string | null;
      t3_completed_at: string | null;
      t3_completion_note: string | null;
      kendala_note: string | null;
      status: string;
      sla_minutes: number;
      escalated_at: string | null;
      escalated_to: string | null;
      confirmed_by: string | null;
      is_simulation: boolean;
      jabatan: string;
      instansi: string;
    }>(`
      SELECT p.*, k.jabatan, k.instansi
      FROM pengiriman_konfirmasi p
      JOIN kontak_daerah k ON k.id = p.kontak_id
      ORDER BY p.t0_at DESC, p.kab_name ASC
    `),
    db.query<{
      scnl: string;
      volcano_code: string;
      volcano_name: string | null;
      station: string | null;
      preview_url: string | null;
    }>("SELECT scnl, volcano_code, volcano_name, station, preview_url FROM helicorders LIMIT 12"),
  ]);

  const nowMs = Date.now();
  const dispatchByLembar = new Map<string, Array<Record<string, unknown>>>();

  for (const d of dispatchRows) {
    const elapsedMin = Math.max(0, Math.round((nowMs - new Date(d.t0_at).getTime()) / 60_000));
    const isOverdue = !d.t2_action_at && elapsedMin > d.sla_minutes;
    const canConfirm = Boolean(
      session &&
        (session.role === "esdm" ||
          session.role === "admin" ||
          (session.role === "pemda" && isWithinKabScope(session, d.kab_name)))
    );

    const list = dispatchByLembar.get(d.lembar_id) ?? [];
    list.push({
      ...d,
      elapsed_minutes: elapsedMin,
      is_overdue: isOverdue,
      can_confirm: canConfirm,
    });
    dispatchByLembar.set(d.lembar_id, list);
  }

  const items = lembarRows.map((l) => ({
    ...l,
    extracted_actions: parseJsonField(l.extracted_actions, []),
    affected_areas: parseJsonField(l.affected_areas, []),
    dispatches: session ? dispatchByLembar.get(l.id) ?? [] : [],
    dispatch_count: (dispatchByLembar.get(l.id) ?? []).length,
    helicorders: l.volcano_code
      ? helicorders.filter((h) => h.volcano_code === l.volcano_code)
      : [],
  }));

  return NextResponse.json({
    authenticated: Boolean(session),
    role: session?.role ?? null,
    scopeKab: session?.scopeKab ?? [],
    items,
    simulationNotice:
      "Kontak daerah & status konfirmasi T1–T3 adalah data contoh berlabel SIMULASI; teks rekomendasi berasal dari data resmi MAGMA PVMBG.",
  });
}

export async function POST(req: Request) {
  if (!checkSameOrigin(req)) {
    return NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 });
  }
  const session = await getOpsSession();
  if (!session || (session.role !== "esdm" && session.role !== "admin")) {
    return NextResponse.json(
      { error: "Pembuatan lembar manual hanya diizinkan untuk peran ESDM / Admin." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }

  const parsed = CreateLembarSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data lembar rekomendasi tidak valid." },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  const id = `lmb-${crypto.randomBytes(4).toString("hex")}`;
  const now = new Date().toISOString();
  const ext = extractRecommendationActions(parsed.data.officialText, parsed.data.statusLevel ?? null);

  await db.execute(
    `
    INSERT INTO lembar_rekomendasi (
      id, source_type, source_id, hazard_type, volcano_code, title, status_label, status_level,
      official_text, official_number, extracted_actions, affected_areas,
      t0_issued_at, sla_minutes, is_active, is_simulation
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8,
      $9, $10, $11::jsonb, $12::jsonb,
      $13, $14, TRUE, $15
    )
    `,
    [
      id,
      parsed.data.isSimulation ? "SIMULASI" : "VAR",
      id,
      parsed.data.hazardType,
      parsed.data.volcanoCode ?? null,
      parsed.data.title,
      parsed.data.statusLabel,
      parsed.data.statusLevel ?? null,
      parsed.data.officialText,
      parsed.data.officialNumber ?? id,
      JSON.stringify(ext.actions),
      JSON.stringify(
        parsed.data.targetKabs.map((k) => ({
          kab_name: k.toUpperCase(),
          kec_codes: [],
          krb_zones: ext.mentionedKrbZones,
        }))
      ),
      now,
      parsed.data.slaMinutes,
      parsed.data.isSimulation,
    ]
  );

  const contacts = await db.query<{ id: string; kab_name: string; kec_name: string | null }>(
    "SELECT id, kab_name, kec_name FROM kontak_daerah WHERE active = TRUE AND escalation_level = 1"
  );

  const targetUpper = new Set(parsed.data.targetKabs.map((k) => k.toUpperCase()));
  let dispatched = 0;
  for (const c of contacts) {
    if (!targetUpper.has(c.kab_name.toUpperCase())) continue;
    const dspId = `dsp-${crypto.randomBytes(5).toString("hex")}`;
    await db.execute(
      `
      INSERT INTO pengiriman_konfirmasi (
        id, lembar_id, kontak_id, kab_name, kec_name, t0_at, sent_at, status, sla_minutes, is_simulation, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $6, 'terkirim', $7, TRUE, $6)
      ON CONFLICT (lembar_id, kontak_id) DO NOTHING
      `,
      [dspId, id, c.id, c.kab_name, c.kec_name, now, parsed.data.slaMinutes]
    );
    dispatched += 1;
  }

  await db.execute(
    `
    INSERT INTO audit_logs (actor_email, actor_role, action, entity_type, entity_id, after_json, created_at)
    VALUES ($1, $2, 'CREATE_LEMBAR', 'lembar_rekomendasi', $3, $4::jsonb, $5)
    `,
    [session.email, session.role, id, JSON.stringify({ title: parsed.data.title, dispatched }), now]
  );

  emitPipelineEvent("lembar_created", { lembarId: id, title: parsed.data.title, dispatched });

  return NextResponse.json({ ok: true, id, dispatched, extractedActions: ext.actions });
}
