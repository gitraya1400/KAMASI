import { Pool, types, type PoolClient, type QueryResultRow } from "pg";
import { getServerConfig } from "@/lib/env";
import { POSTGRES_SCHEMA_SQL } from "@/lib/db/schema";
import { seedDatabaseIfEmpty } from "@/lib/db/seed";

// Pastikan tipe PostgreSQL konsisten dengan kontrak JSON/TypeScript aplikasi
types.setTypeParser(20, (val: string) => Number(val)); // INT8 / BIGINT (termasuk COUNT(*))
types.setTypeParser(1700, (val: string) => Number(val)); // NUMERIC / DECIMAL
types.setTypeParser(1082, (val: string) => val); // DATE -> YYYY-MM-DD
types.setTypeParser(1184, (val: string) => new Date(val).toISOString()); // TIMESTAMPTZ -> ISO-8601
types.setTypeParser(1114, (val: string) => val); // TIMESTAMP

export interface DbExecutor {
  query<T extends QueryResultRow = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<T[]>;
  queryOne<T extends QueryResultRow = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<T | undefined>;
  execute(sql: string, params?: unknown[]): Promise<number>;
}

export interface KamasiDb extends DbExecutor {
  withTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T>;
}

declare global {
  var __kamasiPgPool: Pool | undefined;
  var __kamasiDbInitPromise: Promise<void> | undefined;
}

export function parseJsonField<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "string") {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return val as T;
}

function getPool(): Pool {
  if (globalThis.__kamasiPgPool) {
    return globalThis.__kamasiPgPool;
  }

  const { databaseUrl } = getServerConfig();
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 15,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  pool.on("error", (err) => {
    console.error("PostgreSQL pool idle client error:", err);
  });

  globalThis.__kamasiPgPool = pool;
  return pool;
}

function createExecutor(client: Pool | PoolClient): DbExecutor {
  return {
    async query<T extends QueryResultRow = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<T[]> {
      const res = await client.query<T>(sql, params);
      return res.rows;
    },
    async queryOne<T extends QueryResultRow = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<T | undefined> {
      const res = await client.query<T>(sql, params);
      return res.rows[0];
    },
    async execute(sql: string, params: unknown[] = []): Promise<number> {
      const res = await client.query(sql, params);
      return res.rowCount ?? 0;
    },
  };
}

export function getDb(): KamasiDb {
  const pool = getPool();
  const rootExec = createExecutor(pool);

  return {
    ...rootExec,
    async withTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const tx = createExecutor(client);
        const result = await fn(tx);
        await client.query("COMMIT");
        return result;
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
  };
}

async function waitForPostgres(pool: Pool, maxAttempts = 10): Promise<void> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await pool.query("SELECT 1");
      return;
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
  }
  throw lastError;
}

export async function ensureDatabaseReady(): Promise<KamasiDb> {
  const db = getDb();
  if (!globalThis.__kamasiDbInitPromise) {
    globalThis.__kamasiDbInitPromise = (async () => {
      const pool = getPool();
      await waitForPostgres(pool, 10);
      await pool.query(POSTGRES_SCHEMA_SQL);
      await seedDatabaseIfEmpty(db);
    })().catch((err) => {
      globalThis.__kamasiDbInitPromise = undefined;
      throw err;
    });
  }

  await globalThis.__kamasiDbInitPromise;
  return db;
}
