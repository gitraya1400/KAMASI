/**
 * Skor prioritas tindak lanjut (guide 7.4). Bukan skor risiko.
 *
 *   R = Pintu × norm_tetap( ln(1 + X) ),   X = Σ_k P_k × s_k
 *   L = min(1, (sekarang − T0) / τ) bila belum ada T2, selain itu 0
 *   V = ada laporan terverifikasi (Ya/Tidak), tidak masuk rumus
 *   Antrean: tingkat R (Tinggi → Sedang → Rendah), lalu L terbesar.
 *
 * Semua konstanta di bawah adalah konvensi tim (bukan angka resmi) dan diuji sensitivitasnya.
 */

import { kendallTauB } from "@/lib/siagaops/stats";

export type Tier = "tinggi" | "sedang" | "rendah";
export type HazardType = "VOLCANO" | "GROUNDMOVE" | "QUAKE";

export interface ScoreParams {
  /** Nilai zona KRB gunung api: KRB III, II, I (Permen ESDM 11/2016; angka = konvensi tim). */
  sKrb: { iii: number; ii: number; i: number };
  /** Nilai kelas potensi untuk gerakan tanah/gempa bila kelas zona belum tersedia. */
  sKelas: { tinggi: number; menengah: number; rendah: number };
  /** Jangkar tetap normalisasi: X_lo → 0, X_hi → 1 (jiwa berbobot zona). */
  anchors: { xLo: number; xHi: number };
  /** Ambang tingkat R pada skala 0–1. */
  thresholds: { tinggi: number; sedang: number };
}

export const BASE_PARAMS: ScoreParams = {
  sKrb: { iii: 1, ii: 0.67, i: 0.33 },
  sKelas: { tinggi: 1, menengah: 0.67, rendah: 0.33 },
  anchors: { xLo: 1_000, xHi: 100_000 },
  thresholds: { tinggi: 0.6, sedang: 0.45 },
};

/** Kelas potensi default bila data kelas zona gerakan tanah/guncangan belum ada (asumsi berlabel). */
export const DEFAULT_KELAS: keyof ScoreParams["sKelas"] = "menengah";

export interface ExposureInput {
  popTotal: number;
  popKrbIII: number;
  popKrbII: number;
  popKrbI: number;
  /** gunung api yang zonanya mencakup kecamatan ini */
  volcanoCode: string | null;
}

export interface ExposureResult {
  x: number;
  /** cara X dihitung, untuk ditampilkan sebagai alasan */
  basis: "krb" | "kelas_asumsi" | "di_luar_zona";
  parts: Array<{ zona: string; penduduk: number; s: number }>;
}

export function exposureX(
  kec: ExposureInput,
  hazard: HazardType,
  lembarVolcano: string | null,
  params: ScoreParams = BASE_PARAMS,
  kelas: keyof ScoreParams["sKelas"] = DEFAULT_KELAS
): ExposureResult {
  if (hazard === "VOLCANO") {
    if (!lembarVolcano || kec.volcanoCode !== lembarVolcano) {
      return { x: 0, basis: "di_luar_zona", parts: [] };
    }
    const parts = [
      { zona: "KRB III", penduduk: kec.popKrbIII, s: params.sKrb.iii },
      { zona: "KRB II", penduduk: kec.popKrbII, s: params.sKrb.ii },
      { zona: "KRB I", penduduk: kec.popKrbI, s: params.sKrb.i },
    ].filter((p) => p.penduduk > 0);
    return { x: parts.reduce((sum, p) => sum + p.penduduk * p.s, 0), basis: "krb", parts };
  }
  const s = params.sKelas[kelas];
  return {
    x: kec.popTotal * s,
    basis: "kelas_asumsi",
    parts: [{ zona: `Kelas ${kelas}`, penduduk: kec.popTotal, s }],
  };
}

export function normTetap(x: number, anchors: ScoreParams["anchors"] = BASE_PARAMS.anchors): number {
  const lo = Math.log1p(anchors.xLo);
  const hi = Math.log1p(anchors.xHi);
  const v = (Math.log1p(Math.max(0, x)) - lo) / (hi - lo);
  return Math.min(1, Math.max(0, v));
}

