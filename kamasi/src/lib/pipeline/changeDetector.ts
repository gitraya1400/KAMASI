import crypto from "node:crypto";
import { ensureDatabaseReady, parseJsonField, type DbExecutor } from "@/lib/db";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import { extractRecommendationActions } from "@/lib/siagaops/extractor";
import { statusTextFromLevel } from "@/lib/siagaops/status";
import { getTauMenit } from "@/lib/ops/tau";
import { writeAudit } from "@/lib/ops/audit";
import type { AffectedArea } from "@/lib/ops/queue";

export interface AlertEventInput {
  sourceType: "VEN" | "VONA" | "LEVEL_CHANGE" | "QUAKE" | "GROUNDMOVE" | "SIMULATED";
  sourceId: string;
  volcanoCode?: string | null;
  kabName?: string | null;
  /** kode kecamatan eksplisit (mis. dari gerakan tanah); bila kosong diturunkan dari zona/kabupaten */
  kecCodes?: string[];
  /** nama kecamatan dari sumber (gerakan tanah); dicocokkan ke kode bila kecCodes kosong */
  kecName?: string | null;
  /** nama provinsi dari sumber (gerakan tanah), untuk membedakan kab/kota bernama sama */
  provName?: string | null;
  /** episenter gempa; wilayah terdampak = kecamatan dalam radiusGempaKm(magnitudo) */
  episenter?: { lat: number; lon: number; magnitude: number | null } | null;
  title: string;
  summary: string;
  officialText?: string | null;
  statusLevel?: number | null;
  shareUrl?: string | null;
  officialNumber?: string | null;
  isSimulation?: boolean;
}

const SYSTEM_ACTOR = { email: "system@siagaops.local", role: "system" };

type Hazard = "VOLCANO" | "GROUNDMOVE" | "QUAKE";

/** "Kab. Agam", "KABUPATEN AGAM", "Agam" → "AGAM"; "Kota Padang" tetap "KOTA PADANG". */
function normKab(name: string): string {
  return name.trim().toUpperCase().replace(/^(KABUPATEN|KAB\.?)\s+/, "").replace(/\s+/g, " ");
}

/**
 * Radius wilayah terdampak gempa menurut magnitudo (km), diukur dari episenter ke pusat penduduk kecamatan.
 * Aturan operasional tim (SIMULASI), bukan model guncangan: ShakeMap/MMI belum dipakai. Petugas tetap
 * membaca kajian resmi PVMBG pada lembar.
 */
export function radiusGempaKm(magnitude: number | null | undefined): number {
  const m = typeof magnitude === "number" && Number.isFinite(magnitude) ? magnitude : 5;
  if (m >= 7) return 150;
  if (m >= 6) return 100;
  if (m >= 5) return 50;
  return 25;
}

/**
 * Batas umur kejadian (jam) agar riwayat lama yang baru pertama kali terambil tidak menjadi lembar baru.
 * Tanpa ini, polling live pertama (12 Des 2026) mengubah 4 laporan gerakan tanah Sep–Okt 2026 menjadi
 * lembar dengan T0 hari ini. Angka = konvensi tim: VEN terbit dalam jam, kajian gempa dalam hari,
 * laporan penyelidikan gerakan tanah bisa terbit 1–2 minggu setelah kejadian.
 */
export const BATAS_UMUR_KEJADIAN_JAM: Partial<Record<AlertEventInput["sourceType"], number>> = {
  VEN: 48,
  QUAKE: 7 * 24,
  GROUNDMOVE: 14 * 24,
};

/** true bila waktu kejadian diketahui dan lebih tua dari batas umur untuk jenis sumbernya. */
export function kejadianTerlaluLama(
  sourceType: AlertEventInput["sourceType"],
  kejadianAt: string | null | undefined,
  nowMs = Date.now()
): boolean {
  const batasJam = BATAS_UMUR_KEJADIAN_JAM[sourceType];
  if (!batasJam || !kejadianAt) return false;
  const t = Date.parse(kejadianAt);
  return Number.isFinite(t) && nowMs - t > batasJam * 3_600_000;
}

function hazardOf(sourceType: AlertEventInput["sourceType"]): Hazard {
  if (sourceType === "GROUNDMOVE") return "GROUNDMOVE";
  if (sourceType === "QUAKE") return "QUAKE";
  return "VOLCANO";
}

