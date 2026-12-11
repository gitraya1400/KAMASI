import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady, parseJsonField } from "@/lib/db";
import { checkSameOrigin, getOpsSession, isWithinKabScope } from "@/lib/auth";
import { getSumbarAreas } from "@/lib/geo/reference";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import { sanitizeTextInput } from "@/lib/security";

export const dynamic = "force-dynamic";

const CreateReportSchema = z.object({
  lembarId: z.string().trim().max(60).nullable().optional(),
  kecCode: z.string().trim().min(4).max(12),
  hazardType: z.enum(["VOLCANO", "GROUNDMOVE", "QUAKE"]).default("VOLCANO"),
  conditionSummary: z.string().trim().min(10).max(800),
  needsList: z.array(z.string().trim().min(2).max(80)).max(6).default([]),
  urgency: z.enum(["rendah", "sedang", "tinggi"]).default("sedang"),
  photoPath: z.string().regex(/^[a-f0-9-]+\.(jpg|png)$/).nullable().optional(),
  photoConsent: z.boolean().default(false),
});

const VerifyReportSchema = z.object({
  id: z.string().trim().min(3).max(60),
  verificationStatus: z.enum([
    "belum_terverifikasi",
    "terverifikasi",
    "ditolak",
    "butuh_evaluasi_pvmbg",
  ]),
  verificationNote: z.string().max(500).optional(),
  needsAction: z.boolean().optional(),
});

export async function GET() {
  const session = await getOpsSession();
  if (!session) {
    return NextResponse.json({ error: "Autentikasi peran diperlukan untuk melihat laporan lapangan." }, { status: 401 });
  }

  const db = await ensureDatabaseReady();
  const rows = await db.query<Record<string, unknown>>(
    `
    SELECT id, lembar_id, reporter_email, reporter_name, kab_name, kec_code, kec_name,
           lat, lon, hazard_type, condition_summary, needs_list, urgency, photo_path,
           photo_consent, verification_status, verified_by, verified_role, verification_note,
           verified_at, needs_action, is_simulation, created_at
    FROM laporan_lapangan
    ORDER BY created_at DESC
    LIMIT 60
    `
  );

  const reports = rows.map((r) => {
    const kabName = String(r.kab_name);
    const canVerify =
      session.role === "esdm" ||
      session.role === "admin" ||
      (session.role === "pemda" && isWithinKabScope(session, kabName));

    return {
      ...r,
      needs_list: parseJsonField<string[]>(r.needs_list, []),
      is_simulation: Boolean(r.is_simulation),
      can_verify: canVerify,
    };
  });

  const { areas } = getSumbarAreas();

  return NextResponse.json({
    role: session.role,
    scopeKab: session.scopeKab,
    reports,
    areas: areas.map((a) => ({
      kec_code: a.kec_code,
      kec_name: a.kec_name,
      kab_name: a.kab_name,
      lat: a.lat,
      lng: a.lng,
    })),
    disclaimer:
      "Laporan relawan berstatus 'Belum Terverifikasi' bukan informasi resmi hingga diverifikasi Pos PGA/PVMBG atau Pemda.",
  });
}

