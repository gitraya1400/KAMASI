/**
 * Memuat ulang gazetir nasional dan paparan penduduk (data/gazetteer/*.csv, zona_sampel_magma.jsonl)
 * ke database yang sudah berjalan, tanpa mereset data lain. Dipakai setelah berkas gazetir diperbarui,
 * mis. sesudah `python scripts/sampel_zona_krb.py rangkum`. Baris di-upsert menurut kode BPS.
 *
 * Jalankan dari folder kamasi:
 *   node --env-file=.env.local --import ./tests/register.mjs scripts/muat-gazetir.ts
 */
import { ensureDatabaseReady } from "@/lib/db";
import { muatGazetirNasional } from "@/lib/db/gazetir";

const db = await ensureDatabaseReady();
const hasil = await db.withTransaction((tx) => muatGazetirNasional(tx, new Date().toISOString()));
console.log(`kecamatan: ${hasil.kecamatan}, punya penduduk di KRB: ${hasil.krb}, titik sampel MAGMA: ${hasil.sampel}`);
process.exit(0);
