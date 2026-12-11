import { ensureDatabaseReady, parseJsonField } from "@/lib/db";

export interface McdaWeights {
  z: number; // Kelas Zona KRB (w1)
  e: number; // Estimasi Paparan log-normalized (w2)
  l: number; // Lama Belum Ditindaklanjuti T0 -> T2 (w3)
  v: number; // Laporan Terverifikasi Perlu Tindakan (w4)
}

/**
 * Bobot dasar Rank-Order Centroid (n=4, urutan Z >= E >= L >= V) sesuai Bagian 7.4:
 * w_k = (1/n) * sum_{i=k..n}(1/i) => 0.521, 0.271, 0.146, 0.063
 */
export const ROC_WEIGHTS: McdaWeights = {
  z: 0.521,
  e: 0.271,
  l: 0.146,
  v: 0.063,
};

export const EQUAL_WEIGHTS: McdaWeights = {
  z: 0.25,
  e: 0.25,
  l: 0.25,
  v: 0.25,
};

export type ZoneScaleMode = "equal_step" | "geometric";

export interface PriorityRegionRow {
  kec_code: string;
  kec_name: string;
  kab_name: string;
  volcano_code: string | null;
  pintu: 0 | 1;
  pintu_reason: string;
  pop_total: number;
  pop_krb_iii: number;
  pop_krb_ii: number;
  pop_krb_i: number;
  exposed_est: number;
  exposed_range_low: number;
  exposed_range_high: number;
  exposure_source: string;
  exposure_version: string;
  z_score: number;
  e_score: number;
  l_score: number;
  v_score: number;
  total_score: number;
  rank: number | null;
  tier: "Teratas" | "Menengah" | "Bawah" | "Non-Aktif (Pintu=0)";
  trigger_action: string;
  unconfirmed_minutes: number | null;
  has_t2: boolean;
  verified_reports_count: number;
  contributions: {
    z: number;
    e: number;
    l: number;
    v: number;
  };
}

export interface SensitivitySummary {
  draws: number;
  spearmanMean: number;
  spearmanMin: number;
  spearmanMax: number;
  top3RetentionPct: number;
  vsEqualWeightsSpearman: number;
  vsGeometricScaleSpearman: number;
  note: string;
}

export interface PriorityBoardResult {
  weights: McdaWeights;
  weightMode: "roc" | "equal" | "custom";
  zoneScale: ZoneScaleMode;
  tauMinutes: number;
  activeRegionsCount: number;
  rows: PriorityRegionRow[];
  sensitivity: SensitivitySummary;
  disclaimer: string;
}

function normalizeWeights(raw: Partial<McdaWeights>): McdaWeights {
  const z = Math.max(0, raw.z ?? ROC_WEIGHTS.z);
  const e = Math.max(0, raw.e ?? ROC_WEIGHTS.e);
  const l = Math.max(0, raw.l ?? ROC_WEIGHTS.l);
  const v = Math.max(0, raw.v ?? ROC_WEIGHTS.v);
  const sum = z + e + l + v;
  if (sum <= 0) return { ...ROC_WEIGHTS };
  return {
    z: Number((z / sum).toFixed(3)),
    e: Number((e / sum).toFixed(3)),
    l: Number((l / sum).toFixed(3)),
    v: Number((v / sum).toFixed(3)),
  };
}

function zoneScaleValues(mode: ZoneScaleMode): [number, number, number] {
  return mode === "geometric" ? [1.0, 0.5, 0.25] : [1.0, 0.67, 0.33];
}

function computeRanks(values: number[]): number[] {
  const indexed = values.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v);
  const ranks = new Array<number>(values.length);
  for (let r = 0; r < indexed.length; r++) {
    ranks[indexed[r].i] = r + 1;
  }
  return ranks;
}

export function spearmanCorrelation(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 2) return 1;
  const ra = computeRanks(a.slice(0, n));
  const rb = computeRanks(b.slice(0, n));
  let sumD2 = 0;
  for (let i = 0; i < n; i++) {
    const d = ra[i] - rb[i];
    sumD2 += d * d;
  }
  const rho = 1 - (6 * sumD2) / (n * (n * n - 1));
  return Number(Math.max(-1, Math.min(1, rho)).toFixed(3));
}

