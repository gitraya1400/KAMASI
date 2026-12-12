import { getServerConfig } from "@/lib/env";
import { ensureDatabaseReady } from "@/lib/db";

const MINUTE_WINDOW_MS = 60_000;
const MAX_V2_PER_MINUTE = 40; // Batas aman di bawah 60/menit dokumentasi MAGMA
const MAX_V2_PER_DAY = 4500; // Batas aman di bawah 5.000/hari dokumentasi MAGMA
const LOGIN_COOLDOWN_MS = 60 * 60 * 1000; // Maks 1x/jam sesuai aturan lomba

declare global {
  var __magmaRequestTimestamps: number[] | undefined;
  // Login yang sedang berjalan: pemanggil serentak menunggu login yang sama (tidak login ganda)
  var __magmaLoginInflight: Promise<string> | undefined;
}

function getMinuteTimestamps(): number[] {
  if (!globalThis.__magmaRequestTimestamps) {
    globalThis.__magmaRequestTimestamps = [];
  }
  const cutoff = Date.now() - MINUTE_WINDOW_MS;
  globalThis.__magmaRequestTimestamps = globalThis.__magmaRequestTimestamps.filter((t) => t > cutoff);
  return globalThis.__magmaRequestTimestamps;
}

async function checkAndIncrementQuota(): Promise<void> {
  const db = await ensureDatabaseReady();
  const tsList = getMinuteTimestamps();
  if (tsList.length >= MAX_V2_PER_MINUTE) {
    throw new Error("Batas permintaan lokal per menit (40 req/menit) tercapai. Tunggu sebentar.");
  }

  const todayUtc = new Date().toISOString().slice(0, 10);
  const row = await db.queryOne<{
    daily_requests_date: string | null;
    daily_requests_count: number;
    circuit_open_until: string | null;
  }>(
    "SELECT daily_requests_date, daily_requests_count, circuit_open_until FROM sync_state WHERE job_name = 'magma_global'"
  );

  if (row?.circuit_open_until && new Date(row.circuit_open_until).getTime() > Date.now()) {
    throw new Error(`Circuit breaker MAGMA aktif hingga ${row.circuit_open_until}.`);
  }

  const currentCount = row?.daily_requests_date === todayUtc ? row.daily_requests_count : 0;
  if (currentCount >= MAX_V2_PER_DAY) {
    throw new Error("Anggaran permintaan harian MAGMA lokal tercapai (4.500/hari).");
  }

  tsList.push(Date.now());
  await db.execute(
    `
    INSERT INTO sync_state (job_name, daily_requests_date, daily_requests_count, status)
    VALUES ('magma_global', $1, $2, 'ok')
    ON CONFLICT (job_name) DO UPDATE SET
      daily_requests_date = EXCLUDED.daily_requests_date,
      daily_requests_count = CASE
        WHEN sync_state.daily_requests_date = EXCLUDED.daily_requests_date THEN sync_state.daily_requests_count + 1
        ELSE 1
      END
    `,
    [todayUtc, currentCount + 1]
  );
}

async function recordCircuitError(retryAfterHeader?: string | null): Promise<void> {
  const db = await ensureDatabaseReady();
  const row = await db.queryOne<{ consecutive_errors: number }>(
    "SELECT consecutive_errors FROM sync_state WHERE job_name = 'magma_global'"
  );
  const errors = (row?.consecutive_errors ?? 0) + 1;

  let openUntil: string | null = null;
  if (retryAfterHeader) {
    const secs = Number.parseInt(retryAfterHeader, 10);
    if (Number.isFinite(secs) && secs > 0) {
      openUntil = new Date(Date.now() + secs * 1000).toISOString();
    }
  } else if (errors >= 3) {
    openUntil = new Date(Date.now() + 10 * 60_000).toISOString();
  }

  await db.execute(
    `
    INSERT INTO sync_state (job_name, consecutive_errors, circuit_open_until, status, last_attempt_at)
    VALUES ('magma_global', $1, $2, 'error', $3)
    ON CONFLICT (job_name) DO UPDATE SET
      consecutive_errors = EXCLUDED.consecutive_errors,
      circuit_open_until = COALESCE(EXCLUDED.circuit_open_until, sync_state.circuit_open_until),
      status = 'error',
      last_attempt_at = EXCLUDED.last_attempt_at
    `,
    [errors, openUntil, new Date().toISOString()]
  );
}

async function resetCircuitErrors(): Promise<void> {
  const db = await ensureDatabaseReady();
  await db.execute(
    `
    UPDATE sync_state SET consecutive_errors = 0, circuit_open_until = NULL, status = 'ok'
    WHERE job_name = 'magma_global'
    `
  );
}

