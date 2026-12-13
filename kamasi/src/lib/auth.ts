import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getServerConfig } from "@/lib/env";
import { ensureDatabaseReady } from "@/lib/db";

export type OpsRole = "esdm" | "pemda" | "relawan" | "admin";

export interface OpsSession {
  id: string;
  email: string;
  name: string;
  role: OpsRole;
  institution: string;
  /** Kode BPS kabupaten/kota dari wilayah_kerja. ESDM membaca semua wilayah, admin tidak memakai wilayah. */
  kabScope: string[];
  kabNames: string[];
  exp: number;
}

/** Payload token sengaja minimal: peran dan wilayah selalu dibaca ulang dari basis data. */
interface TokenPayload {
  id: string;
  role: OpsRole;
  exp: number;
}

export const SESSION_COOKIE_NAME = "siagaops_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12;

/** Halaman awal tiap peran setelah masuk (guide 11.6). */
export const ROLE_HOME: Record<OpsRole, string> = {
  esdm: "/peta",
  pemda: "/peta",
  relawan: "/relawan",
  admin: "/admin",
};

/** Daftar awalan rute halaman yang diizinkan untuk tiap peran. */
export const ROLE_ALLOWED_ROUTES: Record<OpsRole, string[]> = {
  esdm: ["/peta", "/dasbor"],
  pemda: ["/peta", "/penugasan", "/dasbor"],
  relawan: ["/relawan"],
  admin: ["/admin"],
};

/** Menentukan tujuan setelah masuk: pakai `next` jika diizinkan untuk peran ini, selain itu halaman awal peran. */
export function resolvePostLoginPath(role: OpsRole, next: string | null | undefined): string {
  if (
    next &&
    ROLE_ALLOWED_ROUTES[role].some(
      (prefix) => next === prefix || next.startsWith(`${prefix}/`) || next.startsWith(`${prefix}?`)
    )
  ) {
    return next;
  }
  return ROLE_HOME[role];
}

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

