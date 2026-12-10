import { ensureDatabaseReady } from "@/lib/db";
import { getSumbarAreas } from "@/lib/geo/reference";

export interface PriorityWeights {
  exposure: number;
  verifiedImpact: number;
  vulnerable: number;
  accessDisruption: number;
  coverageGap: number;
}

export const DEFAULT_PRIORITY_WEIGHTS: PriorityWeights = {
  exposure: 0.2,
  verifiedImpact: 0.25,
  vulnerable: 0.2,
  accessDisruption: 0.2,
  coverageGap: 0.15,
};

export interface KecamatanPriorityRow {
  kec_code: string;
  kec_name: string;
  kab_name: string;
  pop_total: number;
  exposed_lower: number;
  exposed_upper: number;
  vulnerable_pop: number;
  sample_zone_frac: number;
  checkins_total: number;
  checkins_terdampak_verified: number;
  checkins_pending: number;
  affected_people_verified: number;
  worst_access: string;
  coverage_gap_ratio: number;
  is_silent_zone_priority: boolean;
  priority_score: number;
  decomposition: {
    exposure: number;
    verifiedImpact: number;
    vulnerable: number;
    accessDisruption: number;
    coverageGap: number;
  };
  urgent_needs_summary: Record<string, number>;
}

export function computeKecamatanPriorities(
  rawWeights: Partial<PriorityWeights> = {}
): {
  weights: PriorityWeights;
  rows: KecamatanPriorityRow[];
  isSimulationOnly: boolean;
} {
  const db = ensureDatabaseReady();
  const { areas } = getSumbarAreas();

  const wSum =
    (rawWeights.exposure ?? DEFAULT_PRIORITY_WEIGHTS.exposure) +
    (rawWeights.verifiedImpact ?? DEFAULT_PRIORITY_WEIGHTS.verifiedImpact) +
    (rawWeights.vulnerable ?? DEFAULT_PRIORITY_WEIGHTS.vulnerable) +
    (rawWeights.accessDisruption ?? DEFAULT_PRIORITY_WEIGHTS.accessDisruption) +
    (rawWeights.coverageGap ?? DEFAULT_PRIORITY_WEIGHTS.coverageGap);

  const norm = wSum > 0 ? wSum : 1;
  const weights: PriorityWeights = {
    exposure: Number(((rawWeights.exposure ?? DEFAULT_PRIORITY_WEIGHTS.exposure) / norm).toFixed(3)),
    verifiedImpact: Number(((rawWeights.verifiedImpact ?? DEFAULT_PRIORITY_WEIGHTS.verifiedImpact) / norm).toFixed(3)),
    vulnerable: Number(((rawWeights.vulnerable ?? DEFAULT_PRIORITY_WEIGHTS.vulnerable) / norm).toFixed(3)),
    accessDisruption: Number(((rawWeights.accessDisruption ?? DEFAULT_PRIORITY_WEIGHTS.accessDisruption) / norm).toFixed(3)),
    coverageGap: Number(((rawWeights.coverageGap ?? DEFAULT_PRIORITY_WEIGHTS.coverageGap) / norm).toFixed(3)),
  };

  const checkins = db
    .prepare("SELECT * FROM victim_checkins")
    .all() as Array<{
    id: string;
    kec_code: string;
    status: string;
    family_count: number;
    vulnerable_flags: string;
    urgent_needs: string;
    verification_status: string;
    access_condition: string;
    is_simulation: number;
  }>;

  const isSimulationOnly = checkins.length > 0 && checkins.every((c) => c.is_simulation === 1);
  const maxPop = Math.max(...areas.map((a) => a.pop_total), 1);

  const rows: KecamatanPriorityRow[] = areas.map((area) => {
    const local = checkins.filter((c) => c.kec_code === area.kec_code);
    const verifiedTerdampak = local.filter(
      (c) => c.status === "terdampak" && c.verification_status === "verified"
    );
    const pendingCount = local.filter((c) => c.verification_status === "pending").length;
    const affectedPeopleVerified = verifiedTerdampak.reduce((sum, c) => sum + (c.family_count || 1), 0);

    const needsSummary: Record<string, number> = {};
    for (const c of verifiedTerdampak) {
      const needs = JSON.parse(c.urgent_needs || "[]") as string[];
      for (const n of needs) {
        needsSummary[n] = (needsSummary[n] || 0) + 1;
      }
    }

    const accessRank = (acc: string) =>
      acc === "Terputus" ? 1.0 : acc === "Terbatas" ? 0.6 : acc === "Belum Diketahui" ? 0.35 : 0.1;

    let worstAccess = "Lancar";
    let accessScore = 0.1;
    for (const c of local.filter((x) => x.verification_status !== "rejected")) {
      const s = accessRank(c.access_condition);
      if (s > accessScore) {
        accessScore = s;
        worstAccess = c.access_condition;
      }
    }
    if (local.length === 0) {
      accessScore = area.sample_zone_frac >= 0.7 ? 0.5 : 0.25;
      worstAccess = "Belum Ada Laporan";
    }

    const exposedLower = Math.round(area.pop_total * area.sample_zone_frac);
    const exposedUpper = area.sample_zone_frac > 0 ? area.pop_total : 0;
    const vulnerablePop = area.pop_0_4 + area.pop_65p;
    const vulnRatio = area.pop_total > 0 ? vulnerablePop / area.pop_total : 0;

    // Coverage gap: perbandingan check-in masuk terhadap ekspektasi sampel minimal (misal 1 per 2.500 penduduk terpapar, min 3)
    const expectedTargetReports = Math.max(3, Math.round(exposedLower / 5000));
    const coverageRatio = Math.min(1, local.length / expectedTargetReports);
    const coverageGapRatio = Number((1 - coverageRatio).toFixed(2));

    const exposureComp = Math.min(1, (exposedLower / maxPop) * 1.4 + area.sample_zone_frac * 0.4);
    const verifiedImpactComp = Math.min(1, affectedPeopleVerified / 12);
    const vulnerableComp = Math.min(1, vulnRatio * 4.5);
    const accessComp = accessScore;
    const coverageGapComp = area.sample_zone_frac >= 0.6 ? coverageGapRatio : coverageGapRatio * 0.5;

    const score01 =
      weights.exposure * exposureComp +
      weights.verifiedImpact * verifiedImpactComp +
      weights.vulnerable * vulnerableComp +
      weights.accessDisruption * accessComp +
      weights.coverageGap * coverageGapComp;

    const priorityScore = Math.round(score01 * 100);
    const isSilentZonePriority =
      (area.sample_zone_frac >= 0.65 && local.length === 0) ||
      (worstAccess === "Terputus" && coverageGapRatio >= 0.6);

    return {
      kec_code: area.kec_code,
      kec_name: area.kec_name,
      kab_name: area.kab_name,
      pop_total: area.pop_total,
      exposed_lower: exposedLower,
      exposed_upper: exposedUpper,
      vulnerable_pop: vulnerablePop,
      sample_zone_frac: area.sample_zone_frac,
      checkins_total: local.length,
      checkins_terdampak_verified: verifiedTerdampak.length,
      checkins_pending: pendingCount,
      affected_people_verified: affectedPeopleVerified,
      worst_access: worstAccess,
      coverage_gap_ratio: coverageGapRatio,
      is_silent_zone_priority: isSilentZonePriority,
      priority_score: priorityScore,
      decomposition: {
        exposure: Math.round(weights.exposure * exposureComp * 100),
        verifiedImpact: Math.round(weights.verifiedImpact * verifiedImpactComp * 100),
        vulnerable: Math.round(weights.vulnerable * vulnerableComp * 100),
        accessDisruption: Math.round(weights.accessDisruption * accessComp * 100),
        coverageGap: Math.round(weights.coverageGap * coverageGapComp * 100),
      },
      urgent_needs_summary: needsSummary,
    };
  });

  rows.sort((a, b) => b.priority_score - a.priority_score);
  return { weights, rows, isSimulationOnly };
}

