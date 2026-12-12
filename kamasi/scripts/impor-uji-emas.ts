/**
 * Mengimpor label set uji emas buatan tim ke tabel uji_emas_klausa.
 * Jalankan dari folder kamasi:
 *   node --env-file=.env.local --import ./tests/register.mjs scripts/impor-uji-emas.ts data/ujiemas/label_final.csv
 * Baris tanpa label_kategori atau dilabeli_oleh dilewati. Impor mengganti isi tabel (set uji emas satu versi).
 */
import fs from "node:fs";
import { Pool } from "pg";

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("Berikan path CSV berlabel.");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL belum diatur (pakai --env-file=.env.local).");
  const [header, ...rows] = parseCsv(fs.readFileSync(file, "utf8"));
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`Kolom ${name} tidak ada.`);
    return i;
  };
  const iV = col("volcano_code"), iN = col("noticenumber"), iK = col("klausa"), iL = col("label_kategori"), iR = col("label_radius_km"), iO = col("dilabeli_oleh");
  const valid = rows.filter((r) => /^[1-7]$/.test((r[iL] ?? "").trim()) && (r[iO] ?? "").trim());
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM uji_emas_klausa");
    for (const r of valid) {
      const rad = (r[iR] ?? "").trim().replace(",", ".");
      await client.query(
        "INSERT INTO uji_emas_klausa (volcano_code, noticenumber, klausa, label_kategori, label_radius_km, dilabeli_oleh) VALUES ($1,$2,$3,$4,$5,$6)",
        [r[iV], r[iN] || null, r[iK], Number(r[iL]), rad ? Number(rad) : null, r[iO].trim()]
      );
    }
    await client.query("COMMIT");
    console.log(`${valid.length} klausa berlabel diimpor (${rows.length - valid.length} baris dilewati karena belum berlabel).`);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