// PRNG deterministik (Mulberry32) agar uji sensitivitas Dirichlet dapat direproduksi
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleGamma(shape: number, rand: () => number): number {
  // Approximasi Gamma untuk concentration alpha >= 1 (Marsaglia-Tsang)
  const k = Math.max(0.5, shape);
  if (k < 1) {
    return sampleGamma(k + 1, rand) * Math.pow(Math.max(1e-9, rand()), 1 / k);
  }
  const d = k - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (let iter = 0; iter < 50; iter++) {
    const u1 = Math.max(1e-9, rand());
    const u2 = rand();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const v = Math.pow(1 + c * z, 3);
    if (v > 0) {
      const u = Math.max(1e-9, rand());
      if (u < 1 - 0.0331 * Math.pow(z, 4) || Math.log(u) < 0.5 * z * z + d * (1 - v + Math.log(v))) {
        return d * v;
      }
    }
  }
  return k;
}

function runDirichletSensitivity(
  activeRows: PriorityRegionRow[],
  baseWeights: McdaWeights,
  altGeomScores: number[]
): SensitivitySummary {
  if (activeRows.length < 3) {
    return {
      draws: 200,
      spearmanMean: 1,
      spearmanMin: 1,
      spearmanMax: 1,
      top3RetentionPct: 100,
      vsEqualWeightsSpearman: 1,
      vsGeometricScaleSpearman: 1,
      note: "Minimal 3 wilayah aktif (Pintu=1) dibutuhkan untuk statistik korelasi penuh.",
    };
  }

  const baseScores = activeRows.map((r) => r.total_score);
  const baseTop3 = new Set(
    [...activeRows]
      .sort((a, b) => b.total_score - a.total_score)
      .slice(0, 3)
      .map((r) => r.kec_code)
  );

  const equalScores = activeRows.map(
    (r) => 0.25 * r.z_score + 0.25 * r.e_score + 0.25 * r.l_score + 0.25 * r.v_score
  );
  const vsEqual = spearmanCorrelation(baseScores, equalScores);
  const vsGeom = spearmanCorrelation(baseScores, altGeomScores);

  const rand = mulberry32(20261211);
  const draws = 200;
  const concentration = 20;
  const rhos: number[] = [];
  let top3Keep = 0;

  for (let d = 0; d < draws; d++) {
    const gz = sampleGamma(Math.max(0.5, baseWeights.z * concentration), rand);
    const ge = sampleGamma(Math.max(0.5, baseWeights.e * concentration), rand);
    const gl = sampleGamma(Math.max(0.5, baseWeights.l * concentration), rand);
    const gv = sampleGamma(Math.max(0.5, baseWeights.v * concentration), rand);
    const s = gz + ge + gl + gv;
    const wz = gz / s;
    const we = ge / s;
    const wl = gl / s;
    const wv = gv / s;

    const simScores = activeRows.map(
      (r) => wz * r.z_score + we * r.e_score + wl * r.l_score + wv * r.v_score
    );
    rhos.push(spearmanCorrelation(baseScores, simScores));

    const simTop3 = activeRows
      .map((r, idx) => ({ code: r.kec_code, score: simScores[idx] }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((x) => x.code);

    const overlap = simTop3.filter((c) => baseTop3.has(c)).length;
    if (overlap >= 2) top3Keep += 1;
  }

  const mean = rhos.reduce((a, b) => a + b, 0) / rhos.length;
  const min = Math.min(...rhos);
  const max = Math.max(...rhos);

  return {
    draws,
    spearmanMean: Number(mean.toFixed(3)),
    spearmanMin: Number(min.toFixed(3)),
    spearmanMax: Number(max.toFixed(3)),
    top3RetentionPct: Math.round((top3Keep / draws) * 100),
    vsEqualWeightsSpearman: vsEqual,
    vsGeometricScaleSpearman: vsGeom,
    note: "200 sampel bobot Dirichlet di sekitar bobot dasar + pembanding bobot sama (0,25) & skala zona (1; 0,5; 0,25).",
  };
}

export async function computePriorityBoard(opts?: {
  weights?: Partial<McdaWeights>;
  weightMode?: "roc" | "equal" | "custom";
  zoneScale?: ZoneScaleMode;
  tauMinutes?: number;
  saveSnapshot?: boolean;
}): Promise<PriorityBoardResult> {
  const db = await ensureDatabaseReady();

  const weightMode = opts?.weightMode ?? "roc";
  const baseW =
    weightMode === "equal"
      ? EQUAL_WEIGHTS
      : weightMode === "custom"
      ? normalizeWeights(opts?.weights ?? ROC_WEIGHTS)
      : ROC_WEIGHTS;
  const zoneScale: ZoneScaleMode = opts?.zoneScale ?? "equal_step";
  const tauMinutes = Math.max(15, Math.min(240, opts?.tauMinutes ?? 60));

  const [regions, activeVolcanoes, activeLembar, dispatches, verifiedReports] = await Promise.all([
    db.query<{
      kec_code: string;
      kec_name: string;
      kab_name: string;
      volcano_code: string | null;
      pop_total: number;
      pop_krb_iii: number;
      pop_krb_ii: number;
      pop_krb_i: number;
      exposure_source: string;
      exposure_version: string;
    }>("SELECT * FROM wilayah_paparan ORDER BY kec_code ASC"),
    db.query<{ code: string; name: string; status_level: number; status_text: string }>(
      "SELECT code, name, status_level, status_text FROM volcanoes WHERE status_level >= 2"
    ),
    db.query<{
      id: string;
      volcano_code: string | null;
      hazard_type: string;
      affected_areas: unknown;
      t0_issued_at: string;
    }>("SELECT id, volcano_code, hazard_type, affected_areas, t0_issued_at FROM lembar_rekomendasi WHERE is_active = TRUE"),
    db.query<{
      kec_code: string | null;
      kab_name: string;
      t0_at: string;
      t2_action_at: string | null;
      sla_minutes: number;
      status: string;
    }>("SELECT kec_code, kab_name, t0_at, t2_action_at, sla_minutes, status FROM pengiriman_konfirmasi"),
    db.query<{ kec_code: string; cnt: number }>(
      `
      SELECT kec_code, COUNT(*) AS cnt
      FROM laporan_lapangan
      WHERE verification_status = 'terverifikasi' AND needs_action = TRUE
      GROUP BY kec_code
      `
    ),
  ]);

  const activeVolMap = new Map(activeVolcanoes.map((v) => [v.code, v]));
  const activeKecFromLembar = new Map<string, string>();
  const activeKabFromLembar = new Map<string, string>();
  for (const lb of activeLembar) {
    const areas = parseJsonField<Array<{ kab_name?: string; kec_codes?: string[] }>>(
      lb.affected_areas,
      []
    );
    for (const a of areas) {
      if (a.kab_name) activeKabFromLembar.set(a.kab_name.toUpperCase(), lb.id);
      for (const kc of a.kec_codes ?? []) {
        activeKecFromLembar.set(kc, lb.id);
      }
    }
  }

  const verifMap = new Map(verifiedReports.map((r) => [r.kec_code, r.cnt]));
  const [s3, s2, s1] = zoneScaleValues(zoneScale);
  const [g3, g2, g1] = zoneScaleValues("geometric");

  // Tahap 1: Evaluasi Pintu & nilai mentah
  const preCalc = regions.map((r) => {
    const vol = r.volcano_code ? activeVolMap.get(r.volcano_code) : undefined;
    const lembarForKec = activeKecFromLembar.get(r.kec_code);
    const lembarForKab = activeKabFromLembar.get(r.kab_name.toUpperCase());

    let pintu: 0 | 1 = 0;
    let pintuReason = "Tidak ada rekomendasi resmi aktif (Pintu = 0)";
    if (lembarForKec) {
      pintu = 1;
      pintuReason = `Tercakup rekomendasi aktif (${lembarForKec})`;
    } else if (vol && (r.pop_krb_iii + r.pop_krb_ii + r.pop_krb_i > 0)) {
      pintu = 1;
      pintuReason = `G. ${vol.name} ${vol.status_text} (Permen ESDM 15/2011)`;
    } else if (lembarForKab && (r.pop_krb_iii + r.pop_krb_ii + r.pop_krb_i > 0)) {
      pintu = 1;
      pintuReason = `Wilayah kabupaten tercakup lembar aktif (${lembarForKab})`;
    }

    const exposedEst = r.pop_krb_iii + r.pop_krb_ii + r.pop_krb_i;
    const zRaw =
      exposedEst > 0
        ? (r.pop_krb_iii * s3 + r.pop_krb_ii * s2 + r.pop_krb_i * s1) / exposedEst
        : 0;
    const zGeom =
      exposedEst > 0
        ? (r.pop_krb_iii * g3 + r.pop_krb_ii * g2 + r.pop_krb_i * g1) / exposedEst
        : 0;

    // L: Lama belum ditindaklanjuti (T0 -> sekarang bila T2 belum ada)
    const matchingDispatches = dispatches.filter(
      (d) => d.kec_code === r.kec_code || (!d.kec_code && d.kab_name.toUpperCase() === r.kab_name.toUpperCase())
    );
    const fallbackKabDispatches =
      matchingDispatches.length > 0
        ? matchingDispatches
        : dispatches.filter((d) => d.kab_name.toUpperCase() === r.kab_name.toUpperCase());

    let lScore = 0;
    let unconfirmedMinutes: number | null = null;
    let hasT2 = false;
    if (fallbackKabDispatches.length > 0) {
      const pendingT2 = fallbackKabDispatches.filter((d) => !d.t2_action_at);
      if (pendingT2.length > 0) {
        const oldestT0 = Math.min(...pendingT2.map((d) => new Date(d.t0_at).getTime()));
        const mins = Math.max(0, Math.round((Date.now() - oldestT0) / 60_000));
        unconfirmedMinutes = mins;
        lScore = Math.min(1, mins / tauMinutes);
      } else {
        hasT2 = true;
        lScore = 0;
      }
    } else if (pintu === 1) {
      // Wilayah aktif namun belum ada konfirmasi T2 sama sekali
      lScore = 0.5;
    }

    const vCount = verifMap.get(r.kec_code) ?? 0;

    return {
      region: r,
      pintu,
      pintuReason,
      exposedEst,
      lnExposed: Math.log(1 + exposedEst),
      zRaw,
      zGeom,
      lScore,
      unconfirmedMinutes,
      hasT2,
      vCount,
    };
  });

  const activeItems = preCalc.filter((x) => x.pintu === 1);
  const minLn = activeItems.length > 0 ? Math.min(...activeItems.map((x) => x.lnExposed)) : 0;
  const maxLn = activeItems.length > 0 ? Math.max(...activeItems.map((x) => x.lnExposed)) : 1;
  const minV = activeItems.length > 0 ? Math.min(...activeItems.map((x) => x.vCount)) : 0;
  const maxV = activeItems.length > 0 ? Math.max(...activeItems.map((x) => x.vCount)) : 1;

  const altGeomMap = new Map<string, number>();

  const rows: PriorityRegionRow[] = preCalc.map((x) => {
    const eScore =
      x.pintu === 1
        ? maxLn > minLn
          ? (x.lnExposed - minLn) / (maxLn - minLn)
          : 1
        : 0;
    const vScore =
      x.pintu === 1
        ? maxV > minV
          ? (x.vCount - minV) / (maxV - minV)
          : x.vCount > 0
          ? 1
          : 0
        : 0;
    const zScore = x.pintu === 1 ? x.zRaw : 0;
    const lScore = x.pintu === 1 ? x.lScore : 0;

    const totalScore =
      x.pintu === 1
        ? Number(
            (baseW.z * zScore + baseW.e * eScore + baseW.l * lScore + baseW.v * vScore).toFixed(3)
          )
        : 0;

    const geomTotal =
      x.pintu === 1
        ? baseW.z * x.zGeom + baseW.e * eScore + baseW.l * lScore + baseW.v * vScore
        : 0;
    altGeomMap.set(x.region.kec_code, geomTotal);

    return {
      kec_code: x.region.kec_code,
      kec_name: x.region.kec_name,
      kab_name: x.region.kab_name,
      volcano_code: x.region.volcano_code,
      pintu: x.pintu,
      pintu_reason: x.pintuReason,
      pop_total: x.region.pop_total,
      pop_krb_iii: x.region.pop_krb_iii,
      pop_krb_ii: x.region.pop_krb_ii,
      pop_krb_i: x.region.pop_krb_i,
      exposed_est: x.exposedEst,
      exposed_range_low: Math.round(x.exposedEst * 0.85),
      exposed_range_high: Math.round(x.exposedEst * 1.15),
      exposure_source: x.region.exposure_source,
      exposure_version: x.region.exposure_version,
      z_score: Number(zScore.toFixed(3)),
      e_score: Number(eScore.toFixed(3)),
      l_score: Number(lScore.toFixed(3)),
      v_score: Number(vScore.toFixed(3)),
      total_score: totalScore,
      rank: null,
      tier: "Non-Aktif (Pintu=0)",
      trigger_action: "Tidak dipicu (tidak ada rekomendasi resmi aktif)",
      unconfirmed_minutes: x.unconfirmedMinutes,
      has_t2: x.hasT2,
      verified_reports_count: x.vCount,
      contributions: {
        z: Number((baseW.z * zScore).toFixed(3)),
        e: Number((baseW.e * eScore).toFixed(3)),
        l: Number((baseW.l * lScore).toFixed(3)),
        v: Number((baseW.v * vScore).toFixed(3)),
      },
    };
  });

  // Urutkan: Pintu=1 dulu descending total_score, lalu Pintu=0
  rows.sort((a, b) => {
    if (b.pintu !== a.pintu) return b.pintu - a.pintu;
    return b.total_score - a.total_score;
  });

  const activeSorted = rows.filter((r) => r.pintu === 1);
  activeSorted.forEach((r, idx) => {
    r.rank = idx + 1;
    if (idx < 3) {
      r.tier = "Teratas";
      r.trigger_action = r.has_t2
        ? "Tetap ditandai di dasbor ESDM sampai ada laporan T3 atau laporan terverifikasi"
        : "Pengingat segera ke kontak terdaftar + eskalasi ke provinsi bila lewat batas waktu SLA";
    } else if (idx < Math.ceil(activeSorted.length * 0.65)) {
      r.tier = "Menengah";
      r.trigger_action = "Pengingat standar ke kontak Pemda sesuai jadwal konfirmasi";
    } else {
      r.tier = "Bawah";
      r.trigger_action = "Dicatat dan dipantau secara berkala";
    }
  });

  const altGeomScores = activeSorted.map((r) => altGeomMap.get(r.kec_code) ?? 0);
  const sensitivity = runDirichletSensitivity(activeSorted, baseW, altGeomScores);

  if (opts?.saveSnapshot && activeSorted.length > 0) {
    const nowIso = new Date().toISOString();
    for (const r of activeSorted.slice(0, 10)) {
      await db.execute(
        `
        INSERT INTO skor_snapshot (
          lembar_id, kec_code, pintu, z_score, e_score, l_score, v_score, total_score, weights_json, computed_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
        `,
        [
          activeLembar[0]?.id ?? null,
          r.kec_code,
          r.pintu,
          r.z_score,
          r.e_score,
          r.l_score,
          r.v_score,
          r.total_score,
          JSON.stringify(baseW),
          nowIso,
        ]
      );
    }
  }

  return {
    weights: baseW,
    weightMode,
    zoneScale,
    tauMinutes,
    activeRegionsCount: activeSorted.length,
    rows,
    sensitivity,
    disclaimer:
      "Skor prioritas merupakan usulan urutan perhatian tim berbasis MCDA (bukan penilaian resmi PVMBG dan bukan perintah pengerahan tim). Kewenangan pengerahan, evakuasi, dan anggaran tetap berada pada Pemda/BPBD.",
  };
}