/**
 * Pemetaan wilayah (diuji lewat M2): gunung api → kecamatan yang berada di zona KRB gunung tsb;
 * gerakan tanah/gempa → kecamatan yang disebut, atau seluruh kecamatan di kabupaten yang disebut.
 */
export async function deriveAffectedAreas(
  db: DbExecutor,
  hazard: Hazard,
  volcanoCode: string | null,
  kabName: string | null,
  kecCodes: string[] = [],
  kecName: string | null = null,
  extra: { provName?: string | null; episenter?: AlertEventInput["episenter"] } = {}
): Promise<AffectedArea[]> {
  type Row = { kec_code: string; kec_name: string; kab_code: string; kab_name: string };
  let rows: Row[] = [];
  if (kecCodes.length > 0) {
    rows = await db.query("SELECT kec_code, kec_name, kab_code, kab_name FROM wilayah_paparan WHERE kec_code = ANY($1::text[])", [kecCodes]);
  } else if (hazard === "VOLCANO" && volcanoCode) {
    rows = await db.query(
      `SELECT kec_code, kec_name, kab_code, kab_name FROM wilayah_paparan
        WHERE volcano_code = $1 AND (pop_krb_iii + pop_krb_ii + pop_krb_i) > 0 ORDER BY kec_code`,
      [volcanoCode]
    );
  } else if (hazard === "QUAKE" && extra.episenter) {
    const { lat, lon, magnitude } = extra.episenter;
    rows = await db.query(
      `SELECT kec_code, kec_name, kab_code, kab_name FROM wilayah_paparan
        WHERE ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
        ORDER BY kec_code`,
      [lon, lat, radiusGempaKm(magnitude) * 1000]
    );
  } else if (kabName) {
    // Nama kab/kota disamakan seperti normKab: tanpa awalan "Kabupaten"/"Kab.", huruf besar
    const cari = (prov: string | null) =>
      db.query<Row>(
        `SELECT w.kec_code, w.kec_name, w.kab_code, w.kab_name
           FROM wilayah_paparan w
           LEFT JOIN admin_areas k ON k.code = w.kab_code
           LEFT JOIN admin_areas p ON p.code = k.parent_code
          WHERE regexp_replace(regexp_replace(upper(trim(w.kab_name)), '^(KABUPATEN|KAB\\.?)\\s+', ''), '\\s+', ' ', 'g') = $1
            AND ($2::text IS NULL OR upper(p.name) = upper($2))
          ORDER BY w.kec_code`,
        [normKab(kabName), prov]
      );
    const prov = extra.provName?.trim() || null;
    rows = await cari(prov);
    // Ejaan provinsi MAGMA bisa berbeda dari BPS (mis. "DI Yogyakarta"); ulangi tanpa saringan provinsi
    if (rows.length === 0 && prov) rows = await cari(null);
    if (kecName) {
      const kecTarget = kecName.trim().toUpperCase();
      const exact = rows.filter((r) => r.kec_name.toUpperCase() === kecTarget);
      if (exact.length > 0) rows = exact;
    }
  }

  const byKab = new Map<string, AffectedArea>();
  for (const r of rows) {
    const area = byKab.get(r.kab_code) ?? { kab_code: r.kab_code, kab_name: r.kab_name, kec_codes: [] };
    area.kec_codes.push(r.kec_code);
    byKab.set(r.kab_code, area);
  }
  return [...byKab.values()];
}

/** Meneruskan lembar ke kontak jenjang 1 yang bertanggung jawab atas wilayah & bahaya tersebut (F2). */
async function dispatchLembar(
  db: DbExecutor,
  lembarId: string,
  hazard: Hazard,
  areas: AffectedArea[],
  t0: string,
  isSimulation: boolean
): Promise<number> {
  const kabCodes = areas.map((a) => a.kab_code);
  if (kabCodes.length === 0) return 0;
  const affectedKec = new Set(areas.flatMap((a) => a.kec_codes));

  const contacts = await db.query<{
    id: string;
    kab_code: string;
    kab_name: string;
    kec_code: string | null;
    kec_name: string | null;
    hazard_scope: unknown;
    is_simulation: boolean;
  }>(
    `SELECT id, kab_code, kab_name, kec_code, kec_name, hazard_scope, is_simulation
       FROM kontak_daerah
      WHERE active = TRUE AND escalation_level = 1 AND kab_code = ANY($1::text[])`,
    [kabCodes]
  );

  let created = 0;
  for (const c of contacts) {
    if (!parseJsonField<string[]>(c.hazard_scope, []).includes(hazard)) continue;
    if (c.kec_code && !affectedKec.has(c.kec_code)) continue;
    const tau = await getTauMenit(db, hazard, c.kab_code);
    const id = `dsp-${crypto.randomBytes(5).toString("hex")}`;
    const n = await db.execute(
      `INSERT INTO pengiriman_konfirmasi (
         id, lembar_id, kontak_id, kab_code, kab_name, kec_code, kec_name,
         t0_at, sent_at, status, tau_menit, is_simulation, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), 'terkirim', $9, $10, NOW())
       ON CONFLICT (lembar_id, kontak_id) DO NOTHING`,
      [id, lembarId, c.id, c.kab_code, c.kab_name, c.kec_code, c.kec_name, t0, tau, isSimulation || c.is_simulation]
    );
    created += n;
  }
  return created;
}

