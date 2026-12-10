import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getServerConfig } from "@/lib/env";
import { SQLITE_SCHEMA_SQL } from "@/lib/db/schema";
import { seedDatabaseIfEmpty } from "@/lib/db/seed";

declare global {
  var __kamasiDb: DatabaseSync | undefined;
  var __kamasiDbReady: boolean | undefined;
}

export function getDb(): DatabaseSync {
  if (globalThis.__kamasiDb) {
    return globalThis.__kamasiDb;
  }

  const { sqlitePath } = getServerConfig();
  const dir = path.dirname(sqlitePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(sqlitePath);
  db.exec(SQLITE_SCHEMA_SQL);
  globalThis.__kamasiDb = db;
  return db;
}

export function ensureDatabaseReady(): DatabaseSync {
  const db = getDb();
  if (!globalThis.__kamasiDbReady) {
    seedDatabaseIfEmpty(db);
    globalThis.__kamasiDbReady = true;
  }
  return db;
}
