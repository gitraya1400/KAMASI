import { ensureDatabaseReady } from "@/lib/db";
import { getServerConfig } from "@/lib/env";
import { fetchMagmaPublic } from "@/lib/magma/client";
import { getDataFreshness, type DataFreshnessInfo } from "@/lib/magma/sync";
import { getSseClientCount } from "@/lib/pipeline/bus";
import { isPipelineWorkerRunning } from "@/lib/pipeline/jobs";

export interface PipelineTelemetry {
  dataMode: "live" | "snapshot";
  workerRunning: boolean;
  sseClients: number;
  freshness: DataFreshnessInfo;
  quota: {
    dailyDate: string;
    dailyRequestsUsed: number;
    dailySafeCap: number;
    magmaOfficialDailyCap: number;
    consecutiveErrors: number;
    circuitOpenUntil: string | null;
  };
  jobs: Array<{
    job_name: string;
    last_success_at: string | null;
    last_attempt_at: string | null;
    status: string;
    message: string | null;
    consecutive_errors: number;
  }>;
  tableCounts: Record<string, number>;
  recentRawProvenance: Array<{
    id: number;
    endpoint: string;
    cache_key: string;
    sha256: string;
    fetched_at: string;
  }>;
  recentAlerts: Array<{
    id: string;
    source_type: string;
    volcano_code: string | null;
    kab_name: string | null;
    title: string;
    summary: string | null;
    is_simulation: boolean;
    detected_at: string;
  }>;
  statusHistory: Array<{
    volcano_code: string;
    old_level: number | null;
    new_level: number;
    status_text: string;
    since_date: string | null;
    detected_at: string;
  }>;
}

const COUNTABLE_TABLES = [
  "volcanoes",
  "volcano_status_history",
  "var_reports",
  "vens",
  "vonas",
  "press_releases",
  "quake_studies",
  "ground_movements",
  "visuals",
  "helicorders",
  "mylocation_cache",
  "admin_areas",
  "wilayah_paparan",
  "zone_samples",
  "lembar_rekomendasi",
  "kontak_daerah",
  "pengiriman_konfirmasi",
  "laporan_lapangan",
  "tugas_relawan",
  "penugasan",
  "pesan_wa",
  "pengaturan_tau",
  "skor_snapshot",
  "alert_events",
  "magma_raw",
  "audit_logs",
] as const;

