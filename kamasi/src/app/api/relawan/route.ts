import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady } from "@/lib/db";
import { requireApi } from "@/lib/auth";
import { writeAudit } from "@/lib/ops/audit";
import { KEBUTUHAN_OPSI, loadRelawanPortal } from "@/lib/ops/penugasan";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import { sanitizeTextInput } from "@/lib/security";

export const dynamic = "force-dynamic";

/** Portal Relawan: tugas saya, tugas terbuka di wilayah saya, teks A terkait, dan laporan saya. */
export async function GET(req: Request) {
  const g = await requireApi(req, ["relawan"]);
  if (g.response) return g.response;
  const db = await ensureDatabaseReady();
  const portal = await loadRelawanPortal(db, g.session.id, g.session.kabScope);
  return NextResponse.json({
    ...portal,
    kebutuhanOpsi: KEBUTUHAN_OPSI,
    user: {
      name: g.session.name,
      institution: g.session.institution,
      kabNames: g.session.kabNames,
    },
  });
}

const OfferSchema = z.object({
  tugasId: z.string().min(1).max(64),
  catatan: z.string().trim().max(300).optional().default(""),
});

/** Relawan menawarkan diri untuk tugas terbuka; Pemda yang memutuskan (asal tawaran_relawan). */
export async function POST(req: Request) {
  const g = await requireApi(req, ["relawan"]);
  if (g.response) return g.response;
  const parsed = OfferSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Tugas tidak valid." }, { status: 400 });
  const catatan = sanitizeTextInput(parsed.data.catatan, 300);

  const db = await ensureDatabaseReady();
  const tugas = await db.queryOne<{ id: string; kab_code: string; status: string; judul: string }>(
    "SELECT id, kab_code, status, judul FROM tugas_relawan WHERE id = $1",
    [parsed.data.tugasId]
  );
  if (!tugas || !g.session.kabScope.includes(tugas.kab_code)) {
    return NextResponse.json({ error: "Tugas tidak ditemukan di wilayah Anda." }, { status: 404 });
  }
  if (tugas.status !== "dibuka" && tugas.status !== "berjalan") {
    return NextResponse.json({ error: "Tugas sudah ditutup." }, { status: 409 });
  }

  const id = `pgs-${crypto.randomBytes(5).toString("hex")}`;
  const n = await db.execute(
    `INSERT INTO penugasan (id, tugas_id, relawan_id, asal, status, catatan_relawan, created_at)
     VALUES ($1, $2, $3, 'tawaran_relawan', 'ditawarkan', $4, NOW())
     ON CONFLICT (tugas_id, relawan_id) DO NOTHING`,
    [id, tugas.id, g.session.id, catatan || null]
  );
  if (n === 0) return NextResponse.json({ error: "Anda sudah terdaftar di tugas ini." }, { status: 409 });

  await writeAudit(db, g.session, "PENUGASAN_DITAWARKAN", "penugasan", id, null, { tugas: tugas.id, status: "ditawarkan" });
  emitPipelineEvent("tugas_updated", { id: tugas.id, aksi: "tawaran", penugasan: id });
  return NextResponse.json({ ok: true, id });
}
