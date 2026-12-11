import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getServerConfig } from "@/lib/env";
import { ensureDatabaseReady, parseJsonField } from "@/lib/db";

export type OpsRole = "esdm" | "pemda" | "relawan" | "admin";

export interface OpsSession {
  id: string;
  email: string;
  name: string;
  role: OpsRole;
  institution: string;
  scopeKab: string[];
  exp: number;
}

export const SESSION_COOKIE_NAME = "siagaops_session";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexDigest] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hexDigest, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function signSessionToken(
  payload: Omit<OpsSession, "exp">,
  ttlSeconds = 60 * 60 * 12
): string {
  const { authSecret } = getServerConfig();
  const fullPayload: OpsSession = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", authSecret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): OpsSession | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const { authSecret } = getServerConfig();
  const expectedSig = crypto.createHmac("sha256", authSecret).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as OpsSession;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getOpsSession(): Promise<OpsSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(raw);
  if (!session) return null;

  const db = await ensureDatabaseReady();
  const row = await db.queryOne<{
    id: string;
    email: string;
    name: string;
    role: OpsRole;
    institution: string;
    scope_kab: unknown;
  }>("SELECT id, email, name, role, institution, scope_kab FROM ops_users WHERE id = $1", [
    session.id,
  ]);
  if (!row) return null;

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    institution: row.institution,
    scopeKab: parseJsonField<string[]>(row.scope_kab, []),
    exp: session.exp,
  };
}

export function checkSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin) return true;
  if (!host) return false;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

export function isWithinKabScope(session: OpsSession, kabName: string): boolean {
  if (session.role === "esdm" || session.role === "admin") return true;
  if (session.scopeKab.includes("ALL")) return true;
  return session.scopeKab.some((k) => k.toUpperCase() === kabName.toUpperCase());
}
