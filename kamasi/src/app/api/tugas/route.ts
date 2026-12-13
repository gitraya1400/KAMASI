import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady } from "@/lib/db";
import { canActKab, isProvinsiSession, requireApi } from "@/lib/auth";
import { writeAudit } from "@/lib/ops/audit";
import { KATEGORI_TUGAS, loadLembarById, loadPenugasanBoard } from "@/lib/ops/penugasan";
import { checkTaskZone } from "@/lib/ops/zona";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import { haversineKm, sanitizeTextInput } from "@/lib/security";

export const dynamic = "force-dynamic";

/** Papan penugasan Pemda: kebutuhan terverifikasi, tugas, relawan, dan lembar aktif di wilayahnya. */
export async function GET(req: Request) {
  const g = await requireApi(req, ["pemda"]);
  if (g.response) return g.response;
  const db = await ensureDatabaseReady();
  const board = await loadPenugasanBoard(db, g.session.kabScope);
  const readOnly = isProvinsiSession(g.session);
  return NextResponse.json({
    ...board,
    kategori: KATEGORI_TUGAS,
    readOnly,
    scopeLevel: readOnly ? "provinsi" : "kabupaten",
    userName: g.session.name,
  });
}

const CreateSchema = z.object({
  lembarId: z.string().min(1).max(64),
  laporanId: z.string().max(64).nullable().optional(),
  kecCode: z.string().regex(/^\d{7}$/),
  lat: z.number().min(-11.5).max(6.5),
  lon: z.number().min(94.5).max(141.5),
  judul: z.string().trim().min(4).max(120),
  kategori: z.enum(KATEGORI_TUGAS),
  deskripsi: z.string().trim().min(10).max(800),
  kebutuhan: z.number().int().min(1).max(200),
  /** Pemda menyatakan sudah membaca peringatan zona (tidak berlaku untuk blokir) */
  akuiPeringatan: z.boolean().optional().default(false),
});

/** Membuat tugas relawan. Guardrail: titik di zona larangan A ditolak, peringatan wajib diakui. */
export async function POST(req: Request) {
  const g = await requireApi(req, ["pemda"]);
  if (g.response) return g.response;
  if (isProvinsiSession(g.session)) {
    return NextResponse.json({ error: "Pemda Provinsi hanya memantau; pembuatan tugas dilakukan oleh Pemda Kab/Kota." }, { status: 403 });
  }
  const parsed = CreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Isian tugas belum lengkap." }, { status: 400 });
  const b = parsed.data;

  const db = await ensureDatabaseReady();
  const kec = await db.queryOne<{ kec_code: string; kec_name: string; kab_code: string; kab_name: string; lat: number; lon: number }>(
    "SELECT kec_code, kec_name, kab_code, kab_name, lat, lon FROM wilayah_paparan WHERE kec_code = $1",
    [b.kecCode]
  );
  if (!kec || !canActKab(g.session, kec.kab_code)) {
    return NextResponse.json({ error: "Kecamatan di luar wilayah kerja Anda." }, { status: 403 });
  }
  if (haversineKm(b.lat, b.lon, kec.lat, kec.lon) > 30) {
    return NextResponse.json({ error: "Titik tugas terlalu jauh dari kecamatan yang dipilih." }, { status: 400 });
  }

  const lembar = await loadLembarById(db, b.lembarId);
  if (!lembar || !lembar.kabCodes.includes(kec.kab_code)) {
    return NextResponse.json({ error: "Rekomendasi tidak berlaku untuk wilayah ini." }, { status: 400 });
  }
  if (b.laporanId) {
    const lap = await db.queryOne<{ kab_code: string }>("SELECT kab_code FROM laporan_lapangan WHERE id = $1", [b.laporanId]);
    if (!lap || !canActKab(g.session, lap.kab_code)) return NextResponse.json({ error: "Laporan tidak ditemukan." }, { status: 400 });
  }

  const zona = await checkTaskZone(
    db,
    { hazard_type: lembar.hazard, volcano_code: lembar.volcanoCode, status_level: lembar.statusLevel, official_text: lembar.officialText },
    b.lat,
    b.lon
  );
  if (zona.level === "blokir") {
    await writeAudit(db, g.session, "TUGAS_DIBLOKIR_ZONA", "tugas_relawan", "-", null, {
      kecamatan: kec.kec_name,
      lat: b.lat,
      lon: b.lon,
      alasan: zona.alasan,
    });
    return NextResponse.json({ error: "Titik tugas berada di zona larangan.", zona }, { status: 422 });
  }
  if (zona.level === "peringatan" && !b.akuiPeringatan) {
    return NextResponse.json({ error: "Periksa peringatan zona dulu.", zona, perluAkui: true }, { status: 409 });
  }

  const id = `tgs-${crypto.randomBytes(5).toString("hex")}`;
  await db.execute(
    `INSERT INTO tugas_relawan (
       id, lembar_id, laporan_id, kab_code, kab_name, kec_code, kec_name, lat, lon,
       judul, kategori, deskripsi_tugas, kebutuhan_relawan, zona_krb, zona_sumber, di_zona_larangan, alasan_larangan,
       dibuat_oleh, status, is_simulation, created_at, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, FALSE, $16, $17, 'dibuka', $18, NOW(), NOW())`,
    [
      id,
      lembar.id,
      b.laporanId ?? null,
      kec.kab_code,
      kec.kab_name,
      kec.kec_code,
      kec.kec_name,
      b.lat,
      b.lon,
      sanitizeTextInput(b.judul, 120),
      b.kategori,
      sanitizeTextInput(b.deskripsi, 800),
      b.kebutuhan,
      zona.zonaKrb,
      zona.zonaKrb ? zona.zonaSumber : null,
      zona.level === "peringatan" ? zona.alasan.join("; ") : null,
      g.session.email,
      lembar.isSimulation,
    ]
  );
  await writeAudit(db, g.session, "TUGAS_DIBUAT", "tugas_relawan", id, null, {
    judul: b.judul,
    kecamatan: kec.kec_name,
    zona: zona.zonaKrb,
    tingkat_zona: zona.level,
  });
  emitPipelineEvent("tugas_updated", { id, aksi: "dibuat", kecamatan: kec.kec_name });
  return NextResponse.json({ ok: true, id, zona });
}
