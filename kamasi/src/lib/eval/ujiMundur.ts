import fs from "node:fs";
import path from "node:path";
import { BASE_PARAMS } from "@/lib/siagaops/score";
import { exactPermutationPValue, kendallTauB } from "@/lib/siagaops/stats";
import { haversineKm } from "@/lib/security";

/**
 * M1 — uji mundur prioritas (guide 9) pada Gempa Flores 15 Agustus 2026.
 * Kebenaran dasar: jumlah rumah rusak per kabupaten (BNPB, data sementara).
 * Skor dihitung hanya dari data sebelum kejadian (penduduk) + peta guncangan kejadian itu
 * (pengganti zona KRB untuk gempa), lalu urutannya dibandingkan dengan pembanding sederhana.
 *
 * Kabupaten dipakai sebagai satuan karena kebenaran dasarnya per kabupaten; di aplikasi satuan antrean
 * adalah kecamatan. Urutan memakai ln(1 + X) sebelum dipotong jangkar, karena X kabupaten (ratusan ribu jiwa)
 * selalu melewati jangkar atas 100.000 sehingga semua kabupaten akan jatuh ke tingkat Tinggi.
 */

export const DATASET_PATH = path.resolve(process.cwd(), "data", "ujimundur", "gempa_flores_2026.json");

interface KabData {
  kode: string;
  nama: string;
  ibukota: string;
  penduduk: number;
  mmi: number | null;
  acuan: { lat: number; lon: number };
}

interface KebenaranData {
  id: string;
  label: string;
  tanggal_data: string;
  status_sumber: "sementara" | "terverifikasi" | "simulasi";
  sumber: string;
  url: string;
  catatan: string;
  baris: Record<string, { rb: number; rs: number; rr: number }>;
}

export interface UjiMundurDataset {
  kejadian: {
    id: string;
    nama: string;
    waktu_utc: string;
    waktu_lokal: string;
    magnitudo: number;
    jenis_magnitudo: string;
    episentrum: { lat: number; lon: number; kedalaman_km: number };
    sumber: { label: string; url: string };
  };
  kebenaran_dasar: KebenaranData[];
  penduduk: { label: string; tahun: number; sumber: string; url: string };
  guncangan: { label: string; sumber: string; url: string; catatan: string };
  jarak: { label: string; sumber: string; status: string };
  inarisk: { label: string; tersedia: boolean; catatan: string };
  kabupaten: KabData[];
}

export function loadUjiMundurDataset(file = DATASET_PATH): UjiMundurDataset {
  // Berkas data dibaca saat runtime (disalin Dockerfile ke /app/data), bukan ikut dibundel
  return JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8")) as UjiMundurDataset;
}

type Kelas = keyof typeof BASE_PARAMS.sKelas;

/** Kelas guncangan dari MMI (guide 7.2: Tinggi > VII MMI); nilai s mengikuti sKelas skor. */
export function kelasDariMmi(mmi: number): Kelas {
  if (mmi >= 7) return "tinggi";
  if (mmi >= 6) return "menengah";
  return "rendah";
}

export type Ukuran = "total" | "berat";

export interface MetodeHasil {
  id: "siaga" | "penduduk" | "jarak" | "inarisk";
  label: string;
  tersedia: boolean;
  /** tau-b terhadap kebenaran dasar; untuk skor SIAGA = skenario tengah (kelas kosong = menengah) */
  tau: number | null;
  tauMin: number | null;
  tauMax: number | null;
  p: number | null;
  pMin: number | null;
  pMax: number | null;
  /** urutan kabupaten menurut metode (kode), peringkat 1 di depan */
  urutan: string[];
  catatan: string;
}

export interface UjiMundurHasil {
  kebenaranId: string;
  ukuran: Ukuran;
  n: number;
  metode: MetodeHasil[];
  putusan: "unggul" | "tidak_unggul" | "tergantung_skenario";
  urutanBenar: string[];
}

function urutkan(kode: string[], skor: number[]): string[] {
  return kode.map((k, i) => ({ k, s: skor[i] })).sort((a, b) => b.s - a.s).map((x) => x.k);
}

/** Semua kombinasi kelas untuk kabupaten tanpa MMI (menengah atau tinggi). */
function skenarioKelas(kab: KabData[]): Array<Record<string, Kelas>> {
  const kosong = kab.filter((k) => k.mmi === null).map((k) => k.kode);
  const out: Array<Record<string, Kelas>> = [];
  for (let mask = 0; mask < 1 << kosong.length; mask++) {
    const s: Record<string, Kelas> = {};
    kosong.forEach((kode, i) => (s[kode] = mask & (1 << i) ? "tinggi" : "menengah"));
    out.push(s);
  }
  return out;
}

export function skorSiaga(k: KabData, kelasKosong: Kelas): { kelas: Kelas; x: number; skor: number } {
  const kelas = k.mmi === null ? kelasKosong : kelasDariMmi(k.mmi);
  const x = k.penduduk * BASE_PARAMS.sKelas[kelas];
  return { kelas, x, skor: Math.log1p(x) };
}

