import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady, parseJsonField } from "@/lib/db";
import { checkSameOrigin, getOpsSession, isWithinKabScope } from "@/lib/auth";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import { sanitizeTextInput } from "@/lib/security";

export const dynamic = "force-dynamic";

interface VolunteerOffer {
  email: string;
  name: string;
  status: "menunggu" | "diterima" | "ditolak";
  note: string;
  progressNote?: string;
  updatedAt: string;
}

const CreateTaskSchema = z.object({
  lembarId: z.string().trim().max(60).nullable().optional(),
  laporanId: z.string().trim().max(60).nullable().optional(),
  kabName: z.string().trim().min(3).max(80),
  kecName: z.string().trim().min(2).max(80),
  title: z.string().trim().min(5).max(160),
  actionCategory: z.enum([
    "Penyampaian informasi ke warga",
    "Kesiapsiagaan",
    "Pendampingan warga di zona aman",
    "Dukungan data & laporan lapangan",
  ]),
  description: z.string().trim().min(10).max(800),
  neededVolunteers: z.number().int().min(1).max(100).default(5),
  prohibitedZoneGuard: z.string().trim().min(10).max(400),
});

const PatchTaskSchema = z.object({
  taskId: z.string().trim().min(3).max(60),
  action: z.enum(["offer", "decide_offer", "update_progress", "close_task"]),
  volunteerEmail: z.string().email().optional(),
  decision: z.enum(["diterima", "ditolak"]).optional(),
  note: z.string().max(400).optional(),
});

export async function GET() {
  const session = await getOpsSession();
  if (!session) {
    return NextResponse.json({ error: "Autentikasi diperlukan untuk mengakses papan kolaborasi." }, { status: 401 });
  }

  const db = await ensureDatabaseReady();
  const rows = await db.query<Record<string, unknown>>(
    "SELECT * FROM kolaborasi_tugas ORDER BY created_at DESC LIMIT 40"
  );

  const tasks = rows.map((t) => ({
    ...t,
    offers: parseJsonField<VolunteerOffer[]>(t.offers, []),
    is_simulation: Boolean(t.is_simulation),
    can_manage:
      session.role === "esdm" ||
      session.role === "admin" ||
      (session.role === "pemda" && isWithinKabScope(session, String(t.kab_name))),
  }));

  return NextResponse.json({
    role: session.role,
    userEmail: session.email,
    scopeKab: session.scopeKab,
    tasks,
    safetyNotice:
      "Relawan dilarang diarahkan masuk ke zona yang dilarang rekomendasi resmi PVMBG. Pemda memegang kewenangan penuh menerima/menolak kesediaan relawan.",
  });
}

export async function POST(req: Request) {
  if (!checkSameOrigin(req)) {
    return NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 });
  }
  const session = await getOpsSession();
  if (!session) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }
  if (session.role === "relawan") {
    return NextResponse.json(
      { error: "Daftar kebutuhan kolaborasi hanya dibuka oleh Pemda atau ESDM." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }

  const parsed = CreateTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data kebutuhan kolaborasi tidak valid." },
      { status: 400 }
    );
  }

  if (session.role === "pemda" && !isWithinKabScope(session, parsed.data.kabName)) {
    return NextResponse.json(
      { error: `Wilayah ${parsed.data.kabName} berada di luar cakupan Pemda Anda.` },
      { status: 403 }
    );
  }

  const db = await ensureDatabaseReady();
  const id = `kol-${crypto.randomBytes(4).toString("hex")}`;
  const now = new Date().toISOString();

  await db.execute(
    `
    INSERT INTO kolaborasi_tugas (
      id, lembar_id, laporan_id, kab_name, kec_name, title, action_category, description,
      needed_volunteers, prohibited_zone_guard, opened_by, status, offers, is_simulation, created_at, updated_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8,
      $9, $10, $11, 'dibuka', '[]'::jsonb, TRUE, $12, $12
    )
    `,
    [
      id,
      parsed.data.lembarId ?? null,
      parsed.data.laporanId ?? null,
      parsed.data.kabName.toUpperCase(),
      sanitizeTextInput(parsed.data.kecName, 80),
      sanitizeTextInput(parsed.data.title, 160),
      parsed.data.actionCategory,
      sanitizeTextInput(parsed.data.description, 800),
      parsed.data.neededVolunteers,
      sanitizeTextInput(parsed.data.prohibitedZoneGuard, 400),
      session.email,
      now,
    ]
  );

  await db.execute(
    `
    INSERT INTO audit_logs (actor_email, actor_role, action, entity_type, entity_id, after_json, created_at)
    VALUES ($1, $2, 'OPEN_COLLABORATION', 'kolaborasi_tugas', $3, $4::jsonb, $5)
    `,
    [session.email, session.role, id, JSON.stringify({ title: parsed.data.title }), now]
  );

  emitPipelineEvent("kolaborasi_updated", { action: "opened", id, kabName: parsed.data.kabName });
  return NextResponse.json({ ok: true, id });
}

