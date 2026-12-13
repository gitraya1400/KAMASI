/**
 * Menjalankan inisialisasi skema PostGIS + seed data nasional KOMPAK ke database target
 * (lokal Docker maupun remote Supabase) dan memverifikasi jumlah baris tabel utama.
 *
 * Jalankan dari folder kamasi (DATABASE_URL via environment):
 *   node --import ./tests/register.mjs scripts/seed-remote.ts
 */
import { ensureDatabaseReady } from "@/lib/db";

const t0 = Date.now();
const db = await ensureDatabaseReady();

const postgis = await db.queryOne<{ ver: string }>("SELECT PostGIS_Version() AS ver");
const tables = [
  "volcanoes",
  "var_reports",
  "vens",
  "vonas",
  "admin_areas",
  "wilayah_paparan",
  "zone_samples",
  "ops_users",
  "lembar_rekomendasi",
  "tugas_relawan",
  "laporan_lapangan",
  "uji_mundur_dampak",
  "laporan_foto",
] as const;

const counts: Record<string, number> = {};
for (const tbl of tables) {
  const row = await db.queryOne<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM ${tbl}`);
  counts[tbl] = row?.cnt ?? 0;
}

const elapsedSec = ((Date.now() - t0) / 1000).toFixed(2);
console.log(
  JSON.stringify(
    {
      ok: true,
      elapsedSec: Number(elapsedSec),
      postgis: postgis?.ver ?? "unknown",
      counts,
    },
    null,
    2
  )
);
process.exit(0);
