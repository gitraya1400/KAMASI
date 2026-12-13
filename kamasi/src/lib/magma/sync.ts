import { getServerConfig } from "@/lib/env";
import { ensureDatabaseReady } from "@/lib/db";
import { fetchMagmaPublic } from "@/lib/magma/client";
import { runPipelineJob, type PipelineJobName } from "@/lib/pipeline/jobs";

export interface DataFreshnessInfo {
  mode: "live" | "snapshot";
  fetchedAt: string;
  ageMinutes: number;
  level: "fresh" | "aging" | "stale";
  isStaleForLiveClaims: boolean;
  bannerText: string;
}

const SYNC_COOLDOWN_MS = 10_000; // Hormati batas polling >= 3 detik (dibuat 10 detik)

export async function getDataFreshness(): Promise<DataFreshnessInfo> {
  const cfg = getServerConfig();
  const db = await ensureDatabaseReady();

  const row = await db.queryOne<{ latest: string | null }>(
    "SELECT MAX(fetched_at) AS latest FROM volcanoes"
  );

  const fetchedAt = row?.latest || "2026-12-05T12:45:00+07:00";
  const parsedMs = new Date(fetchedAt).getTime();
  const ageMinutes = Number.isFinite(parsedMs)
    ? Math.max(0, Math.round((Date.now() - parsedMs) / 60_000))
    : 9999;

  if (cfg.dataMode === "snapshot") {
    return {
      mode: "snapshot",
      fetchedAt,
      ageMinutes,
      level: ageMinutes > 360 ? "stale" : "fresh",
      isStaleForLiveClaims: ageMinutes > 360,
      bannerText: "Mode Snapshot — menggunakan salinan lokal data resmi MAGMA PVMBG.",
    };
  }

  let level: "fresh" | "aging" | "stale" = "fresh";
  if (ageMinutes > 30) level = "stale";
  else if (ageMinutes > 15) level = "aging";

  return {
    mode: "live",
    fetchedAt,
    ageMinutes,
    level,
    isStaleForLiveClaims: ageMinutes > 30,
    bannerText:
      level === "stale"
        ? "Data sinkronisasi live melewati ambang 30 menit — klaim 'hari ini' tidak diberi label ✅."
        : "Mode Live — terhubung ke API MAGMA PVMBG via cache server.",
  };
}

/**
 * Sinkron manual (POST /api/sync). Menjalankan job pipeline yang sama dengan penjadwal latar, sehingga perubahan
 * level, VEN baru, dan rekomendasi VAR yang berubah tetap menjadi kejadian dan lembar. (Versi lama menulis tabel
 * langsung tanpa deteksi perubahan: kejadian yang tertarik lewat jalur ini tidak pernah menjadi lembar.)
 */
export async function runMagmaSync(scope: "quick" | "full" = "quick"): Promise<{
  ok: boolean;
  mode: "live" | "snapshot";
  synced: Record<string, number>;
  message: string;
}> {
  const cfg = getServerConfig();
  const db = await ensureDatabaseReady();

  if (cfg.dataMode !== "live") {
    return {
      ok: true,
      mode: "snapshot",
      synced: {},
      message: "DATA_MODE=snapshot aktif. Sinkronisasi ke server MAGMA tidak dijalankan.",
    };
  }

  const lastRow = await db.queryOne<{ last_attempt_at: string | null }>(
    "SELECT last_attempt_at FROM sync_state WHERE job_name = 'manual_or_cron_sync'"
  );
  if (lastRow?.last_attempt_at) {
    const diff = Date.now() - new Date(lastRow.last_attempt_at).getTime();
    if (diff < SYNC_COOLDOWN_MS) {
      return {
        ok: false,
        mode: "live",
        synced: {},
        message: "Sinkronisasi baru saja dijalankan. Tunggu minimal 10 detik sebelum menyinkronkan ulang.",
      };
    }
  }

  const now = new Date().toISOString();
  await db.execute(
    `
    INSERT INTO sync_state (job_name, last_attempt_at, status)
    VALUES ('manual_or_cron_sync', $1, 'running')
    ON CONFLICT (job_name) DO UPDATE SET
      last_attempt_at = EXCLUDED.last_attempt_at,
      status = 'running'
    `,
    [now]
  );

  // Status dulu agar perubahan level terdeteksi sebelum VEN baru diproses; berurutan agar tidak menumpuk request
  const jobs: PipelineJobName[] = scope === "full" ? ["ingest_status", "ingest_latest", "ingest_var_ref"] : ["ingest_status", "ingest_latest"];
  const synced: Record<string, number> = {};
  const gagal: string[] = [];
  let alertsCreated = 0;
  for (const job of jobs) {
    const res = await runPipelineJob(job);
    synced[job] = res.recordsProcessed;
    alertsCreated += res.alertsCreated;
    if (!res.ok) gagal.push(`${job}: ${res.message}`);
  }

  const ok = gagal.length === 0;
  const message = ok
    ? `Sinkronisasi live selesai lewat pipeline (${alertsCreated} kejadian baru).`
    : `Sebagian sinkronisasi gagal: ${gagal.join("; ")}`;
  await db.execute(
    `
    UPDATE sync_state SET status = $1, message = $2, last_success_at = CASE WHEN $3::boolean THEN $4 ELSE last_success_at END
    WHERE job_name = 'manual_or_cron_sync'
    `,
    [ok ? "ok" : "error", message, ok, new Date().toISOString()]
  );
  return { ok, mode: "live", synced, message };
}

export async function refreshPublicCapStatus(): Promise<{ available: boolean; note: string }> {
  try {
    const res = await fetchMagmaPublic<string>("/api/public/cap/feed");
    return { available: Boolean(res), note: "CAP feed aktif" };
  } catch {
    return { available: false, note: "CAP feed tidak dapat dijangkau" };
  }
}