export function jarakKm(ds: UjiMundurDataset, k: KabData): number {
  return haversineKm(ds.kejadian.episentrum.lat, ds.kejadian.episentrum.lon, k.acuan.lat, k.acuan.lon);
}

export function hitungUjiMundur(ds: UjiMundurDataset, kebenaranId: string, ukuran: Ukuran): UjiMundurHasil {
  const kb = ds.kebenaran_dasar.find((k) => k.id === kebenaranId);
  if (!kb) throw new Error(`Kebenaran dasar ${kebenaranId} tidak ada.`);
  const kab = ds.kabupaten.filter((k) => kb.baris[k.kode]);
  const kode = kab.map((k) => k.kode);
  const truth = kab.map((k) => {
    const r = kb.baris[k.kode];
    return ukuran === "berat" ? r.rb : r.rb + r.rs + r.rr;
  });

  const uji = (skor: number[]) => ({ tau: kendallTauB(skor, truth), p: exactPermutationPValue(skor, truth) });

  // Skor SIAGA: semua kombinasi kelas untuk kabupaten tanpa MMI
  const per = skenarioKelas(kab).map((sk) => {
    const skor = kab.map((k) => (k.mmi === null ? skorSiaga(k, sk[k.kode]).skor : skorSiaga(k, "menengah").skor));
    return { skor, ...uji(skor) };
  });
  const tengah = kab.map((k) => skorSiaga(k, "menengah").skor);
  const tTengah = uji(tengah);
  const taus = per.map((x) => x.tau ?? 0);
  const ps = per.map((x) => x.p ?? 1);

  const pend = kab.map((k) => k.penduduk);
  const tPend = uji(pend);
  const jarak = kab.map((k) => -jarakKm(ds, k));
  const tJarak = uji(jarak);

  const metode: MetodeHasil[] = [
    {
      id: "siaga",
      label: "Skor SIAGA (penduduk × kelas guncangan)",
      tersedia: true,
      tau: tTengah.tau,
      tauMin: Math.min(...taus),
      tauMax: Math.max(...taus),
      p: tTengah.p,
      pMin: Math.min(...ps),
      pMax: Math.max(...ps),
      urutan: urutkan(kode, tengah),
      catatan: `${per.length} skenario kelas untuk kabupaten tanpa MMI`,
    },
    { id: "penduduk", label: "Penduduk saja", tersedia: true, ...tPend, tauMin: tPend.tau, tauMax: tPend.tau, pMin: tPend.p, pMax: tPend.p, urutan: urutkan(kode, pend), catatan: "" },
    { id: "jarak", label: "Jarak ke episentrum", tersedia: true, ...tJarak, tauMin: tJarak.tau, tauMax: tJarak.tau, pMin: tJarak.p, pMax: tJarak.p, urutan: urutkan(kode, jarak), catatan: "makin dekat makin didahulukan" },
    { id: "inarisk", label: "Indeks InaRISK", tersedia: ds.inarisk.tersedia, tau: null, tauMin: null, tauMax: null, p: null, pMin: null, pMax: null, urutan: [], catatan: ds.inarisk.catatan },
  ];

  const tp = tPend.tau ?? 0;
  const putusan = Math.min(...taus) > tp ? "unggul" : Math.max(...taus) <= tp ? "tidak_unggul" : "tergantung_skenario";

  return { kebenaranId, ukuran, n: kab.length, metode, putusan, urutanBenar: urutkan(kode, truth) };
}

/** Bahan tab Bukti: data per kabupaten + hasil untuk tiap versi kebenaran dasar dan ukuran. */
export function buildUjiMundurView(ds: UjiMundurDataset = loadUjiMundurDataset()) {
  const baris = ds.kabupaten.map((k) => ({
    kode: k.kode,
    nama: k.nama,
    ibukota: k.ibukota,
    penduduk: k.penduduk,
    mmi: k.mmi,
    kelas: k.mmi === null ? null : kelasDariMmi(k.mmi),
    jarakKm: Math.round(jarakKm(ds, k)),
    rusak: Object.fromEntries(
      ds.kebenaran_dasar.map((kb) => {
        const r = kb.baris[k.kode];
        return [kb.id, r ? { total: r.rb + r.rs + r.rr, berat: r.rb } : null];
      })
    ),
  }));
  const hasil = ds.kebenaran_dasar.flatMap((kb) => (["total", "berat"] as const).map((u) => hitungUjiMundur(ds, kb.id, u)));
  return {
    kejadian: ds.kejadian,
    kebenaran: ds.kebenaran_dasar.map((kb) => ({
      id: kb.id,
      label: kb.label,
      tanggal_data: kb.tanggal_data,
      status_sumber: kb.status_sumber,
      sumber: kb.sumber,
      url: kb.url,
      catatan: kb.catatan,
    })),
    sumber: { penduduk: ds.penduduk, guncangan: ds.guncangan, jarak: ds.jarak, inarisk: ds.inarisk },
    baris,
    hasil,
  };
}