export function tierOf(r: number, thresholds: ScoreParams["thresholds"] = BASE_PARAMS.thresholds): Tier {
  if (r >= thresholds.tinggi) return "tinggi";
  if (r >= thresholds.sedang) return "sedang";
  return "rendah";
}

export const TIER_RANK: Record<Tier, number> = { tinggi: 0, sedang: 1, rendah: 2 };

export function lateness(t0: string, t2: string | null, tauMenit: number, nowMs = Date.now()): number {
  if (t2) return 0;
  const elapsedMin = (nowMs - new Date(t0).getTime()) / 60_000;
  return Math.min(1, Math.max(0, elapsedMin / Math.max(1, tauMenit)));
}

/** Pintu: 1 bila ada rekomendasi aktif (gunung api Waspada/Siaga/Awas, atau gerakan tanah/gempa dalam jendela aktif). */
export function pintu(
  lembar: { is_active: boolean; hazard_type: HazardType; status_level: number | null; berlaku_sampai: string | null },
  nowMs = Date.now()
): 0 | 1 {
  if (!lembar.is_active) return 0;
  if (lembar.berlaku_sampai && new Date(lembar.berlaku_sampai).getTime() < nowMs) return 0;
  if (lembar.hazard_type === "VOLCANO") return (lembar.status_level ?? 0) >= 2 ? 1 : 0;
  return 1;
}

// ---------------------------------------------------------------------------
// Uji sensitivitas (guide 7.4): variasi s_k, jangkar, dan ambang
// ---------------------------------------------------------------------------

export interface SensitivityUnit {
  key: string;
  hazard: HazardType;
  lembarVolcano: string | null;
  kec: ExposureInput;
}

export interface SensitivityRow {
  id: string;
  label: string;
  group: "skala" | "jangkar" | "ambang";
  tau: number | null;
  tierChanged: number;
  total: number;
}

export const SENSITIVITY_VARIANTS: Array<{ id: string; label: string; group: SensitivityRow["group"]; params: ScoreParams }> = [
  { id: "s-half", label: "1 / 0,5 / 0,25", group: "skala", params: { ...BASE_PARAMS, sKrb: { iii: 1, ii: 0.5, i: 0.25 }, sKelas: { tinggi: 1, menengah: 0.5, rendah: 0.25 } } },
  { id: "s-flat", label: "1 / 0,8 / 0,6", group: "skala", params: { ...BASE_PARAMS, sKrb: { iii: 1, ii: 0.8, i: 0.6 }, sKelas: { tinggi: 1, menengah: 0.8, rendah: 0.6 } } },
  { id: "a-low", label: "500 – 50.000", group: "jangkar", params: { ...BASE_PARAMS, anchors: { xLo: 500, xHi: 50_000 } } },
  { id: "a-high", label: "2.000 – 200.000", group: "jangkar", params: { ...BASE_PARAMS, anchors: { xLo: 2_000, xHi: 200_000 } } },
  { id: "t-strict", label: "0,65 / 0,50", group: "ambang", params: { ...BASE_PARAMS, thresholds: { tinggi: 0.65, sedang: 0.5 } } },
  { id: "t-loose", label: "0,55 / 0,40", group: "ambang", params: { ...BASE_PARAMS, thresholds: { tinggi: 0.55, sedang: 0.4 } } },
];

export function runSensitivity(units: SensitivityUnit[]): SensitivityRow[] {
  const scoreWith = (p: ScoreParams) =>
    units.map((u) => {
      const r = normTetap(exposureX(u.kec, u.hazard, u.lembarVolcano, p).x, p.anchors);
      return { r, tier: tierOf(r, p.thresholds) };
    });
  const base = scoreWith(BASE_PARAMS);
  return SENSITIVITY_VARIANTS.map((v) => {
    const alt = scoreWith(v.params);
    return {
      id: v.id,
      label: v.label,
      group: v.group,
      tau: kendallTauB(
        base.map((b) => b.r),
        alt.map((a) => a.r)
      ),
      tierChanged: alt.filter((a, i) => a.tier !== base[i].tier).length,
      total: units.length,
    };
  });
}
