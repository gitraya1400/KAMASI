import type { DbExecutor } from "@/lib/db";
import { parseJsonField } from "@/lib/db";
import { loadOpsBoard, type QueueItem, type Stage } from "@/lib/ops/queue";
import { kabFilter } from "@/lib/ops/scope";
import { median, percentile } from "@/lib/siagaops/stats";
import { runSensitivity, type SensitivityRow, type Tier } from "@/lib/siagaops/score";

/**
 * Dasbor waktu komunikasi (guide F6, 11.6 halaman 4) dan antrean verifikasi laporan (F3).
 * Baris diambil dari antrean yang sama dengan Peta agar tingkat, L, dan status terlambat konsisten.
 */

export interface DasborRow {
  key: string;
  lembarId: string;
  lembarTitle: string;
  hazard: string;
  statusLabel: string;
  kecName: string;
  kabCode: string;
  kabName: string;
  tier: Tier;
  stage: Stage;
  hasContact: boolean;
  kontak: string | null;
  t0: string;
  /** menit sejak T0 untuk tiap tahap; null bila belum tercapai */
  d1: number | null;
  d2: number | null;
  d3: number | null;
  minutesSinceT0: number;
  tauMenit: number;
  L: number;
  overdue: boolean;
  /** T2 tercapai tetapi melewati τ */
  lateDone: boolean;
  escalated: boolean;
  eskalasiKe: string | null;
  kendala: string | null;
  v: boolean;
}

export interface KabSummary {
  kabCode: string;
  kabName: string;
  total: number;
  stages: Record<Stage, number>;
  noContact: number;
  overdue: number;
  medianD2: number | null;
  rows: DasborRow[];
}

export interface DurationStat {
  n: number;
  median: number | null;
  p90: number | null;
}

export interface ReportRow {
  id: string;
  reporterName: string;
  lembarTitle: string | null;
  kabCode: string;
  kabName: string;
  kecName: string;
  hazard: string;
  summary: string;
  needs: string[];
  urgency: "rendah" | "sedang" | "tinggi";
  hasPhoto: boolean;
  createdAt: string;
  teknis: { status: string; oleh: string | null; at: string | null; catatan: string | null };
  kebutuhan: { status: string; oleh: string | null; at: string | null; catatan: string | null };
  isSimulation: boolean;
}

export interface DasborData {
  generatedAt: string;
  totals: { wilayah: number; tanpaKontak: number; terlambat: number; eskalasi: number; selesai: number; dalamTau: number; denganT2: number };
  durations: { t1: DurationStat; t2: DurationStat; t3: DurationStat };
  byKab: KabSummary[];
  ranking: { cepat: DasborRow[]; selesai: DasborRow[]; terlambat: DasborRow[] };
  magmaLag: DurationStat & { sumber: string };
  reports: ReportRow[];
  sensitivity: SensitivityRow[] | null;
}

function minutes(a: string | null | undefined, b: string | null | undefined): number | null {
  if (!a || !b) return null;
  return Math.max(0, (new Date(b).getTime() - new Date(a).getTime()) / 60_000);
}

function stat(values: Array<number | null>): DurationStat {
  const v = values.filter((x): x is number => x !== null);
  return { n: v.length, median: median(v), p90: percentile(v, 90) };
}

function toRow(it: QueueItem, nowMs: number): DasborRow {
  const d = it.dispatch;
  const d2 = minutes(d?.t0, d?.t2);
  return {
    key: it.key,
    lembarId: it.lembarId,
    lembarTitle: it.lembarTitle,
    hazard: it.hazard,
    statusLabel: it.statusLabel,
    kecName: it.kecName,
    kabCode: it.kabCode,
    kabName: it.kabName,
    tier: it.tier,
    stage: it.stage,
    hasContact: Boolean(d),
    kontak: d ? d.penanggungJawab || d.kontakJabatan : null,
    t0: d?.t0 ?? new Date(nowMs - it.minutesSinceT0 * 60_000).toISOString(),
    d1: minutes(d?.t0, d?.t1),
    d2,
    d3: minutes(d?.t0, d?.t3),
    minutesSinceT0: it.minutesSinceT0,
    tauMenit: it.tauMenit,
    L: it.L,
    overdue: it.overdue,
    lateDone: d2 !== null && d2 > it.tauMenit,
    escalated: Boolean(d?.escalatedAt),
    eskalasiKe: d?.eskalasiKe ?? null,
    kendala: d?.kendala ?? null,
    v: it.v,
  };
}

const URGENCY_RANK: Record<string, number> = { tinggi: 0, sedang: 1, rendah: 2 };

