import fs from "node:fs";
import path from "node:path";
import type { DbExecutor } from "@/lib/db";

/**
 * Gazetir nasional (kode BPS) + paparan penduduk per kecamatan.
 * Berkas dibuat oleh `scripts/bangun_gazetir_nasional.py` dan `scripts/sampel_zona_krb.py`
 * (lihat `data/gazetteer/README.md`). Penduduk = WorldPop 2026 (ESTIMASI); penduduk per kelas KRB =
 * bagian titik sampel MAGMA `my-location` yang jatuh di kelas itu (ESTIMASI).
 */
const GAZ_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "gazetteer");

export const SUMBER_PAPARAN =
  "Penduduk: WorldPop 2026 R2025A (100 m) dijumlahkan per kecamatan BPS 2020. Penduduk KRB: sampel titik MAGMA my-location, proporsional penduduk.";
export const VERSI_PAPARAN = "worldpop-2026-r2025a+krb-sampel-2026-12";

type Baris = Record<string, string>;

/** Parser CSV kecil (RFC 4180: kutip ganda, koma dan baris baru di dalam kutip). */
export function parseCsv(text: string): Baris[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  const [head, ...body] = rows;
  if (!head) return [];
  const keys = head.map((h) => h.replace(/^﻿/, "").trim());
  return body.map((r) => Object.fromEntries(keys.map((k, j) => [k, r[j] ?? ""])));
}

function baca(nama: string): Baris[] {
  const p = path.join(GAZ_DIR, nama);
  if (!fs.existsSync(p)) return [];
  return parseCsv(fs.readFileSync(p, "utf8"));
}

interface SampelZona {
  kec_code: string;
  i: number;
  lat: number;
  lng: number;
  waktu: string;
  ok: boolean;
  gunung?: string | null;
  indga?: number | null;
  gerakan_tanah?: string | null;
  gempa?: string | null;
  tsunami?: string | null;
}

function bacaSampel(): SampelZona[] {
  const p = path.join(GAZ_DIR, "zona_sampel_magma.jsonl");
  if (!fs.existsSync(p)) return [];
  const terbaru = new Map<string, SampelZona>();
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const r = JSON.parse(line) as SampelZona;
    if (r.ok) terbaru.set(`${r.kec_code}#${r.i}`, r);
  }
  return [...terbaru.values()];
}

const num = (v: string) => (v === "" ? null : Number(v));

