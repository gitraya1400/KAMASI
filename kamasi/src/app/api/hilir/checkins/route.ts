import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady } from "@/lib/db";
import { checkSameOrigin, getStaffSession } from "@/lib/auth";
import { getSumbarAreas } from "@/lib/geo/reference";
import { computeKecamatanPriorities } from "@/lib/hilir/analytics";
import { sanitizeTextInput } from "@/lib/security";

export const dynamic = "force-dynamic";

const CreateCheckinSchema = z.object({
  kecCode: z.string().trim().min(4).max(12),
  status: z.enum(["aman", "terdampak"]),
  familyCount: z.number().int().min(1).max(30).default(1),
  vulnerableFlags: z.array(z.enum(["balita", "lansia", "hamil", "disabilitas", "sakit"])).max(5).default([]),
  urgentNeeds: z.array(z.string().trim().min(2).max(40)).max(6).default([]),
  notes: z.string().max(400).optional(),
  isSimulation: z.boolean().default(true),
});

const PatchCheckinSchema = z.object({
  id: z.string().trim().min(3).max(60),
  verificationStatus: z.enum(["pending", "verified", "rejected"]).optional(),
  accessCondition: z.enum(["Lancar", "Terbatas", "Terputus", "Belum Diketahui"]).optional(),
  evidencePhotoPath: z.string().regex(/^[a-f0-9-]+\.(jpg|png)$/).optional(),
  govStatus: z.enum(["Menunggu Verifikasi", "Diterima", "Tim Dikirim", "Ditangani", "Ditolak"]).optional(),
});

export async function GET(req: Request) {
  const session = await getStaffSession();
  if (!session) {
    return NextResponse.json({ error: "Autentikasi staf diperlukan." }, { status: 401 });
  }

  const db = ensureDatabaseReady();
  const { searchParams } = new URL(req.url);

  const weights = {
    exposure: Number.parseFloat(searchParams.get("w_exp") || "") || undefined,
    verifiedImpact: Number.parseFloat(searchParams.get("w_imp") || "") || undefined,
    vulnerable: Number.parseFloat(searchParams.get("w_vuln") || "") || undefined,
    accessDisruption: Number.parseFloat(searchParams.get("w_acc") || "") || undefined,
    coverageGap: Number.parseFloat(searchParams.get("w_gap") || "") || undefined,
  };

  let checkins = db
    .prepare("SELECT * FROM victim_checkins ORDER BY created_at DESC")
    .all() as Array<Record<string, unknown>>;

  if (session.role === "relawan" && !session.scopeKab.includes("ALL")) {
    const allowed = new Set(session.scopeKab);
    checkins = checkins.filter((c) => allowed.has(String(c.kab_name)));
  } else if (session.role === "pemerintah") {
    // Pemerintah fokus pada tiket yang sudah diverifikasi relawan
    checkins = checkins.filter((c) => c.verification_status === "verified");
  }

  const parsedCheckins = checkins.map((c) => ({
    ...c,
    vulnerable_flags: JSON.parse(String(c.vulnerable_flags || "[]")),
    urgent_needs: JSON.parse(String(c.urgent_needs || "[]")),
    is_simulation: Boolean(c.is_simulation),
  }));

  const priorityReport = computeKecamatanPriorities(weights);
  const auditLogs =
    session.role === "pemerintah"
      ? db.prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 30").all()
      : [];

  return NextResponse.json({
    role: session.role,
    scopeKab: session.scopeKab,
    checkins: parsedCheckins,
    priorityReport,
    auditLogs,
    simulationBanner: "DATA DEMO HILIR BERSIFAT SIMULASI (is_simulation=true) — BUKAN DATA KORBAN NYATA",
  });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }

  const parsed = CreateCheckinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data check-in tidak valid." },
      { status: 400 }
    );
  }

  const { areas } = getSumbarAreas();
  const area = areas.find((a) => a.kec_code === parsed.data.kecCode);
  if (!area) {
    return NextResponse.json({ error: "Kode kecamatan Sumatera Barat tidak valid." }, { status: 404 });
  }

  const db = ensureDatabaseReady();
  const id = `chk-${crypto.randomBytes(4).toString("hex")}`;
  const labelCode = crypto.randomBytes(2).toString("hex").toUpperCase();
  const now = new Date().toISOString();
  const isSafe = parsed.data.status === "aman";

  db.prepare(`
    INSERT INTO victim_checkins (
      id, incident_id, user_label, channel, kec_code, kec_name, kab_name,
      status, family_count, vulnerable_flags, urgent_needs, notes,
      verification_status, verified_by, access_condition, gov_status,
      is_simulation, created_at, verified_at
    ) VALUES (?, ?, ?, 'web_sim', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    "sim-inc-marapi-2026",
    `Warga #SIM-${labelCode} (masked)`,
    area.kec_code,
    area.kec_name,
    area.kab_name,
    parsed.data.status,
    parsed.data.familyCount,
    JSON.stringify(parsed.data.vulnerableFlags),
    JSON.stringify(parsed.data.urgentNeeds),
    sanitizeTextInput(parsed.data.notes || "", 400),
    isSafe ? "verified" : "pending",
    isSafe ? "auto-safe" : null,
    isSafe ? "Lancar" : "Belum Diketahui",
    isSafe ? "Selesai" : "Menunggu Verifikasi",
    parsed.data.isSimulation ? 1 : 0,
    now,
    isSafe ? now : null
  );

  return NextResponse.json({
    ok: true,
    id,
    status: parsed.data.status,
    area: `${area.kec_name}, ${area.kab_name}`,
    message: isSafe
      ? `[SIMULASI] Check-in Aman Anda di ${area.kec_name} tercatat.`
      : `[SIMULASI] Check-in Terdampak Anda di ${area.kec_name} telah masuk antrean verifikasi relawan (ID ${id}).`,
  });
}

