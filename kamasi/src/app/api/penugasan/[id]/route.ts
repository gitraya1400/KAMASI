import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady } from "@/lib/db";
import { canActKab, isProvinsiSession, requireApi } from "@/lib/auth";
import { writeAudit } from "@/lib/ops/audit";
import type { PenugasanStatus } from "@/lib/ops/penugasan";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import { sanitizeTextInput } from "@/lib/security";

export const dynamic = "force-dynamic";

const Schema = z.object({
  aksi: z.enum(["terima", "tolak", "mulai", "progres", "selesai"]),
  catatan: z.string().trim().max(600).optional().default(""),
});
type Aksi = z.infer<typeof Schema>["aksi"];

/**
 * Transisi per peran (guide F5). Pemda memutuskan tawaran relawan; relawan memutuskan permintaan Pemda
 * lalu melaporkan kemajuan. Nilai: status asal yang sah → status tujuan.
 */
const PEMDA: Partial<Record<Aksi, { from: PenugasanStatus[]; to: PenugasanStatus }>> = {
  terima: { from: ["ditawarkan"], to: "diterima" },
  tolak: { from: ["ditawarkan", "diminta", "diterima"], to: "ditolak_pemda" },
};
const RELAWAN: Record<Aksi, { from: PenugasanStatus[]; to: PenugasanStatus }> = {
  terima: { from: ["diminta"], to: "diterima" },
  tolak: { from: ["diminta", "ditawarkan"], to: "ditolak_relawan" },
  mulai: { from: ["diterima"], to: "berjalan" },
  progres: { from: ["diterima", "berjalan"], to: "berjalan" },
  selesai: { from: ["berjalan"], to: "selesai" },
};

const AUDIT: Record<Aksi, string> = {
  terima: "PENUGASAN_DITERIMA",
  tolak: "PENUGASAN_DITOLAK",
  mulai: "PENUGASAN_MULAI",
  progres: "PENUGASAN_PROGRES",
  selesai: "PENUGASAN_SELESAI",
};

class Conflict extends Error {}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, ["pemda", "relawan"]);
  if (g.response) return g.response;
  if (isProvinsiSession(g.session)) {
    return NextResponse.json({ error: "Pemda Provinsi hanya memantau; pengelolaan petugas dilakukan oleh Pemda Kab/Kota." }, { status: 403 });
  }
  const { id } = await params;
  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Aksi tidak valid." }, { status: 400 });
  const { aksi } = parsed.data;
  const catatan = sanitizeTextInput(parsed.data.catatan, 600);
  if (aksi === "progres" && catatan.length < 3) return NextResponse.json({ error: "Tulis kemajuannya singkat." }, { status: 400 });

  const db = await ensureDatabaseReady();
  const p = await db.queryOne<{ id: string; tugas_id: string; relawan_id: string; status: PenugasanStatus; kab_code: string }>(
    `SELECT p.id, p.tugas_id, p.relawan_id, p.status, t.kab_code
       FROM penugasan p JOIN tugas_relawan t ON t.id = p.tugas_id WHERE p.id = $1`,
    [id]
  );
  if (!p) return NextResponse.json({ error: "Penugasan tidak ditemukan." }, { status: 404 });

  const isPemda = g.session.role === "pemda";
  if (isPemda ? !canActKab(g.session, p.kab_code) : p.relawan_id !== g.session.id) {
    return NextResponse.json({ error: "Penugasan ini bukan milik Anda." }, { status: 403 });
  }
  const rule = (isPemda ? PEMDA : RELAWAN)[aksi];
  if (!rule) return NextResponse.json({ error: "Aksi ini bukan untuk peran Anda." }, { status: 403 });
  if (!rule.from.includes(p.status)) {
    return NextResponse.json({ error: "Langkah ini belum bisa dilakukan pada status penugasan sekarang." }, { status: 409 });
  }

  try {
    await db.withTransaction(async (tx) => {
      // Kunci baris tugas agar dua penerimaan bersamaan tidak melampaui kuota
      const t = await tx.queryOne<{ status: string; kebutuhan_relawan: number }>(
        "SELECT status, kebutuhan_relawan FROM tugas_relawan WHERE id = $1 FOR UPDATE",
        [p.tugas_id]
      );
      if (!t) throw new Conflict("Tugas tidak ditemukan.");
      if ((rule.to === "diterima" || aksi === "mulai") && t.status !== "dibuka" && t.status !== "berjalan") {
        throw new Conflict("Tugas sudah ditutup.");
      }
      if (rule.to === "diterima") {
        const filled = await tx.queryOne<{ n: number }>(
          "SELECT COUNT(*)::int AS n FROM penugasan WHERE tugas_id = $1 AND status IN ('diterima', 'berjalan', 'selesai')",
          [p.tugas_id]
        );
        if (Number(filled?.n ?? 0) >= t.kebutuhan_relawan) throw new Conflict("Kuota relawan tugas ini sudah penuh.");
      }

      const sets: string[] = ["status = $2"];
      const vals: unknown[] = [id, rule.to, p.status];
      if (isPemda || aksi === "terima" || aksi === "tolak") {
        vals.push(g.session.email);
        sets.push(`diputuskan_oleh = $${vals.length}`, "diputuskan_at = NOW()");
      }
      if (catatan && (aksi === "progres" || aksi === "selesai" || aksi === "mulai")) {
        vals.push(catatan);
        sets.push(`progres_catatan = $${vals.length}`, "progres_at = NOW()");
      } else if (aksi === "mulai" || aksi === "selesai") {
        sets.push("progres_at = NOW()");
      }
      if (catatan && !isPemda && aksi === "tolak") {
        vals.push(catatan);
        sets.push(`catatan_relawan = $${vals.length}`);
      }
      const n = await tx.execute(`UPDATE penugasan SET ${sets.join(", ")} WHERE id = $1 AND status = $3`, vals);
      if (n === 0) throw new Conflict("Status penugasan sudah berubah. Muat ulang.");

      // Penerimaan pertama menjalankan tugas
      if (rule.to === "diterima" && t.status === "dibuka") {
        await tx.execute("UPDATE tugas_relawan SET status = 'berjalan', updated_at = NOW() WHERE id = $1", [p.tugas_id]);
      }
      await writeAudit(tx, g.session, AUDIT[aksi], "penugasan", id, { status: p.status }, {
        status: rule.to,
        ...(catatan ? { catatan } : {}),
      });
    });
  } catch (e) {
    if (e instanceof Conflict) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }

  emitPipelineEvent("tugas_updated", { id: p.tugas_id, aksi, penugasan: id, status: rule.to });
  return NextResponse.json({ ok: true, status: rule.to });
}