export function getClaimsBarometer(minCellSize = 5): {
  totalClaims: number;
  minCellThreshold: number;
  byHazard: Array<{ label: string; count: number }>;
  byVerdict: Array<{ label: string; count: number }>;
  byKab: Array<{ label: string; count: number }>;
  hasSimulationData: boolean;
} {
  const db = ensureDatabaseReady();
  const rows = db
    .prepare("SELECT hazard_type, verdict, kab_name, is_simulation FROM claim_barometer")
    .all() as Array<{ hazard_type: string; verdict: string; kab_name: string; is_simulation: number }>;

  const aggregateWithThreshold = (keys: string[]) => {
    const counts = new Map<string, number>();
    for (const k of keys) counts.set(k, (counts.get(k) || 0) + 1);
    const out: Array<{ label: string; count: number }> = [];
    let otherCount = 0;
    for (const [label, count] of counts.entries()) {
      if (count < minCellSize) {
        otherCount += count;
      } else {
        out.push({ label, count });
      }
    }
    out.sort((a, b) => b.count - a.count);
    if (otherCount > 0) {
      out.push({ label: `Lainnya (<${minCellSize} klaim)`, count: otherCount });
    }
    return out;
  };

  return {
    totalClaims: rows.length,
    minCellThreshold: minCellSize,
    byHazard: aggregateWithThreshold(rows.map((r) => r.hazard_type)),
    byVerdict: aggregateWithThreshold(rows.map((r) => r.verdict)),
    byKab: aggregateWithThreshold(rows.map((r) => r.kab_name)),
    hasSimulationData: rows.some((r) => r.is_simulation === 1),
  };
}