export function signSessionToken(user: { id: string; role: OpsRole }, ttlSeconds = SESSION_TTL_SECONDS): string {
  const { authSecret } = getServerConfig();
  const payload: TokenPayload = { id: user.id, role: user.role, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", authSecret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string | undefined): TokenPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const { authSecret } = getServerConfig();
  const expectedSig = crypto.createHmac("sha256", authSecret).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as TokenPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Memuat beberapa akun aktif beserta wilayah kerjanya dalam satu kueri batch. */
export async function loadOpsUsersByIds(userIds: string[]): Promise<Map<string, Omit<OpsSession, "exp">>> {
  const result = new Map<string, Omit<OpsSession, "exp">>();
  if (userIds.length === 0) return result;

  const db = await ensureDatabaseReady();
  const rows = await db.query<{
    id: string;
    email: string;
    name: string;
    role: OpsRole;
    institution: string;
    kab_codes: string[] | null;
    kab_names: string[] | null;
  }>(
    `SELECT
       u.id,
       u.email,
       u.name,
       u.role,
       u.institution,
       COALESCE(
         array_agg(wa.kab_code ORDER BY wa.kab_code) FILTER (WHERE wa.kab_code IS NOT NULL),
         ARRAY[]::text[]
       ) AS kab_codes,
       COALESCE(
         array_agg(wa.name ORDER BY wa.kab_code) FILTER (WHERE wa.kab_code IS NOT NULL),
         ARRAY[]::text[]
       ) AS kab_names
     FROM ops_users u
     LEFT JOIN (
       SELECT w.user_id, w.kab_code, a.name
         FROM wilayah_kerja w
         JOIN admin_areas a ON a.code = w.kab_code
     ) wa ON wa.user_id = u.id
     WHERE u.id = ANY($1::text[]) AND u.is_active = TRUE
     GROUP BY u.id, u.email, u.name, u.role, u.institution`,
    [userIds]
  );

  for (const row of rows) {
    result.set(row.id, {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      institution: row.institution,
      kabScope: Array.isArray(row.kab_codes) ? row.kab_codes : [],
      kabNames: Array.isArray(row.kab_names) ? row.kab_names : [],
    });
  }
  return result;
}

/** Memuat akun aktif beserta wilayah kerjanya. */
export async function loadOpsUser(userId: string): Promise<Omit<OpsSession, "exp"> | null> {
  const loaded = await loadOpsUsersByIds([userId]);
  return loaded.get(userId) ?? null;
}

export async function getOpsSession(): Promise<OpsSession | null> {
  const cookieStore = await cookies();
  const token = verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!token) return null;
  const user = await loadOpsUser(token.id);
  if (!user) return null;
  return { ...user, exp: token.exp };
}

export function publicUser(s: Omit<OpsSession, "exp">) {
  return {
    id: s.id,
    email: s.email,
    name: s.name,
    role: s.role,
    institution: s.institution,
    kabScope: s.kabScope,
    kabNames: s.kabNames,
    home: ROLE_HOME[s.role],
  };
}

export function setSessionCookie(res: NextResponse, user: { id: string; role: OpsRole }): void {
  res.cookies.set(SESSION_COOKIE_NAME, signSessionToken(user), {
    httpOnly: true,
    sameSite: "lax",
    secure: getServerConfig().cookieSecure,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function checkSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin) return true;
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Penjaga akses API
// ---------------------------------------------------------------------------

export type ApiGuard = { session: OpsSession; response?: undefined } | { session?: undefined; response: NextResponse };

/**
 * Wajib masuk, opsional dibatasi peran. Untuk metode yang mengubah data, origin juga diperiksa.
 * Pemakaian: `const g = await requireApi(req, ["pemda"]); if (g.response) return g.response;`
 */
export async function requireApi(req: Request | null, roles?: OpsRole[]): Promise<ApiGuard> {
  if (req && req.method !== "GET" && req.method !== "HEAD" && !checkSameOrigin(req)) {
    return { response: NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 }) };
  }
  if (req && req.method !== "GET" && req.method !== "HEAD" && req.headers.get("x-siaga-sandbox") === "1") {
    return {
      response: NextResponse.json(
        { error: "Mode simulasi Co-Pilot aktif: penulisan ke database dinonaktifkan." },
        { status: 409 }
      ),
    };
  }
  const session = await getOpsSession();
  if (!session) {
    return { response: NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 }) };
  }
  if (roles && !roles.includes(session.role)) {
    return { response: NextResponse.json({ error: "Peran Anda tidak memiliki akses ke data ini." }, { status: 403 }) };
  }
  return { session };
}

/**
 * Wilayah yang boleh dibaca: `null` berarti semua wilayah (ESDM),
 * array berarti hanya kode kab/kota tersebut (Pemda, Relawan). Admin tidak membaca data operasional.
 */
export function readScope(session: OpsSession): string[] | null {
  if (session.role === "esdm") return null;
  if (session.role === "admin") return [];
  return session.kabScope;
}

export function canReadKab(session: OpsSession, kabCode: string | null | undefined): boolean {
  if (session.role === "esdm") return true;
  if (!kabCode || session.role === "admin") return false;
  return session.kabScope.includes(kabCode);
}

/** Hanya Pemda di wilayahnya yang boleh menindaklanjuti (konfirmasi T1–T3, tugas relawan). */
export function canActKab(session: OpsSession, kabCode: string | null | undefined): boolean {
  return session.role === "pemda" && !!kabCode && session.kabScope.includes(kabCode);
}

/** Akun Pemda Provinsi (cakupan lintas kab/kota se-provinsi): memantau & verifikasi, tidak membuat tugas lapangan kab/kota. */
export function isProvinsiSession(session: OpsSession): boolean {
  return session.role === "pemda" && (session.id.includes("prov") || session.kabScope.length >= 10);
}
