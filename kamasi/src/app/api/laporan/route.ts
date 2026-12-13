import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady } from "@/lib/db";
import { requireApi } from "@/lib/auth";
import { writeAudit } from "@/lib/ops/audit";
import { loadLembarById, UPLOAD_DIR } from "@/lib/ops/penugasan";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import { haversineKm, sanitizeTextInput, stripImageExifMetadata, validateImageMagicBytes } from "@/lib/security";

export const dynamic = "force-dynamic";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const Schema = z.object({
  kecCode: z.string().regex(/^\d{7}$/),
  lat: z.coerce.number().min(-11.5).max(6.5),
  lon: z.coerce.number().min(94.5).max(141.5),
  hazard: z.enum(["VOLCANO", "GROUNDMOVE", "QUAKE"]),
  summary: z.string().trim().min(10).max(600),
  needs: z.array(z.string().trim().min(2).max(60)).max(8),
  urgency: z.enum(["rendah", "sedang", "tinggi"]),
  lembarId: z.string().max(64).optional(),
  tugasId: z.string().max(64).optional(),
  consent: z.literal("true").optional(),
});

/**
 * Laporan lapangan relawan (guide F3). Foto opsional; bila ada, wajib persetujuan, divalidasi lewat magic bytes,
 * dan metadata EXIF (termasuk GPS dan merek ponsel) dibuang sebelum disimpan.
 */
export async function POST(req: Request) {
  const g = await requireApi(req, ["relawan"]);
  if (g.response) return g.response;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Format formulir tidak valid." }, { status: 400 });
  }
  const str = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" && v !== "" ? v : undefined;
  };
  let needs: unknown = [];
  try {
    needs = JSON.parse(str("needs") ?? "[]");
  } catch {
    needs = null;
  }
  const parsed = Schema.safeParse({
    kecCode: str("kecCode"),
    lat: str("lat"),
    lon: str("lon"),
    hazard: str("hazard"),
    summary: str("summary"),
    needs,
    urgency: str("urgency"),
    lembarId: str("lembarId"),
    tugasId: str("tugasId"),
    consent: str("consent"),
  });
  if (!parsed.success) return NextResponse.json({ error: "Isian laporan belum lengkap." }, { status: 400 });
  const b = parsed.data;

  const photo = form.get("photo");
  const hasPhoto = photo instanceof File && photo.size > 0;
  if (hasPhoto && b.consent !== "true") {
    return NextResponse.json({ error: "Centang persetujuan sebelum mengirim foto." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const kec = await db.queryOne<{ kec_code: string; kec_name: string; kab_code: string; kab_name: string; lat: number; lon: number }>(
    "SELECT kec_code, kec_name, kab_code, kab_name, lat, lon FROM wilayah_paparan WHERE kec_code = $1",
    [b.kecCode]
  );
  if (!kec || !g.session.kabScope.includes(kec.kab_code)) {
    return NextResponse.json({ error: "Kecamatan di luar wilayah kerja Anda." }, { status: 403 });
  }
  if (haversineKm(b.lat, b.lon, kec.lat, kec.lon) > 30) {
    return NextResponse.json({ error: "Titik laporan terlalu jauh dari kecamatan yang dipilih." }, { status: 400 });
  }

  // Laporan dari tugas: penugasan harus milik pelapor dan masih aktif; lembar ikut dari tugas
  let penugasanId: string | null = null;
  let lembarId = b.lembarId ?? null;
  if (b.tugasId) {
    const p = await db.queryOne<{ id: string; lembar_id: string | null }>(
      `SELECT p.id, t.lembar_id FROM penugasan p JOIN tugas_relawan t ON t.id = p.tugas_id
        WHERE p.tugas_id = $1 AND p.relawan_id = $2 AND p.status IN ('diterima', 'berjalan', 'selesai')`,
      [b.tugasId, g.session.id]
    );
    if (!p) return NextResponse.json({ error: "Tugas ini bukan milik Anda." }, { status: 403 });
    penugasanId = p.id;
    lembarId = p.lembar_id ?? lembarId;
  }
  // Laporan umum: tautkan ke rekomendasi aktif terbaru untuk bahaya & kabupaten yang sama (dasar penanda V)
  if (!lembarId) {
    const auto = await db.queryOne<{ id: string }>(
      `SELECT l.id FROM lembar_rekomendasi l
        WHERE l.is_active = TRUE AND l.hazard_type = $1
          AND EXISTS (SELECT 1 FROM jsonb_array_elements(l.affected_areas) a WHERE a->>'kab_code' = $2)
        ORDER BY l.t0_issued_at DESC LIMIT 1`,
      [b.hazard, kec.kab_code]
    );
    lembarId = auto?.id ?? null;
  }
  let isSimulation = false;
  if (lembarId) {
    const l = await loadLembarById(db, lembarId);
    if (!l || !l.kabCodes.includes(kec.kab_code)) lembarId = null;
    else isSimulation = l.isSimulation;
  }

  let photoPath: string | null = null;
  if (hasPhoto) {
    if (photo.size > MAX_PHOTO_BYTES) return NextResponse.json({ error: "Foto maksimal 5 MB." }, { status: 400 });
    const raw = Buffer.from(await photo.arrayBuffer());
    const mime = validateImageMagicBytes(raw);
    if (!mime) return NextResponse.json({ error: "Foto harus JPEG atau PNG." }, { status: 400 });
    const clean = stripImageExifMetadata(raw, mime);
    photoPath = `${crypto.randomUUID()}.${mime === "image/png" ? "png" : "jpg"}`;
    const saveToDb = async () => {
      await db.execute(
        `INSERT INTO laporan_foto (photo_path, mime_type, bytes)
         VALUES ($1, $2, $3)
         ON CONFLICT (photo_path) DO NOTHING`,
        [photoPath, mime, clean]
      );
    };
    if (process.env.VERCEL) {
      await saveToDb();
    } else {
      try {
        await fs.mkdir(UPLOAD_DIR, { recursive: true });
        await fs.writeFile(path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, photoPath), clean);
      } catch {
        await saveToDb();
      }
    }
  }

  const id = `lpr-${crypto.randomBytes(5).toString("hex")}`;
  const needsClean = [...new Set(b.needs.map((n) => sanitizeTextInput(n, 60)).filter(Boolean))];
  await db.execute(
    `INSERT INTO laporan_lapangan (
       id, reporter_id, reporter_name, lembar_id, penugasan_id, kab_code, kab_name, kec_code, kec_name,
       lat, lon, geom, hazard_type, condition_summary, needs_list, urgency, photo_path, photo_consent, is_simulation, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
       ST_SetSRID(ST_MakePoint($11::double precision, $10::double precision), 4326),
       $12, $13, $14::jsonb, $15, $16, $17, $18, NOW())`,
    [
      id,
      g.session.id,
      g.session.name,
      lembarId,
      penugasanId,
      kec.kab_code,
      kec.kab_name,
      kec.kec_code,
      kec.kec_name,
      b.lat,
      b.lon,
      b.hazard,
      sanitizeTextInput(b.summary, 600),
      JSON.stringify(needsClean),
      b.urgency,
      photoPath,
      hasPhoto,
      isSimulation,
    ]
  );
  await writeAudit(db, g.session, "LAPORAN_DIKIRIM", "laporan_lapangan", id, null, {
    kecamatan: kec.kec_name,
    urgensi: b.urgency,
    foto: Boolean(photoPath),
    dari_tugas: b.tugasId ?? null,
  });
  emitPipelineEvent("laporan_updated", { id, aksi: "baru", kecamatan: kec.kec_name });
  return NextResponse.json({ ok: true, id });
}