export async function getOrRefreshMagmaToken(forceRefresh = false): Promise<string> {
  const cfg = getServerConfig();
  if (cfg.dataMode !== "live") {
    throw new Error("Token MAGMA tidak dipanggil pada DATA_MODE=snapshot.");
  }
  if (!cfg.magmaAppId || !cfg.magmaSecretKey) {
    throw new Error("MAGMA_APP_ID dan MAGMA_SECRET_KEY belum diatur di environment server.");
  }

  const db = await ensureDatabaseReady();
  const cred = await db.queryOne<{
    token: string | null;
    expired_at: string | null;
    last_login_attempt_at: string | null;
  }>("SELECT token, expired_at, last_login_attempt_at FROM api_credentials WHERE provider = 'magma'");

  const isTokenValid =
    Boolean(cred?.token) &&
    (!cred?.expired_at ||
      new Date(String(cred.expired_at).replace(" ", "T") + (String(cred.expired_at).includes("+") || String(cred.expired_at).endsWith("Z") ? "" : "+07:00")).getTime() >
        Date.now() + 60_000);

  if (cred?.token && isTokenValid && !forceRefresh) {
    return cred.token;
  }

  // Satu login untuk semua pemanggil serentak dalam proses ini
  if (globalThis.__magmaLoginInflight) {
    return globalThis.__magmaLoginInflight;
  }
  const inflight = loginOnce(db, cred?.token ?? null, forceRefresh);
  globalThis.__magmaLoginInflight = inflight;
  try {
    return await inflight;
  } finally {
    globalThis.__magmaLoginInflight = undefined;
  }
}

async function loginOnce(
  db: Awaited<ReturnType<typeof ensureDatabaseReady>>,
  currentToken: string | null,
  forceRefresh: boolean
): Promise<string> {
  const cfg = getServerConfig();
  // Klaim jatah login secara atomik di DB: hanya berhasil bila login terakhir > 1 jam lalu.
  // Mencegah login ganda dari proses/instance lain (aturan lomba: maks 1x/jam).
  const attemptTime = new Date().toISOString();
  const cutoff = new Date(Date.now() - LOGIN_COOLDOWN_MS).toISOString();
  const claimed = await db.queryOne<{ provider: string }>(
    `
    INSERT INTO api_credentials (provider, last_login_attempt_at, updated_at)
    VALUES ('magma', $1, $1)
    ON CONFLICT (provider) DO UPDATE SET
      last_login_attempt_at = EXCLUDED.last_login_attempt_at,
      updated_at = EXCLUDED.updated_at
    WHERE api_credentials.last_login_attempt_at IS NULL
       OR api_credentials.last_login_attempt_at < $2
    RETURNING provider
    `,
    [attemptTime, cutoff]
  );
  if (!claimed) {
    if (currentToken && !forceRefresh) return currentToken;
    throw new Error("Login MAGMA dibatasi maksimal 1x/jam sesuai ketentuan kompetisi.");
  }

  const loginUrl = new URL(`${cfg.magmaBaseUrl}/api/login/stakeholder`);
  loginUrl.searchParams.set("app_id", cfg.magmaAppId);
  loginUrl.searchParams.set("secret_key", cfg.magmaSecretKey);

  const resp = await fetch(loginUrl.toString(), {
    method: "POST",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(12_000),
  });

  if (!resp.ok) {
    await recordCircuitError(resp.headers.get("Retry-After"));
    throw new Error(`Login MAGMA gagal dengan status HTTP ${resp.status}.`);
  }

  const data = (await resp.json()) as {
    token?: string;
    type?: string;
    expired_at?: string;
  };
  if (!data.token) {
    throw new Error("Respons login MAGMA tidak menyertakan token.");
  }

  await db.execute(
    `
    UPDATE api_credentials
    SET token = $1, token_type = $2, expired_at = $3, updated_at = $4
    WHERE provider = 'magma'
    `,
    [data.token, data.type ?? "Bearer", data.expired_at ?? null, new Date().toISOString()]
  );

  await resetCircuitErrors();
  return data.token;
}

export async function fetchMagmaV2<T>(endpointPath: string, allowTokenRetry = true): Promise<T> {
  const cfg = getServerConfig();
  if (cfg.dataMode !== "live") {
    throw new Error("fetchMagmaV2 tidak dipanggil dalam DATA_MODE=snapshot.");
  }

  await checkAndIncrementQuota();
  const token = await getOrRefreshMagmaToken(false);
  const url = `${cfg.magmaBaseUrl}${endpointPath.startsWith("/") ? endpointPath : `/${endpointPath}`}`;

  const resp = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(15_000),
  });

  if (resp.status === 401 && allowTokenRetry) {
    const refreshed = await getOrRefreshMagmaToken(true);
    const retryResp = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${refreshed}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!retryResp.ok) {
      await recordCircuitError(retryResp.headers.get("Retry-After"));
      throw new Error(`MAGMA API ${endpointPath} gagal (HTTP ${retryResp.status}).`);
    }
    await resetCircuitErrors();
    return (await retryResp.json()) as T;
  }

  if (resp.status === 429 || resp.status >= 500) {
    await recordCircuitError(resp.headers.get("Retry-After"));
    throw new Error(`MAGMA API ${endpointPath} mengembalikan HTTP ${resp.status}.`);
  }

  if (!resp.ok) {
    throw new Error(`MAGMA API ${endpointPath} mengembalikan HTTP ${resp.status}.`);
  }

  await resetCircuitErrors();
  return (await resp.json()) as T;
}

export async function fetchMagmaPublic<T>(endpointPath: string): Promise<T> {
  const cfg = getServerConfig();
  const url = `${cfg.magmaBaseUrl}${endpointPath.startsWith("/") ? endpointPath : `/${endpointPath}`}`;
  const resp = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json, application/xml" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!resp.ok) {
    throw new Error(`MAGMA Public API ${endpointPath} gagal (HTTP ${resp.status}).`);
  }
  return (await resp.json()) as T;
}