export async function recordAndDispatchAlert(input: AlertEventInput): Promise<{
  created: boolean;
  eventId: string;
  lembarId: string | null;
  dispatchesCreated: number;
}> {
  const db = await ensureDatabaseReady();

  const existing = await db.queryOne<{ id: string }>(
    "SELECT id FROM alert_events WHERE source_type = $1 AND source_id = $2",
    [input.sourceType, input.sourceId]
  );
  if (existing) return { created: false, eventId: existing.id, lembarId: null, dispatchesCreated: 0 };

  const eventId = `evt-${crypto.randomBytes(6).toString("hex")}`;
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO alert_events (id, source_type, source_id, volcano_code, kab_name, title, summary, share_url, is_simulation, detected_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [eventId, input.sourceType, input.sourceId, input.volcanoCode ?? null, input.kabName ?? null, input.title, input.summary,
      input.shareUrl ?? null, Boolean(input.isSimulation), now]
  );

  const hazard = hazardOf(input.sourceType);
  const officialText = (input.officialText || "").trim();
  let level = input.statusLevel ?? null;
  if (hazard === "VOLCANO" && level === null && input.volcanoCode) {
    const v = await db.queryOne<{ status_level: number }>("SELECT status_level FROM volcanoes WHERE code = $1", [input.volcanoCode]);
    level = v?.status_level ?? null;
  }
  // Tanpa teks rekomendasi resmi tidak ada lembar (guide 7.2 aturan 3). VONA untuk penerbangan, bukan untuk pemda.
  const eligible =
    officialText.length > 0 && input.sourceType !== "VONA" && (hazard !== "VOLCANO" || (level ?? 2) >= 2);

  let lembarId: string | null = null;
  let dispatchesCreated = 0;

  if (eligible) {
    const areas = await deriveAffectedAreas(db, hazard, input.volcanoCode ?? null, input.kabName ?? null, input.kecCodes, input.kecName ?? null, {
      provName: input.provName ?? null,
      episenter: input.episenter ?? null,
    });
    const ext = extractRecommendationActions(officialText, level, hazard);
    lembarId = `lmb-${crypto.randomBytes(4).toString("hex")}`;
    const statusLabel = hazard === "VOLCANO" ? statusTextFromLevel(level ?? 2) : hazard === "GROUNDMOVE" ? "Rekomendasi gerakan tanah" : "Kajian gempa";
    const sourceType = input.sourceType === "SIMULATED" ? "SIMULASI" : input.sourceType === "LEVEL_CHANGE" ? "VAR" : input.sourceType;

    await db.withTransaction(async (tx) => {
      // Rekomendasi terbaru untuk gunung yang sama menggantikan lembar sebelumnya
      if (hazard === "VOLCANO" && input.volcanoCode) {
        await tx.execute(
          `UPDATE lembar_rekomendasi SET is_active = FALSE, berlaku_sampai = $2
            WHERE is_active = TRUE AND hazard_type = 'VOLCANO' AND volcano_code = $1`,
          [input.volcanoCode, now]
        );
      }
      await tx.execute(
        `INSERT INTO lembar_rekomendasi (
           id, source_type, source_id, hazard_type, volcano_code, title, status_label, status_level,
           official_text, official_number, official_share_url, extracted_actions, affected_areas,
           t0_issued_at, berlaku_sampai, is_active, is_simulation
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb, $14, NULL, TRUE, $15)`,
        [lembarId, sourceType, input.sourceId, hazard, input.volcanoCode ?? null, input.title, statusLabel, level,
          officialText, input.officialNumber ?? null, input.shareUrl ?? null, JSON.stringify(ext.actions), JSON.stringify(areas),
          now, Boolean(input.isSimulation)]
      );
      dispatchesCreated = await dispatchLembar(tx, lembarId!, hazard, areas, now, Boolean(input.isSimulation));
      await writeAudit(tx, SYSTEM_ACTOR, "LEMBAR_TERBIT", "lembar_rekomendasi", lembarId!, null, {
        sumber: sourceType,
        wilayah: areas.map((a) => a.kab_name),
        pengiriman: dispatchesCreated,
        simulasi: Boolean(input.isSimulation),
      });
    });

    emitPipelineEvent("lembar_created", {
      lembarId,
      title: input.title,
      volcanoCode: input.volcanoCode ?? null,
      dispatchesCreated,
      isSimulation: Boolean(input.isSimulation),
    });
  }

  emitPipelineEvent("new_alert", {
    eventId,
    lembarId,
    sourceType: input.sourceType,
    volcanoCode: input.volcanoCode ?? null,
    title: input.title,
    isSimulation: Boolean(input.isSimulation),
    dispatchesCreated,
  });

  return { created: true, eventId, lembarId, dispatchesCreated };
}