export async function loadDasbor(
  db: DbExecutor,
  scope: string[] | null,
  lane: "teknis" | "kebutuhan",
  nowMs = Date.now()
): Promise<DasborData> {
  const board = await loadOpsBoard(db, scope, nowMs);
  const rows = board.items.map((it) => toRow(it, nowMs));

  // Ringkasan per kabupaten/kota
  const kabMap = new Map<string, KabSummary>();
  for (const r of rows) {
    const k =
      kabMap.get(r.kabCode) ??
      ({ kabCode: r.kabCode, kabName: r.kabName, total: 0, stages: { T0: 0, T1: 0, T2: 0, T3: 0 }, noContact: 0, overdue: 0, medianD2: null, rows: [] } as KabSummary);
    k.total++;
    k.rows.push(r);
    if (!r.hasContact) k.noContact++;
    else k.stages[r.stage]++;
    if (r.overdue) k.overdue++;
    kabMap.set(r.kabCode, k);
  }
  const byKab = [...kabMap.values()]
    .map((k) => ({ ...k, medianD2: median(k.rows.map((r) => r.d2).filter((x): x is number => x !== null)) }))
    .sort((a, b) => b.overdue - a.overdue || a.stages.T3 / a.total - b.stages.T3 / b.total || a.kabName.localeCompare(b.kabName));

  const withContact = rows.filter((r) => r.hasContact);
  const ranking = {
    // cepat tanggap = ditindaklanjuti dalam τ; yang lewat τ masuk daftar terlambat
    cepat: withContact.filter((r) => r.d2 !== null && !r.lateDone).sort((a, b) => a.d2! - b.d2!).slice(0, 5),
    selesai: withContact.filter((r) => r.d3 !== null).sort((a, b) => a.d3! - b.d3!).slice(0, 5),
    terlambat: rows
      .filter((r) => r.overdue || r.lateDone)
      .sort((a, b) => Number(b.overdue) - Number(a.overdue) || b.minutesSinceT0 - a.minutesSinceT0)
      .slice(0, 6),
  };

  // M6: kejadian VEN → pertama tercatat polling live (batas atas jeda terbit; API tidak memuat waktu terbit)
  // Hanya kejadian yang TERJADI setelah polling live pertama: kejadian lama yang ikut terambil pada
  // polling pertama adalah tumpukan riwayat, bukan jeda terbit (12 Des: 15 VEN lama, 71–1075 menit).
  const lagRows = await db.query<{ menit: number }>(
    `WITH live AS (
       SELECT a.detected_at, v.occurred_at
         FROM alert_events a JOIN vens v ON v.id = a.source_id
        WHERE a.source_type = 'VEN' AND a.is_simulation = FALSE
          -- baris seed demo (evt-ven-*) memakai waktu seed, bukan waktu polling
          AND a.id NOT LIKE 'evt-ven-%'
     )
     SELECT EXTRACT(EPOCH FROM (detected_at - occurred_at)) / 60 AS menit
       FROM live
      WHERE detected_at >= occurred_at
        AND occurred_at >= (SELECT MIN(detected_at) FROM live)`
  );
  const lag = stat(lagRows.map((r) => Number(r.menit)));

  const reportRows = await db.query<{
    id: string;
    reporter_name: string;
    lembar_title: string | null;
    kab_code: string;
    kab_name: string;
    kec_name: string;
    hazard_type: string;
    condition_summary: string;
    needs_list: unknown;
    urgency: "rendah" | "sedang" | "tinggi";
    photo_path: string | null;
    created_at: string;
    status_teknis: string;
    teknis_oleh: string | null;
    teknis_at: string | null;
    teknis_catatan: string | null;
    status_kebutuhan: string;
    kebutuhan_oleh: string | null;
    kebutuhan_at: string | null;
    kebutuhan_catatan: string | null;
    is_simulation: boolean;
  }>(
    `SELECT r.id, r.reporter_name, l.title AS lembar_title, r.kab_code, r.kab_name, r.kec_name, r.hazard_type,
            r.condition_summary, r.needs_list, r.urgency, r.photo_path, r.created_at,
            r.status_teknis, r.teknis_oleh, r.teknis_at, r.teknis_catatan,
            r.status_kebutuhan, r.kebutuhan_oleh, r.kebutuhan_at, r.kebutuhan_catatan, r.is_simulation
       FROM laporan_lapangan r
       LEFT JOIN lembar_rekomendasi l ON l.id = r.lembar_id
      WHERE ${kabFilter("r.kab_code", 1)}
      ORDER BY r.created_at DESC
      LIMIT 200`,
    [scope]
  );
  const reports: ReportRow[] = reportRows
    .map((r) => ({
      id: r.id,
      reporterName: r.reporter_name,
      lembarTitle: r.lembar_title,
      kabCode: r.kab_code,
      kabName: r.kab_name,
      kecName: r.kec_name,
      hazard: r.hazard_type,
      summary: r.condition_summary,
      needs: parseJsonField<string[]>(r.needs_list, []),
      urgency: r.urgency,
      hasPhoto: Boolean(r.photo_path),
      createdAt: r.created_at,
      teknis: { status: r.status_teknis, oleh: r.teknis_oleh, at: r.teknis_at, catatan: r.teknis_catatan },
      kebutuhan: { status: r.status_kebutuhan, oleh: r.kebutuhan_oleh, at: r.kebutuhan_at, catatan: r.kebutuhan_catatan },
      isSimulation: r.is_simulation,
    }))
    // Yang belum diperiksa di jalur peran ini lebih dulu, lalu urgensi, lalu terbaru
    .sort(
      (a, b) =>
        Number(a[lane].status !== "belum") - Number(b[lane].status !== "belum") ||
        URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency] ||
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

  return {
    generatedAt: board.generatedAt,
    totals: {
      wilayah: rows.length,
      tanpaKontak: rows.filter((r) => !r.hasContact).length,
      terlambat: rows.filter((r) => r.overdue).length,
      eskalasi: rows.filter((r) => r.escalated && r.d2 === null).length,
      selesai: rows.filter((r) => r.stage === "T3").length,
      dalamTau: withContact.filter((r) => r.d2 !== null && !r.lateDone).length,
      denganT2: withContact.filter((r) => r.d2 !== null).length,
    },
    durations: {
      t1: stat(withContact.map((r) => r.d1)),
      t2: stat(withContact.map((r) => r.d2)),
      t3: stat(withContact.map((r) => r.d3)),
    },
    byKab,
    ranking,
    magmaLag: { ...lag, sumber: "Kejadian VEN → pertama tercatat polling SIAGA OPS (batas atas)" },
    reports,
    sensitivity: scope === null ? runSensitivity(board.sensitivityUnits) : null,
  };
}