export async function PATCH(req: Request) {
  if (!checkSameOrigin(req)) {
    return NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 });
  }
  const session = await getOpsSession();
  if (!session) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }

  const parsed = PatchTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parameter kolaborasi tidak valid." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const existing = await db.queryOne<{
    id: string;
    kab_name: string;
    status: string;
    offers: unknown;
  }>("SELECT id, kab_name, status, offers FROM kolaborasi_tugas WHERE id = $1", [parsed.data.taskId]);

  if (!existing) {
    return NextResponse.json({ error: "Kebutuhan kolaborasi tidak ditemukan." }, { status: 404 });
  }

  const offers = parseJsonField<VolunteerOffer[]>(existing.offers, []);
  const now = new Date().toISOString();
  const cleanNote = sanitizeTextInput(parsed.data.note || "", 400);
  let nextStatus = existing.status;

  if (parsed.data.action === "offer") {
    const idx = offers.findIndex((o) => o.email === session.email);
    const entry: VolunteerOffer = {
      email: session.email,
      name: session.name,
      status: "menunggu",
      note: cleanNote || "Siap mendukung kegiatan sesuai batas zona aman rekomendasi PVMBG.",
      updatedAt: now,
    };
    if (idx >= 0) offers[idx] = entry;
    else offers.push(entry);
  } else if (parsed.data.action === "decide_offer") {
    if (session.role === "relawan") {
      return NextResponse.json(
        { error: "Hanya Pemda / ESDM yang dapat menerima atau menolak tawaran relawan." },
        { status: 403 }
      );
    }
    if (session.role === "pemda" && !isWithinKabScope(session, existing.kab_name)) {
      return NextResponse.json(
        { error: `Wilayah ${existing.kab_name} di luar kewenangan Pemda Anda.` },
        { status: 403 }
      );
    }
    if (!parsed.data.volunteerEmail || !parsed.data.decision) {
      return NextResponse.json({ error: "Email relawan dan keputusan wajib diisi." }, { status: 400 });
    }
    const target = offers.find((o) => o.email === parsed.data.volunteerEmail);
    if (!target) {
      return NextResponse.json({ error: "Tawaran relawan tidak ditemukan." }, { status: 404 });
    }
    target.status = parsed.data.decision;
    target.updatedAt = now;
    if (parsed.data.decision === "diterima" && nextStatus === "dibuka") {
      nextStatus = "berjalan";
    }
  } else if (parsed.data.action === "update_progress") {
    const target = offers.find((o) => o.email === (parsed.data.volunteerEmail || session.email));
    if (target) {
      target.progressNote = cleanNote || "Progres diperbarui.";
      target.updatedAt = now;
    }
  } else if (parsed.data.action === "close_task") {
    if (session.role === "relawan") {
      return NextResponse.json({ error: "Hanya Pemda / ESDM yang dapat menyelesaikan tugas." }, { status: 403 });
    }
    nextStatus = "selesai";
  }

  await db.execute(
    "UPDATE kolaborasi_tugas SET status = $1, offers = $2::jsonb, updated_at = $3 WHERE id = $4",
    [nextStatus, JSON.stringify(offers), now, existing.id]
  );

  await db.execute(
    `
    INSERT INTO audit_logs (actor_email, actor_role, action, entity_type, entity_id, before_json, after_json, created_at)
    VALUES ($1, $2, $3, 'kolaborasi_tugas', $4, $5::jsonb, $6::jsonb, $7)
    `,
    [
      session.email,
      session.role,
      `COLLAB_${parsed.data.action.toUpperCase()}`,
      existing.id,
      JSON.stringify({ status: existing.status }),
      JSON.stringify({ status: nextStatus, offersCount: offers.length }),
      now,
    ]
  );

  emitPipelineEvent("kolaborasi_updated", {
    taskId: existing.id,
    action: parsed.data.action,
    status: nextStatus,
  });

  return NextResponse.json({ ok: true, status: nextStatus, offers });
}