export async function recordVolcanoLevelChanges(
  previousLevels: Map<string, number>,
  nextVolcanoes: Array<{
    code: string;
    name: string;
    statusLevel: number;
    statusText: string;
    sinceDate: string | null;
    kab: string | null;
  }>
): Promise<number> {
  const db = await ensureDatabaseReady();
  const now = new Date().toISOString();
  let changes = 0;

  for (const v of nextVolcanoes) {
    const prev = previousLevels.get(v.code);
    if (prev === undefined || prev === v.statusLevel) continue;
    changes += 1;
    await db.execute(
      `INSERT INTO volcano_status_history (volcano_code, old_level, new_level, status_text, since_date, detected_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [v.code, prev, v.statusLevel, v.statusText, v.sinceDate, now]
    );
    const latestVar = await db.queryOne<{ noticenumber: string; rekomendasi: string | null; share_url: string | null }>(
      "SELECT noticenumber, rekomendasi, share_url FROM var_reports WHERE volcano_code = $1 ORDER BY tanggal DESC LIMIT 1",
      [v.code]
    );
    await recordAndDispatchAlert({
      sourceType: "LEVEL_CHANGE",
      sourceId: `${v.code}-${v.statusLevel}-${v.sinceDate || now.slice(0, 10)}`,
      volcanoCode: v.code,
      kabName: v.kab,
      statusLevel: v.statusLevel,
      title: `G. ${v.name}: ${statusTextFromLevel(prev)} → ${statusTextFromLevel(v.statusLevel)}`,
      summary: `Tingkat aktivitas G. ${v.name} di MAGMA berubah dari ${statusTextFromLevel(prev)} menjadi ${statusTextFromLevel(v.statusLevel)}.`,
      officialText: latestVar?.rekomendasi ?? null,
      officialNumber: latestVar?.noticenumber ?? null,
      shareUrl: latestVar?.share_url ?? null,
      isSimulation: false,
    });
  }
  return changes;
}

/** Simulasi kejadian untuk demo (ESDM/Admin). Teks resmi diambil dari VAR terbaru bila tidak diberikan. */
export async function triggerSimulatedLembarDispatch(params: {
  volcanoCode: string;
  statusLevel: number;
  title: string;
  officialText?: string | null;
}): Promise<{ eventId: string; lembarId: string | null; dispatchesCreated: number }> {
  const db = await ensureDatabaseReady();
  const latestVar = await db.queryOne<{ noticenumber: string; rekomendasi: string | null; share_url: string | null }>(
    "SELECT noticenumber, rekomendasi, share_url FROM var_reports WHERE volcano_code = $1 ORDER BY tanggal DESC LIMIT 1",
    [params.volcanoCode]
  );
  const text = params.officialText?.trim() || latestVar?.rekomendasi || "";
  const res = await recordAndDispatchAlert({
    sourceType: "SIMULATED",
    sourceId: `sim-${Date.now()}`,
    volcanoCode: params.volcanoCode,
    statusLevel: params.statusLevel,
    title: `[SIMULASI] ${params.title}`,
    summary: text.slice(0, 220),
    officialText: text,
    officialNumber: latestVar?.noticenumber ?? null,
    shareUrl: latestVar?.share_url ?? null,
    isSimulation: true,
  });
  return { eventId: res.eventId, lembarId: res.lembarId, dispatchesCreated: res.dispatchesCreated };
}
