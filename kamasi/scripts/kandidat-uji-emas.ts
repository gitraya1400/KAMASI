/**
 * Menyusun kandidat set uji emas M3 (guide 9): 100 klausa dari VAR di snapshot MAGMA,
 * ditulis ke data/ujiemas/kandidat_klausa.csv TANPA prediksi sistem (pelabelan buta oleh tim).
 * Jalankan: node --import ./tests/register.mjs scripts/kandidat-uji-emas.ts
 */
import fs from "node:fs";
import path from "node:path";
import { splitClauses } from "@/lib/siagaops/extractor";
import { stripHtmlToText } from "@/lib/security";

const TARGET = 100;
const snap = JSON.parse(fs.readFileSync(path.resolve("data/snapshot/magma_snapshot.json"), "utf8"));
const fetchedAt: string = snap.snapshot_meta?.fetched_at ?? "";

type Row = { volcano: string; level: number; notice: string; klausa: string };
const perGunung: Row[][] = [];
for (const v of snap.vars ?? []) {
  const text = stripHtmlToText(v.laporan_terakhir?.rekomendasi ?? "");
  if (!text) continue;
  perGunung.push(
    splitClauses(text).map((k) => ({
      volcano: v.gunung_api.code,
      level: Number(v.gunung_api.status ?? 1),
      notice: String(v.laporan_terakhir.noticenumber),
      klausa: k.replace(/\s+/g, " ").trim(),
    }))
  );
}
// Tingkat tinggi dulu, lalu kode gunung (urutan tetap → hasil dapat diulang)
perGunung.sort((a, b) => b[0].level - a[0].level || a[0].volcano.localeCompare(b[0].volcano));

const seen = new Set<string>();
const picked: Row[] = [];
for (let round = 0; picked.length < TARGET; round++) {
  let added = false;
  for (const rows of perGunung) {
    const r = rows[round];
    if (!r) continue;
    added = true;
    const key = r.klausa.toLowerCase().replace(/g\.\s*\S+/g, "g.");
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(r);
    if (picked.length >= TARGET) break;
  }
  if (!added) break;
}

const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
const header = "no,volcano_code,noticenumber,klausa,label_kategori,label_radius_km,dilabeli_oleh,catatan";
const lines = picked.map((r, i) => [i + 1, r.volcano, r.notice, esc(r.klausa), "", "", "", ""].join(","));
const out = path.resolve("data/ujiemas/kandidat_klausa.csv");
fs.writeFileSync(out, "\ufeff" + [header, ...lines].join("\n") + "\n", "utf8");
console.log(`${picked.length} klausa dari ${new Set(picked.map((p) => p.volcano)).size} gunung (snapshot ${fetchedAt}) → ${out}`);