export async function POST(req: Request) {
  if (!checkSameOrigin(req)) {
    return NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 });
  }
  const session = await getOpsSession();
  if (!session) {
    return NextResponse.json({ error: "Login diperlukan untuk mengirim laporan lapangan." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }

  const parsed = CreateReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data laporan lapangan tidak valid." },
      { status: 400 }
    );
  }

  if (parsed.data.photoPath && !parsed.data.photoConsent) {
    return NextResponse.json(
      { error: "Persetujuan pelapor wajib dicentang saat melampirkan foto lapangan." },
      { status: 400 }
    );
  }

  const { areas } = getSumbarAreas();
  const area = areas.find((a) => a.kec_code === parsed.data.kecCode);
  if (!area) {
    return NextResponse.json({ error: "Kode kecamatan tidak ditemukan." }, { status: 404 });
  }

  const db = await ensureDatabaseReady();
  const id = `lpr-${crypto.randomBytes(4).toString("hex")}`;
  const now = new Date().toISOString();

  await db.execute(
    `
    INSERT INTO laporan_lapangan (
      id, lembar_id, reporter_email, reporter_name, kab_name, kec_code, kec_name,
      lat, lon, geom, hazard_type, condition_summary, needs_list, urgency,
      photo_path, photo_consent, verification_status, needs_action, is_simulation, created_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7,
      $8, $9, ST_SetSRID(ST_MakePoint($9::double precision, $8::double precision), 4326),
      $10, $11, $12::jsonb, $13,
      $14, $15, 'belum_terverifikasi', TRUE, TRUE, $16
    )
    `,
    [
      id,
      parsed.data.lembarId ?? null,
      session.email,
      session.name,
      area.kab_name,
      area.kec_code,
      area.kec_name,
      area.lat,
      area.lng,
      parsed.data.hazardType,
      sanitizeTextInput(parsed.data.conditionSummary, 800),
      JSON.stringify(parsed.data.needsList),
      parsed.data.urgency,
      parsed.data.photoPath ?? null,
      parsed.data.photoConsent,
      now,
    ]
  );

  await db.execute(
    `
    INSERT INTO audit_logs (actor_email, actor_role, action, entity_type, entity_id, after_json, created_at)
    VALUES ($1, $2, 'SUBMIT_FIELD_REPORT', 'laporan_lapangan', $3, $4::jsonb, $5)
    `,
    [
      session.email,
      session.role,
      id,
      JSON.stringify({ kec_code: area.kec_code, urgency: parsed.data.urgency }),
      now,
    ]
  );

  emitPipelineEvent("laporan_updated", {
    action: "created",
    id,
    kabName: area.kab_name,
    kecName: area.kec_name,
  });

  return NextResponse.json({
    ok: true,
    id,
    verification_status: "belum_terverifikasi",
    message:
      "Laporan lapangan tercatat dengan status 'Belum Terverifikasi' dan masuk antrean verifikasi ESDM/Pemda.",
  });
}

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
      { error: "Verifikasi laporan lapangan hanya diizinkan untuk Pos PGA/ESDM atau Pemda." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }

  const parsed = VerifyReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parameter verifikasi tidak valid." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const existing = await db.queryOne<Record<string, unknown>>(
    "SELECT id, kab_name, kec_name, verification_status, verification_note, needs_action FROM laporan_lapangan WHERE id = $1",
    [parsed.data.id]
  );

  if (!existing) {
    return NextResponse.json({ error: "Laporan lapangan tidak ditemukan." }, { status: 404 });
  }

  if (session.role === "pemda" && !isWithinKabScope(session, String(existing.kab_name))) {
    return NextResponse.json(
      { error: `Wilayah ${existing.kab_name} berada di luar cakupan tugas Pemda Anda.` },
      { status: 403 }
    );
  }

  const now = new Date().toISOString();
  const cleanNote = sanitizeTextInput(parsed.data.verificationNote || "", 500);
  const nextNeedsAction = parsed.data.needsAction ?? parsed.data.verificationStatus !== "ditolak";

  await db.execute(
    `
    UPDATE laporan_lapangan
    SET verification_status = $1,
        verified_by = $2,
        verified_role = $3,
        verification_note = $4,
        verified_at = $5,
        needs_action = $6
    WHERE id = $7
    `,
    [
      parsed.data.verificationStatus,
      session.email,
      session.role,
      cleanNote || null,
      now,
      nextNeedsAction,
      parsed.data.id,
    ]
  );

  const afterRow = await db.queryOne(
    "SELECT id, kab_name, kec_name, verification_status, verified_by, verified_role, verification_note, verified_at, needs_action FROM laporan_lapangan WHERE id = $1",
    [parsed.data.id]
  );

  await db.execute(
    `
    INSERT INTO audit_logs (actor_email, actor_role, action, entity_type, entity_id, before_json, after_json, created_at)
    VALUES ($1, $2, 'VERIFY_FIELD_REPORT', 'laporan_lapangan', $3, $4::jsonb, $5::jsonb, $6)
    `,
    [
      session.email,
      session.role,
      parsed.data.id,
      JSON.stringify(existing),
      JSON.stringify(afterRow ?? null),
      now,
    ]
  );

  emitPipelineEvent("laporan_updated", {
    action: "verified",
    id: parsed.data.id,
    verificationStatus: parsed.data.verificationStatus,
  });

  return NextResponse.json({ ok: true, updated: afterRow });
}