/** Mengisi admin_areas, wilayah_paparan, dan zone_samples untuk seluruh Indonesia. */
export async function muatGazetirNasional(tx: DbExecutor, fetchedAt: string): Promise<{ kecamatan: number; krb: number; sampel: number }> {
  const prov = baca("indonesia_provinsi.csv");
  const kab = baca("indonesia_kabkota.csv");
  const kec = baca("indonesia_kecamatan.csv");
  if (kec.length === 0) return { kecamatan: 0, krb: 0, sampel: 0 };
  const paparan = new Map(baca("indonesia_paparan.csv").map((r) => [r.kec_code, r]));

  const area = [
    ...prov.map((r) => ({ code: r.prov_code, level: "province", name: r.prov_name, parent: null as string | null, lat: r.lat, lon: r.lon })),
    ...kab.map((r) => ({ code: r.kab_code, level: "city", name: r.kab_name, parent: r.prov_code, lat: r.lat, lon: r.lon })),
    ...kec.map((r) => ({ code: r.kec_code, level: "district", name: r.kec_name, parent: r.kab_code, lat: r.lat, lon: r.lon })),
  ];
  const AREA_BATCH = 2000;
  for (let i = 0; i < area.length; i += AREA_BATCH) {
    const b = area.slice(i, i + AREA_BATCH);
    await tx.execute(
      `INSERT INTO admin_areas (code, level, name, parent_code, lat, lon, geom, fetched_at)
       SELECT code, level, name, parent, lat, lon, ST_SetSRID(ST_MakePoint(lon, lat), 4326), $7
         FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::float8[], $6::float8[])
           AS t(code, level, name, parent, lat, lon)
       ON CONFLICT (code) DO UPDATE SET level = EXCLUDED.level, name = EXCLUDED.name, parent_code = EXCLUDED.parent_code,
         lat = EXCLUDED.lat, lon = EXCLUDED.lon, geom = EXCLUDED.geom, fetched_at = EXCLUDED.fetched_at`,
      [b.map((a) => a.code), b.map((a) => a.level), b.map((a) => a.name), b.map((a) => a.parent), b.map((a) => num(a.lat)), b.map((a) => num(a.lon)), fetchedAt]
    );
  }

  let krb = 0;
  const rows = kec.map((r) => {
    const p = paparan.get(r.kec_code);
    const k3 = p ? Number(p.pop_krb_iii) : 0;
    const k2 = p ? Number(p.pop_krb_ii) : 0;
    const k1 = p ? Number(p.pop_krb_i) : 0;
    if (k1 + k2 + k3 > 0) krb++;
    return {
      kec: r.kec_code, kecName: r.kec_name, kab: r.kab_code, kabName: r.kab_name,
      volcano: p && p.volcano_code && k1 + k2 + k3 > 0 ? p.volcano_code : null,
      // titik wakil kecamatan = pusat penduduk (tempat orang tinggal), bukan pusat poligon
      lat: num(r.pop_lat), lon: num(r.pop_lon),
      pop: Number(r.penduduk) || 0, k3, k2, k1,
    };
  });
  const PAP_BATCH = 2000;
  for (let i = 0; i < rows.length; i += PAP_BATCH) {
    const b = rows.slice(i, i + PAP_BATCH);
    await tx.execute(
      `INSERT INTO wilayah_paparan (kec_code, kec_name, kab_code, kab_name, volcano_code, lat, lon, geom,
         pop_total, pop_krb_iii, pop_krb_ii, pop_krb_i, exposure_source, exposure_version, is_estimate)
       SELECT kec, kec_name, kab, kab_name, volcano, lat, lon, ST_SetSRID(ST_MakePoint(lon, lat), 4326),
              pop, k3, k2, k1, $12, $13, TRUE
         FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::float8[], $7::float8[],
                     $8::int[], $9::int[], $10::int[], $11::int[])
           AS t(kec, kec_name, kab, kab_name, volcano, lat, lon, pop, k3, k2, k1)
       ON CONFLICT (kec_code) DO UPDATE SET kec_name = EXCLUDED.kec_name, kab_code = EXCLUDED.kab_code,
         kab_name = EXCLUDED.kab_name, volcano_code = EXCLUDED.volcano_code, lat = EXCLUDED.lat, lon = EXCLUDED.lon,
         geom = EXCLUDED.geom, pop_total = EXCLUDED.pop_total, pop_krb_iii = EXCLUDED.pop_krb_iii,
         pop_krb_ii = EXCLUDED.pop_krb_ii, pop_krb_i = EXCLUDED.pop_krb_i, exposure_source = EXCLUDED.exposure_source,
         exposure_version = EXCLUDED.exposure_version, is_estimate = TRUE`,
      [
        b.map((r) => r.kec), b.map((r) => r.kecName), b.map((r) => r.kab), b.map((r) => r.kabName), b.map((r) => r.volcano),
        b.map((r) => r.lat), b.map((r) => r.lon), b.map((r) => r.pop), b.map((r) => r.k3), b.map((r) => r.k2), b.map((r) => r.k1),
        SUMBER_PAPARAN, VERSI_PAPARAN,
      ]
    );
  }

  // Titik sampel MAGMA my-location (nyata per titik) untuk transparansi dan cadangan cek zona
  const sampel = bacaSampel();
  const S_BATCH = 2000;
  for (let i = 0; i < sampel.length; i += S_BATCH) {
    const b = sampel.slice(i, i + S_BATCH);
    await tx.execute(
      `INSERT INTO zone_samples (kec_code, sample_no, lat, lon, geom, volcano_zone, gm_zone, eq_zone, tsunami_zone, source_mode, sampled_at)
       SELECT kec, no, lat, lon, ST_SetSRID(ST_MakePoint(lon, lat), 4326), vz, gz, ez, tz, 'live_api', waktu
         FROM unnest($1::text[], $2::int[], $3::float8[], $4::float8[], $5::text[], $6::text[], $7::text[], $8::text[], $9::timestamptz[])
           AS t(kec, no, lat, lon, vz, gz, ez, tz, waktu)
       ON CONFLICT (kec_code, sample_no) DO UPDATE SET lat = EXCLUDED.lat, lon = EXCLUDED.lon, geom = EXCLUDED.geom,
         volcano_zone = EXCLUDED.volcano_zone, gm_zone = EXCLUDED.gm_zone, eq_zone = EXCLUDED.eq_zone,
         tsunami_zone = EXCLUDED.tsunami_zone, source_mode = EXCLUDED.source_mode, sampled_at = EXCLUDED.sampled_at`,
      [
        b.map((s) => s.kec_code), b.map((s) => s.i + 1), b.map((s) => s.lat), b.map((s) => s.lng),
        b.map((s) => (s.indga && s.gunung ? `${s.gunung} KRB ${s.indga}` : null)),
        b.map((s) => s.gerakan_tanah ?? null), b.map((s) => s.gempa ?? null), b.map((s) => s.tsunami ?? null),
        b.map((s) => s.waktu),
      ]
    );
  }
  return { kecamatan: rows.length, krb, sampel: sampel.length };
}
