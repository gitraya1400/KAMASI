import { ensureDatabaseReady, type DbExecutor } from "@/lib/db";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import { loadOpsBoard, type OpsBoard } from "@/lib/ops/queue";
import { REMINDER_AT } from "@/lib/ops/tau";
import { writeAudit } from "@/lib/ops/audit";
import { BASE_PARAMS, lateness } from "@/lib/siagaops/score";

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

    const tierByKey = new Map(board.items.map((i) => [i.key, i]));
    const pending = await db.query<{
      id: string;
      lembar_id: string;
      kec_code: string | null;
      kec_name: string | null;
      status: string;
      t0_at: string;
      tau_menit: number;
      pengingat_at: string | null;
      escalated_at: string | null;
    }>(
      `SELECT p.id, p.lembar_id, p.kec_code, p.kec_name, p.status, p.t0_at, p.tau_menit, p.pengingat_at, p.escalated_at
         FROM pengiriman_konfirmasi p
         JOIN lembar_rekomendasi l ON l.id = p.lembar_id AND l.is_active = TRUE
        WHERE p.t2_action_at IS NULL AND p.t3_completed_at IS NULL`
    );

    for (const d of pending) {
      const item = tierByKey.get(`${d.lembar_id}:${d.kec_code}`);
      const tier = item?.tier ?? "rendah";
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
            kecamatan: d.kec_name,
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
            kecamatan: d.kec_name,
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
