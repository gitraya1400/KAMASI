import { ensureDatabaseReady, type DbExecutor } from "@/lib/db";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import { loadOpsBoard, type OpsBoard, type QueueItem } from "@/lib/ops/queue";
import { REMINDER_AT } from "@/lib/ops/tau";
import { writeAudit } from "@/lib/ops/audit";
import { BASE_PARAMS, lateness, TIER_RANK, type Tier } from "@/lib/siagaops/score";

declare global {
  var __siagaLastScoreSnapshotAt: number | undefined;
  var __siagaSweepRunning: boolean | undefined;
}

const SYSTEM_ACTOR = { email: "system@siagaops.local", role: "system" };
const SNAPSHOT_EVERY_MS = 10 * 60_000;

export async function persistScoreSnapshot(db: DbExecutor, board: OpsBoard): Promise<number> {
  for (const it of board.items) {
    await db.execute(
      `INSERT INTO skor_snapshot (lembar_id, kec_code, pintu, x_paparan, r_norm, r_tingkat, l_keterlambatan, v_ada, skala_sk, jangkar, dihitung_at)
       VALUES ($1, $2, 1, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10)`,
      [
        it.lembarId,
        it.kecCode,
        it.exposure.x,
        it.r,
        it.tier,
        it.L,
        it.v,
        JSON.stringify({ krb: BASE_PARAMS.sKrb, kelas: BASE_PARAMS.sKelas }),
        JSON.stringify({ ...BASE_PARAMS.anchors, ambang: BASE_PARAMS.thresholds }),
        board.generatedAt,
      ]
    );
  }
  return board.items.length;
}

/**
 * Tingkat prioritas untuk satu pengiriman. Pengiriman kecamatan memakai tingkat kecamatan itu; pengiriman
 * tingkat kabupaten (kec_code kosong) memakai tingkat tertinggi di antara kecamatan terdampak di kabupatennya,
 * agar pengingat mengikuti ambang yang paling ketat. Tanpa kartu antrean: "rendah".
 */
export function tingkatPengiriman(
  items: Pick<QueueItem, "lembarId" | "kecCode" | "kabCode" | "tier">[],
  d: { lembar_id: string; kec_code: string | null; kab_code: string }
): Tier {
  let tier: Tier | null = null;
  for (const it of items) {
    if (it.lembarId !== d.lembar_id) continue;
    const cocok = d.kec_code ? it.kecCode === d.kec_code : it.kabCode === d.kab_code;
    if (cocok && (tier === null || TIER_RANK[it.tier] < TIER_RANK[tier])) tier = it.tier;
  }
  return tier ?? "rendah";
}

/**
 * Pengingat dan eskalasi otomatis (guide 7.5):
 * - pengingat saat L ≥ 0,25 (tingkat Tinggi) atau L ≥ 0,5 (lainnya), sekali per pengiriman;
 * - eskalasi ke kontak jenjang berikutnya saat L ≥ 1 dan belum ada T2.
 * Semua tercatat di audit log sebagai aksi sistem.
 */
export async function runEscalationSweep(): Promise<{ reminded: number; escalated: number; snapshot: number }> {
  if (globalThis.__siagaSweepRunning) return { reminded: 0, escalated: 0, snapshot: 0 };
  globalThis.__siagaSweepRunning = true;
  try {
    const db = await ensureDatabaseReady();
    const board = await loadOpsBoard(db, null);
    let reminded = 0;
    let escalated = 0;

    const pending = await db.query<{
      id: string;
      lembar_id: string;
      kec_code: string | null;
      kec_name: string | null;
      kab_code: string;
      kab_name: string;
      status: string;
      t0_at: string;
      tau_menit: number;
      pengingat_at: string | null;
      escalated_at: string | null;
    }>(
      `SELECT p.id, p.lembar_id, p.kec_code, p.kec_name, p.kab_code, p.kab_name, p.status, p.t0_at, p.tau_menit,
              p.pengingat_at, p.escalated_at
         FROM pengiriman_konfirmasi p
         JOIN lembar_rekomendasi l ON l.id = p.lembar_id AND l.is_active = TRUE
        WHERE p.t2_action_at IS NULL AND p.t3_completed_at IS NULL`
    );

    for (const d of pending) {
      const tier = tingkatPengiriman(board.items, d);
      const wilayah = d.kec_name ?? d.kab_name;
      const L = lateness(d.t0_at, null, d.tau_menit);

      const reminderFrac = tier === "tinggi" ? REMINDER_AT.tinggi : REMINDER_AT.lainnya;
      if (!d.pengingat_at && L >= reminderFrac) {
        const n = await db.execute(
          `UPDATE pengiriman_konfirmasi SET pengingat_at = NOW(), updated_at = NOW()
            WHERE id = $1 AND pengingat_at IS NULL AND t2_action_at IS NULL`,
          [d.id]
        );
        if (n > 0) {
          reminded++;
          await writeAudit(db, SYSTEM_ACTOR, "PENGINGAT_OTOMATIS", "pengiriman_konfirmasi", d.id, null, {
            wilayah,
            tingkat: tier,
            L: Number(L.toFixed(2)),
          });
        }
      }

      if (!d.escalated_at && L >= 1) {
        const n = await db.execute(
          `UPDATE pengiriman_konfirmasi p
              SET status = 'eskalasi', escalated_at = NOW(), updated_at = NOW(),
                  eskalasi_ke_kontak_id = (SELECT k.eskalasi_ke_id FROM kontak_daerah k WHERE k.id = p.kontak_id)
            WHERE p.id = $1 AND p.escalated_at IS NULL AND p.t2_action_at IS NULL`,
          [d.id]
        );
        if (n > 0) {
          escalated++;
          await writeAudit(db, SYSTEM_ACTOR, "ESKALASI_OTOMATIS", "pengiriman_konfirmasi", d.id, { status: d.status }, {
            status: "eskalasi",
            wilayah,
            tau_menit: d.tau_menit,
          });
        }
      }
    }

    if (reminded + escalated > 0) {
      emitPipelineEvent("konfirmasi_updated", { reminded, escalated, by: "sistem" });
    }

    let snapshot = 0;
    const last = globalThis.__siagaLastScoreSnapshotAt ?? 0;
    if (Date.now() - last >= SNAPSHOT_EVERY_MS) {
      snapshot = await persistScoreSnapshot(db, board);
      globalThis.__siagaLastScoreSnapshotAt = Date.now();
    }

    return { reminded, escalated, snapshot };
  } finally {
    globalThis.__siagaSweepRunning = false;
  }
}
