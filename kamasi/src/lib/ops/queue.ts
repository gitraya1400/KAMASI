import type { DbExecutor } from "@/lib/db";
import { parseJsonField } from "@/lib/db";
import {
  BASE_PARAMS,
  exposureX,
  lateness,
  normTetap,
  pintu,
  tierOf,
  TIER_RANK,
  type ExposureResult,
  type HazardType,
  type SensitivityUnit,
  type Tier,
} from "@/lib/siagaops/score";
import { FALLBACK_TAU_MENIT } from "@/lib/ops/tau";

export type Stage = "T0" | "T1" | "T2" | "T3";

export interface AffectedArea {
  kab_code: string;
  kab_name: string;
  kec_codes: string[];
}

export interface LembarSummary {
  id: string;
  title: string;
  hazardType: HazardType;
  volcanoCode: string | null;
  statusLabel: string;
  statusLevel: number | null;
  t0: string;
  berlakuSampai: string | null;
  sourceType: string;
  officialNumber: string | null;
  shareUrl: string | null;
  isSimulation: boolean;
  areas: AffectedArea[];
}

export interface DispatchView {
  id: string;
  stage: Stage;
  status: string;
  t0: string;
  t1: string | null;
  t2: string | null;
  t3: string | null;
  t2Note: string | null;
  t3Note: string | null;
  kendala: string | null;
  pengingatAt: string | null;
  escalatedAt: string | null;
  eskalasiKe: string | null;
  penanggungJawab: string | null;
  kontakJabatan: string;
  kontakInstansi: string;
  tauMenit: number;
}

export interface QueueItem {
  key: string;
  lembarId: string;
  lembarTitle: string;
  hazard: HazardType;
  statusLabel: string;
  kecCode: string;
  kecName: string;
  kabCode: string;
  kabName: string;
  lat: number;
  lon: number;
  popTotal: number;
  exposure: ExposureResult;
  isEstimate: boolean;
  r: number;
  tier: Tier;
  L: number;
  tauMenit: number;
  minutesSinceT0: number;
  stage: Stage;
  overdue: boolean;
  dispatch: DispatchView | null;
  v: boolean;
  vCount: number;
}

export interface KecPoint {
  kecCode: string;
  kecName: string;
  kabCode: string;
  kabName: string;
  lat: number;
  lon: number;
  popTotal: number;
  tier: Tier | null;
  stage: Stage | null;
  overdue: boolean;
  v: boolean;
  itemKey: string | null;
}

export interface OpsBoard {
  generatedAt: string;
  lembar: LembarSummary[];
  items: QueueItem[];
  points: KecPoint[];
  sensitivityUnits: SensitivityUnit[];
}

const STAGE_ORDER: Record<Stage, number> = { T0: 0, T1: 1, T2: 2, T3: 3 };

function stageOf(d: { t1_received_at: string | null; t2_action_at: string | null; t3_completed_at: string | null }): Stage {
  if (d.t3_completed_at) return "T3";
  if (d.t2_action_at) return "T2";
  if (d.t1_received_at) return "T1";
  return "T0";
}

function inScope(scope: string[] | null, kab: string): boolean {
  return scope === null || scope.includes(kab);
}

/**
 * Menyusun papan operasional: lembar aktif, antrean (lembar × kecamatan) terurut R lalu L,
 * dan titik kecamatan untuk peta. `scope` null = semua wilayah.
 */
/**
 * Pengiriman yang berlaku untuk satu kecamatan dalam satu lembar: kontak kecamatan itu sendiri, atau kontak
 * tingkat kabupaten (kec_code kosong) di kabupaten yang sama. Kontak SIMULASI nasional dibuat per kabupaten,
 * jadi satu pengiriman kabupaten mencakup semua kecamatan terdampak di kabupaten itu.
 */
export function pengirimanBerlaku<T extends { lembar_id: string; kec_code: string | null; kab_code: string }>(
  rows: T[],
  lembarId: string,
  kecCode: string,
  kabCode: string
): T[] {
  return rows.filter(
    (d) => d.lembar_id === lembarId && (d.kec_code === kecCode || (d.kec_code === null && d.kab_code === kabCode))
  );
}

