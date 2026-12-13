import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady } from "@/lib/db";
import { canActKab, isProvinsiSession, requireApi } from "@/lib/auth";
import { writeAudit } from "@/lib/ops/audit";
import { emitPipelineEvent } from "@/lib/pipeline/bus";

export const dynamic = "force-dynamic";

const Schema = z.discriminatedUnion("aksi", [
  /** Pemda meminta relawan tertentu (asal dipilih_pemda); relawan masih bisa menerima atau menolak. */
  z.object({ aksi: z.literal("pilih"), relawanId: z.string().min(1).max(64) }),
  z.object({ aksi: z.literal("status"), status: z.enum(["dibuka", "selesai", "ditutup"]) }),
  z.object({ aksi: z.literal("kuota"), kebutuhan: z.number().int().min(1).max(200) }),
]);

/** Transisi status tugas yang sah. Tugas selesai tidak dibuka lagi; buat tugas baru bila perlu. */
const NEXT: Record<string, string[]> = {
  dibuka: ["ditutup"],
  berjalan: ["selesai", "ditutup"],
  ditutup: ["dibuka"],
  selesai: [],
};

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, ["pemda"]);
  if (g.response) return g.response;
  if (isProvinsiSession(g.session)) {
    return NextResponse.json({ error: "Pemda Provinsi hanya memantau; pengelolaan tugas dilakukan oleh Pemda Kab/Kota." }, { status: 403 });
  }
  const { id } = await params;
  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Aksi tidak valid." }, { status: 400 });
  const body = parsed.data;

  const db = await ensureDatabaseReady();
  const tugas = await db.queryOne<{ id: string; kab_code: string; judul: string; status: string; kebutuhan_relawan: number }>(
    "SELECT id, kab_code, judul, status, kebutuhan_relawan FROM tugas_relawan WHERE id = $1",
    [id]
  );
  if (!tugas) return NextResponse.json({ error: "Tugas tidak ditemukan." }, { status: 404 });
  if (!canActKab(g.session, tugas.kab_code)) {
    return NextResponse.json({ error: "Tugas ini di luar wilayah kerja Anda." }, { status: 403 });
  }

  if (body.aksi === "status") {
    if (!NEXT[tugas.status]?.includes(body.status)) {
      return NextResponse.json({ error: "Status tugas tidak bisa diubah ke sana." }, { status: 409 });
    }
    // Dibuka lagi padahal sudah ada relawan siap/bertugas → langsung berjalan
    let target: string = body.status;
    if (target === "dibuka") {
      const active = await db.queryOne<{ n: number }>(
        "SELECT COUNT(*)::int AS n FROM penugasan WHERE tugas_id = $1 AND status IN ('diterima', 'berjalan')",
        [id]
      );
      if (Number(active?.n ?? 0) > 0) target = "berjalan";
    }
    const n = await db.execute("UPDATE tugas_relawan SET status = $2, updated_at = NOW() WHERE id = $1 AND status = $3", [
      id,
      target,
      tugas.status,
    ]);
    if (n === 0) return NextResponse.json({ error: "Status sudah berubah. Muat ulang." }, { status: 409 });
    await writeAudit(db, g.session, "TUGAS_STATUS", "tugas_relawan", id, { status: tugas.status }, { status: target });
    emitPipelineEvent("tugas_updated", { id, aksi: "status", status: target });
    return NextResponse.json({ ok: true, status: target });
  }

  if (body.aksi === "kuota") {
    if (tugas.status !== "dibuka" && tugas.status !== "berjalan") {
      return NextResponse.json({ error: "Kuota tugas yang sudah selesai/ditutup tidak bisa diubah." }, { status: 409 });
    }
    const filled = await db.queryOne<{ n: number }>(
      "SELECT COUNT(*)::int AS n FROM penugasan WHERE tugas_id = $1 AND status IN ('diterima', 'berjalan', 'selesai')",
      [id]
    );
    const minNeeded = Number(filled?.n ?? 0);
    if (body.kebutuhan < minNeeded) {
      return NextResponse.json({ error: `Kuota tidak boleh kurang dari jumlah petugas aktif (${minNeeded}).` }, { status: 409 });
    }
    await db.execute("UPDATE tugas_relawan SET kebutuhan_relawan = $2, updated_at = NOW() WHERE id = $1", [id, body.kebutuhan]);
    await writeAudit(db, g.session, "TUGAS_KUOTA", "tugas_relawan", id, { kebutuhan: tugas.kebutuhan_relawan }, { kebutuhan: body.kebutuhan });
    emitPipelineEvent("tugas_updated", { id, aksi: "kuota", kebutuhan: body.kebutuhan });
    return NextResponse.json({ ok: true, kebutuhan: body.kebutuhan });
  }

  // aksi = pilih
  if (tugas.status !== "dibuka" && tugas.status !== "berjalan") {
    return NextResponse.json({ error: "Tugas sudah ditutup." }, { status: 409 });
  }
  const relawan = await db.queryOne<{ id: string; name: string }>(
    `SELECT u.id, u.name FROM ops_users u
      WHERE u.id = $1 AND u.role = 'relawan' AND u.is_active = TRUE
        AND EXISTS (SELECT 1 FROM wilayah_kerja w WHERE w.user_id = u.id AND w.kab_code = $2)`,
    [body.relawanId, tugas.kab_code]
  );
  if (!relawan) return NextResponse.json({ error: "Relawan tidak terdaftar di wilayah tugas ini." }, { status: 400 });

  const existing = await db.queryOne<{ id: string; status: string }>(
    "SELECT id, status FROM penugasan WHERE tugas_id = $1 AND relawan_id = $2",
    [id, relawan.id]
  );
  let penugasanId: string;
  if (existing) {
    // Permintaan ulang hanya untuk yang pernah ditolak; selain itu relawan sudah ada di tugas ini
    if (existing.status !== "ditolak_pemda" && existing.status !== "ditolak_relawan") {
      return NextResponse.json({ error: `${relawan.name} sudah ada di tugas ini.` }, { status: 409 });
    }
    penugasanId = existing.id;
    await db.execute(
      `UPDATE penugasan SET asal = 'dipilih_pemda', status = 'diminta', diputuskan_oleh = $2, diputuskan_at = NOW(),
              catatan_relawan = NULL
        WHERE id = $1`,
      [penugasanId, g.session.email]
    );
  } else {
    penugasanId = `pgs-${crypto.randomBytes(5).toString("hex")}`;
    await db.execute(
      `INSERT INTO penugasan (id, tugas_id, relawan_id, asal, status, diputuskan_oleh, diputuskan_at, created_at)
       VALUES ($1, $2, $3, 'dipilih_pemda', 'diminta', $4, NOW(), NOW())`,
      [penugasanId, id, relawan.id, g.session.email]
    );
  }
  await writeAudit(db, g.session, "PENUGASAN_DIMINTA", "penugasan", penugasanId, existing ? { status: existing.status } : null, {
    tugas: id,
    relawan: relawan.id,
    status: "diminta",
  });
  emitPipelineEvent("tugas_updated", { id, aksi: "pilih", penugasan: penugasanId });
  return NextResponse.json({ ok: true, penugasanId });
}