export async function getPipelineTelemetry(): Promise<PipelineTelemetry> {
  const cfg = getServerConfig();
  const db = await ensureDatabaseReady();
  const freshness = await getDataFreshness();

  const quotaRow = await db.queryOne<{
    daily_requests_date: string | null;
    daily_requests_count: number;
    consecutive_errors: number;
    circuit_open_until: string | null;
  }>(
    "SELECT daily_requests_date, daily_requests_count, consecutive_errors, circuit_open_until FROM sync_state WHERE job_name = 'magma_global'"
  );

  const todayUtc = new Date().toISOString().slice(0, 10);
  const dailyUsed = quotaRow?.daily_requests_date === todayUtc ? quotaRow.daily_requests_count : 0;

  const jobs = await db.query<PipelineTelemetry["jobs"][number]>(
    "SELECT job_name, last_success_at, last_attempt_at, status, message, consecutive_errors FROM sync_state WHERE job_name != 'magma_global' ORDER BY job_name ASC"
  );

  const tableCounts: Record<string, number> = {};
  for (const tbl of COUNTABLE_TABLES) {
    const r = await db.queryOne<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM ${tbl}`);
    tableCounts[tbl] = r?.cnt ?? 0;
  }

  const recentRawProvenance = await db.query<PipelineTelemetry["recentRawProvenance"][number]>(
    "SELECT id, endpoint, cache_key, sha256, fetched_at FROM magma_raw ORDER BY id DESC LIMIT 8"
  );

  const recentAlertsRaw = await db.query<{
    id: string;
    source_type: string;
    volcano_code: string | null;
    kab_name: string | null;
    title: string;
    summary: string | null;
    is_simulation: boolean;
    detected_at: string;
  }>(
    "SELECT id, source_type, volcano_code, kab_name, title, summary, is_simulation, detected_at FROM alert_events ORDER BY detected_at DESC LIMIT 12"
  );

  const statusHistory = await db.query<PipelineTelemetry["statusHistory"][number]>(
    "SELECT volcano_code, old_level, new_level, status_text, since_date, detected_at FROM volcano_status_history ORDER BY id DESC LIMIT 10"
  );

  return {
    dataMode: cfg.dataMode,
    workerRunning: isPipelineWorkerRunning(),
    sseClients: getSseClientCount(),
    freshness,
    quota: {
      dailyDate: todayUtc,
      dailyRequestsUsed: dailyUsed,
      dailySafeCap: 4500,
      magmaOfficialDailyCap: 5000,
      consecutiveErrors: quotaRow?.consecutive_errors ?? 0,
      circuitOpenUntil: quotaRow?.circuit_open_until ?? null,
    },
    jobs,
    tableCounts,
    recentRawProvenance,
    recentAlerts: recentAlertsRaw.map((a) => ({ ...a, is_simulation: Boolean(a.is_simulation) })),
    statusHistory,
  };
}

export async function runLiveGeoBatchSampling(maxPoints = 9): Promise<{
  ok: boolean;
  sampled: number;
  message: string;
}> {
  const cfg = getServerConfig();
  if (cfg.dataMode !== "live") {
    return {
      ok: false,
      sampled: 0,
      message: "Sampling live my-location hanya dijalankan pada DATA_MODE=live.",
    };
  }

  const db = await ensureDatabaseReady();
  const points = await db.query<{
    kec_code: string;
    sample_no: number;
    lat: number;
    lon: number;
  }>("SELECT kec_code, sample_no, lat, lon FROM zone_samples WHERE source_mode != 'live_api' LIMIT $1", [
    Math.max(1, Math.min(27, maxPoints)),
  ]);

  let sampled = 0;
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (i > 0) {
      await new Promise((r) => setTimeout(r, 3100));
    }
    try {
      const resp = await fetchMagmaPublic<{
        data?: {
          volcano?: { namobj?: string } | null;
          ground_movement?: { unsur?: string } | null;
          earthquake?: { kelas?: string } | null;
          tsunami?: { kelas?: string; namobj?: string } | null;
        };
      }>(`/api/public/geohazard/my-location?lat=${pt.lat}&lng=${pt.lon}`);
      const d = resp.data ?? {};
      await db.execute(
        `
        UPDATE zone_samples
        SET volcano_zone = $1, gm_zone = $2, eq_zone = $3, tsunami_zone = $4, source_mode = 'live_api', sampled_at = $5
        WHERE kec_code = $6 AND sample_no = $7
        `,
        [
          d.volcano?.namobj ?? null,
          d.ground_movement?.unsur ?? null,
          d.earthquake?.kelas ?? null,
          d.tsunami?.kelas ?? d.tsunami?.namobj ?? null,
          new Date().toISOString(),
          pt.kec_code,
          pt.sample_no,
        ]
      );
      sampled += 1;
    } catch {
      break;
    }
  }

  return {
    ok: true,
    sampled,
    message: `Berhasil memperbarui ${sampled} titik sampel zona dari my-location.`,
  };
}

export async function exportCredentialFreeSnapshot() {
  const db = await ensureDatabaseReady();
  const freshness = await getDataFreshness();

  const [
    volcanoes,
    varReports,
    vens,
    vonas,
    pressReleases,
    quakes,
    groundMovements,
    visuals,
    helicorders,
  ] = await Promise.all([
    db.query("SELECT code, smithsonian_id, name, kab, prov, elev_m, lat, lon, status_level, status_text, status_since, has_vona, var_url, fetched_at FROM volcanoes ORDER BY code ASC"),
    db.query("SELECT * FROM var_reports ORDER BY tanggal DESC"),
    db.query("SELECT * FROM vens ORDER BY occurred_at DESC LIMIT 50"),
    db.query("SELECT * FROM vonas ORDER BY issued_at DESC LIMIT 50"),
    db.query("SELECT * FROM press_releases ORDER BY published_at DESC LIMIT 30"),
    db.query("SELECT id, judul, occurred_at, local_datetime, magnitude, kedalaman_km, lat, lon, lokasi, kota_terdekat, berpotensi_tsunami, rekomendasi_text, deskripsi_text, share_url, raw_payload, fetched_at FROM quake_studies ORDER BY local_datetime DESC LIMIT 50"),
    db.query("SELECT id, judul, local_datetime, lat, lon, provinsi, kabupaten_kota, kecamatan, kelurahan, kerentanan, rekomendasi, share_url, raw_payload, fetched_at FROM ground_movements ORDER BY local_datetime DESC LIMIT 50"),
    db.query("SELECT * FROM visuals LIMIT 50"),
    db.query("SELECT * FROM helicorders LIMIT 50"),
  ]);

  return {
    snapshot_meta: {
      exported_at: new Date().toISOString(),
      data_fetched_at: freshness.fetchedAt,
      source: "MAGMA Indonesia, PVMBG",
      contains_credentials: false,
      note: "Snapshot lokal bebas kredensial untuk Mode Snapshot SIAGA OPS.",
    },
    counts: {
      volcanoes: volcanoes.length,
      var_reports: varReports.length,
      vens: vens.length,
      vonas: vonas.length,
      press_releases: pressReleases.length,
      quakes: quakes.length,
      ground_movements: groundMovements.length,
    },
    data: {
      volcanoes,
      varReports,
      vens,
      vonas,
      pressReleases,
      quakes,
      groundMovements,
      visuals,
      helicorders,
    },
  };
}