export async function loadOpsBoard(db: DbExecutor, scope: string[] | null, nowMs = Date.now()): Promise<OpsBoard> {
  const [lembarRows, kecRows, dispatchRows, reportRows] = await Promise.all([
    db.query<{
      id: string;
      title: string;
      hazard_type: HazardType;
      volcano_code: string | null;
      status_label: string;
      status_level: number | null;
      t0_issued_at: string;
      berlaku_sampai: string | null;
      source_type: string;
      official_number: string | null;
      official_share_url: string | null;
      is_active: boolean;
      is_simulation: boolean;
      affected_areas: unknown;
    }>(
      `SELECT id, title, hazard_type, volcano_code, status_label, status_level, t0_issued_at, berlaku_sampai,
              source_type, official_number, official_share_url, is_active, is_simulation, affected_areas
         FROM lembar_rekomendasi WHERE is_active = TRUE ORDER BY t0_issued_at DESC`
    ),
    db.query<{
      kec_code: string;
      kec_name: string;
      kab_code: string;
      kab_name: string;
      volcano_code: string | null;
      lat: number;
      lon: number;
      pop_total: number;
      pop_krb_iii: number;
      pop_krb_ii: number;
      pop_krb_i: number;
      is_estimate: boolean;
    }>(
      `SELECT kec_code, kec_name, kab_code, kab_name, volcano_code, lat, lon, pop_total,
              pop_krb_iii, pop_krb_ii, pop_krb_i, is_estimate
         FROM wilayah_paparan ORDER BY kec_code`
    ),
    db.query<{
      id: string;
      lembar_id: string;
      kec_code: string | null;
      kab_code: string;
      status: string;
      t0_at: string;
      t1_received_at: string | null;
      t2_action_at: string | null;
      t3_completed_at: string | null;
      t2_action_note: string | null;
      t3_completion_note: string | null;
      kendala_note: string | null;
      pengingat_at: string | null;
      escalated_at: string | null;
      penanggung_jawab: string | null;
      tau_menit: number;
      jabatan: string;
      instansi: string;
      eskalasi_jabatan: string | null;
    }>(
      `SELECT p.id, p.lembar_id, p.kec_code, p.kab_code, p.status, p.t0_at, p.t1_received_at, p.t2_action_at,
              p.t3_completed_at, p.t2_action_note, p.t3_completion_note, p.kendala_note, p.pengingat_at,
              p.escalated_at, p.penanggung_jawab, p.tau_menit, k.jabatan, k.instansi, e.jabatan AS eskalasi_jabatan
         FROM pengiriman_konfirmasi p
         JOIN kontak_daerah k ON k.id = p.kontak_id
         JOIN lembar_rekomendasi l ON l.id = p.lembar_id AND l.is_active = TRUE
         LEFT JOIN kontak_daerah e ON e.id = p.eskalasi_ke_kontak_id`
    ),
    db.query<{ kec_code: string | null; lembar_id: string | null; created_at: string }>(
      `SELECT kec_code, lembar_id, created_at FROM laporan_lapangan
        WHERE status_teknis = 'terverifikasi' OR status_kebutuhan = 'terverifikasi'`
    ),
  ]);

  const kecByCode = new Map(kecRows.map((k) => [k.kec_code, k]));

  const lembar: LembarSummary[] = lembarRows.map((l) => ({
    id: l.id,
    title: l.title,
    hazardType: l.hazard_type,
    volcanoCode: l.volcano_code,
    statusLabel: l.status_label,
    statusLevel: l.status_level,
    t0: l.t0_issued_at,
    berlakuSampai: l.berlaku_sampai,
    sourceType: l.source_type,
    officialNumber: l.official_number,
    shareUrl: l.official_share_url,
    isSimulation: l.is_simulation,
    areas: parseJsonField<AffectedArea[]>(l.affected_areas, []),
  }));

  const items: QueueItem[] = [];
  const sensitivityUnits: SensitivityUnit[] = [];

  for (const l of lembarRows) {
    const summary = lembar.find((s) => s.id === l.id)!;
    if (pintu(l, nowMs) === 0) continue;

    for (const area of summary.areas) {
      for (const kecCode of area.kec_codes) {
        const kec = kecByCode.get(kecCode);
        if (!kec) continue;

        const expInput = {
          popTotal: kec.pop_total,
          popKrbIII: kec.pop_krb_iii,
          popKrbII: kec.pop_krb_ii,
          popKrbI: kec.pop_krb_i,
          volcanoCode: kec.volcano_code,
        };
        sensitivityUnits.push({ key: `${l.id}:${kecCode}`, hazard: l.hazard_type, lembarVolcano: l.volcano_code, kec: expInput });
        if (!inScope(scope, kec.kab_code)) continue;

        const exposure = exposureX(expInput, l.hazard_type, l.volcano_code, BASE_PARAMS);
        const r = normTetap(exposure.x, BASE_PARAMS.anchors);

        // Bila satu kecamatan punya beberapa kontak, ambil yang paling tertinggal (paling hati-hati)
        const ds = pengirimanBerlaku(dispatchRows, l.id, kecCode, kec.kab_code).sort(
          (a, b) => STAGE_ORDER[stageOf(a)] - STAGE_ORDER[stageOf(b)]
        );
        const d = ds[0];

        const tauMenit = d?.tau_menit ?? FALLBACK_TAU_MENIT;
        const t0 = d?.t0_at ?? l.t0_issued_at;
        const L = lateness(t0, d?.t2_action_at ?? null, tauMenit, nowMs);
        const stage = d ? stageOf(d) : "T0";
        const vReports = reportRows.filter(
          (rep) => rep.kec_code === kecCode && (rep.lembar_id === l.id || new Date(rep.created_at).getTime() >= new Date(l.t0_issued_at).getTime())
        );

        items.push({
          key: `${l.id}:${kecCode}`,
          lembarId: l.id,
          lembarTitle: l.title,
          hazard: l.hazard_type,
          statusLabel: l.status_label,
          kecCode,
          kecName: kec.kec_name,
          kabCode: kec.kab_code,
          kabName: kec.kab_name,
          lat: kec.lat,
          lon: kec.lon,
          popTotal: kec.pop_total,
          exposure,
          isEstimate: kec.is_estimate,
          r,
          tier: tierOf(r, BASE_PARAMS.thresholds),
          L,
          tauMenit,
          minutesSinceT0: Math.max(0, Math.round((nowMs - new Date(t0).getTime()) / 60_000)),
          stage,
          overdue: !d?.t2_action_at && L >= 1,
          dispatch: d
            ? {
                id: d.id,
                stage,
                status: d.status,
                t0: d.t0_at,
                t1: d.t1_received_at,
                t2: d.t2_action_at,
                t3: d.t3_completed_at,
                t2Note: d.t2_action_note,
                t3Note: d.t3_completion_note,
                kendala: d.kendala_note,
                pengingatAt: d.pengingat_at,
                escalatedAt: d.escalated_at,
                eskalasiKe: d.eskalasi_jabatan,
                penanggungJawab: d.penanggung_jawab,
                kontakJabatan: d.jabatan,
                kontakInstansi: d.instansi,
                tauMenit: d.tau_menit,
              }
            : null,
          v: vReports.length > 0,
          vCount: vReports.length,
        });
      }
    }
  }

  items.sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || b.L - a.L || b.exposure.x - a.exposure.x);

  // Titik peta: Pemda = semua kecamatan di wilayah kerjanya; ESDM (seluruh Indonesia, >7.000 kecamatan) =
  // hanya kecamatan yang ada di antrean atau terdampak lembar aktif, agar peta dan respons tetap ringan.
  const itemsByKec = new Map<string, QueueItem[]>();
  for (const it of items) {
    const arr = itemsByKec.get(it.kecCode) ?? [];
    arr.push(it);
    itemsByKec.set(it.kecCode, arr);
  }
  const kecLembar = new Set(lembar.flatMap((l) => l.areas.flatMap((a) => a.kec_codes)));
  const points: KecPoint[] = kecRows
    .filter((k) => inScope(scope, k.kab_code) && (scope !== null || itemsByKec.has(k.kec_code) || kecLembar.has(k.kec_code)))
    .map((k) => {
      const mine = itemsByKec.get(k.kec_code) ?? [];
      const top = mine[0] ?? null; // items sudah terurut
      return {
        kecCode: k.kec_code,
        kecName: k.kec_name,
        kabCode: k.kab_code,
        kabName: k.kab_name,
        lat: k.lat,
        lon: k.lon,
        popTotal: k.pop_total,
        tier: top?.tier ?? null,
        stage: top?.stage ?? null,
        overdue: mine.some((m) => m.overdue),
        v: mine.some((m) => m.v),
        itemKey: top?.key ?? null,
      };
    });

  const visibleLembar = lembar.filter((l) => l.areas.some((a) => inScope(scope, a.kab_code)));

  return { generatedAt: new Date(nowMs).toISOString(), lembar: visibleLembar, items, points, sensitivityUnits };
}