export async function PATCH(req: Request) {
  if (!checkSameOrigin(req)) {
    return NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 });
  }
  const session = await getStaffSession();
  if (!session) {
    return NextResponse.json({ error: "Autentikasi staf diperlukan." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }

  const parsed = PatchCheckinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parameter pembaruan tidak valid." }, { status: 400 });
  }

  const db = ensureDatabaseReady();
  const existing = db
    .prepare("SELECT * FROM victim_checkins WHERE id = ?")
    .get(parsed.data.id) as Record<string, unknown> | undefined;

  if (!existing) {
    return NextResponse.json({ error: "Tiket check-in tidak ditemukan." }, { status: 404 });
  }

  if (session.role === "relawan" && !session.scopeKab.includes("ALL")) {
    if (!session.scopeKab.includes(String(existing.kab_name))) {
      return NextResponse.json(
        { error: `Wilayah ${existing.kab_name} berada di luar cakupan tugas Anda.` },
        { status: 403 }
      );
    }
  }

  const nextVerif =
    session.role === "relawan" && parsed.data.verificationStatus
      ? parsed.data.verificationStatus
      : String(existing.verification_status);

  if (parsed.data.govStatus && session.role !== "pemerintah") {
    return NextResponse.json(
      { error: "Hanya Admin Pemerintah yang dapat mengubah status tindak lanjut resmi." },
      { status: 403 }
    );
  }
  if (parsed.data.govStatus && nextVerif !== "verified") {
    return NextResponse.json(
      { error: "Tiket harus berstatus Terverifikasi Operasional sebelum ditindaklanjuti pemerintah." },
      { status: 400 }
    );
  }

  const nextAccess = parsed.data.accessCondition ?? String(existing.access_condition);
  const nextPhoto = parsed.data.evidencePhotoPath ?? (existing.evidence_photo_path ? String(existing.evidence_photo_path) : null);
  let nextGovStatus = parsed.data.govStatus ?? String(existing.gov_status);
  if (session.role === "relawan" && parsed.data.verificationStatus === "verified" && existing.gov_status === "Menunggu Verifikasi") {
    nextGovStatus = "Diterima";
  } else if (session.role === "relawan" && parsed.data.verificationStatus === "rejected") {
    nextGovStatus = "Ditolak";
  }

  const verifiedBy =
    parsed.data.verificationStatus && parsed.data.verificationStatus !== "pending"
      ? session.email
      : (existing.verified_by as string | null);
  const verifiedAt =
    parsed.data.verificationStatus && parsed.data.verificationStatus !== "pending"
      ? new Date().toISOString()
      : (existing.verified_at as string | null);

  db.prepare(`
    UPDATE victim_checkins
    SET verification_status = ?, verified_by = ?, access_condition = ?,
        evidence_photo_path = ?, gov_status = ?, verified_at = ?
    WHERE id = ?
  `).run(nextVerif, verifiedBy, nextAccess, nextPhoto, nextGovStatus, verifiedAt, parsed.data.id);

  const afterRow = db.prepare("SELECT * FROM victim_checkins WHERE id = ?").get(parsed.data.id);

  db.prepare(`
    INSERT INTO audit_logs (actor_email, actor_role, action, entity_type, entity_id, before_json, after_json, created_at)
    VALUES (?, ?, ?, 'victim_checkins', ?, ?, ?, ?)
  `).run(
    session.email,
    session.role,
    session.role === "relawan" ? "OPERATIONAL_VERIFY" : "GOV_DISPATCH_UPDATE",
    parsed.data.id,
    JSON.stringify(existing),
    JSON.stringify(afterRow),
    new Date().toISOString()
  );

  return NextResponse.json({ ok: true, updated: afterRow });
}
