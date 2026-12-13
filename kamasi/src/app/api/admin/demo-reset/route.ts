import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { requireApi } from "@/lib/auth";
import { resetDemoScenario } from "@/lib/db/seed";
import { writeAudit } from "@/lib/ops/audit";
import { UPLOAD_DIR } from "@/lib/ops/penugasan";
import { emitPipelineEvent } from "@/lib/pipeline/bus";

export const dynamic = "force-dynamic";

/** Menghapus foto laporan yang tidak lagi dirujuk (laporan simulasi yang ikut terhapus saat reset). */
async function removeOrphanPhotos(db: Awaited<ReturnType<typeof ensureDatabaseReady>>): Promise<number> {
  let removed = 0;
  try {
    removed += await db.execute(
      `DELETE FROM laporan_foto
       WHERE photo_path NOT IN (
         SELECT photo_path FROM laporan_lapangan WHERE photo_path IS NOT NULL
       )`
    );
  } catch {
    // Abaikan jika tabel belum tersedia pada lingkungan tertentu
  }

  let files: string[];
  try {
    files = await fs.readdir(UPLOAD_DIR);
  } catch {
    return removed;
  }
  const used = new Set(
    (await db.query<{ photo_path: string }>("SELECT photo_path FROM laporan_lapangan WHERE photo_path IS NOT NULL")).map((r) => r.photo_path)
  );
  for (const f of files) {
    // Hanya berkas yang dibuat rute laporan (nama UUID), bukan berkas lain di folder ini
    if (!/^[a-f0-9-]{36}\.(jpg|png)$/.test(f) || used.has(f)) continue;
    await fs.rm(path.join(UPLOAD_DIR, f), { force: true });
    removed += 1;
  }
  return removed;
}

/** Mengulang skenario demo SIMULASI dengan waktu baru. Data MAGMA dan audit log tetap. */
export async function POST(req: Request) {
  const g = await requireApi(req, ["admin", "esdm"]);
  if (g.response) return g.response;
  const db = await ensureDatabaseReady();
  await resetDemoScenario(db);
  const fotoDihapus = await removeOrphanPhotos(db);
  await writeAudit(db, g.session, "RESET_SKENARIO_DEMO", "sistem", "demo", null, { simulasi: true, foto_dihapus: fotoDihapus });
  emitPipelineEvent("lembar_created", { reset: true });
  return NextResponse.json({ ok: true, fotoDihapus });
}
