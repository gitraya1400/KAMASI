import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady } from "@/lib/db";
import {
  checkSameOrigin,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
  type StaffRole,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

declare global {
  var __loginFailMap: Map<string, number[]> | undefined;
}

const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(4).max(128),
});

function isLoginThrottled(key: string): boolean {
  if (!globalThis.__loginFailMap) globalThis.__loginFailMap = new Map();
  const now = Date.now();
  const fails = (globalThis.__loginFailMap.get(key) || []).filter((t) => now - t < 15 * 60_000);
  globalThis.__loginFailMap.set(key, fails);
  return fails.length >= 10;
}

function recordLoginFail(key: string): void {
  if (!globalThis.__loginFailMap) globalThis.__loginFailMap = new Map();
  const fails = globalThis.__loginFailMap.get(key) || [];
  fails.push(Date.now());
  globalThis.__loginFailMap.set(key, fails);
}

export async function POST(req: Request) {
  if (!checkSameOrigin(req)) {
    return NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (isLoginThrottled(ip)) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan login gagal. Coba kembali dalam 15 menit." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Email atau kata sandi tidak valid." }, { status: 400 });
  }

  const db = ensureDatabaseReady();
  const user = db
    .prepare("SELECT id, email, name, role, scope_kab, password_hash FROM staff_users WHERE email = ?")
    .get(parsed.data.email.toLowerCase()) as
    | { id: string; email: string; name: string; role: StaffRole; scope_kab: string; password_hash: string }
    | undefined;

  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    recordLoginFail(ip);
    return NextResponse.json({ error: "Email atau kata sandi salah." }, { status: 401 });
  }

  const scopeKab = JSON.parse(user.scope_kab) as string[];
  const token = signSessionToken({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    scopeKab,
  });

  db.prepare(`
    INSERT INTO audit_logs (actor_email, actor_role, action, entity_type, entity_id, created_at)
    VALUES (?, ?, 'STAFF_LOGIN', 'staff_users', ?, ?)
  `).run(user.email, user.role, user.id, new Date().toISOString());

  const res = NextResponse.json({
    ok: true,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, scopeKab },
  });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return res;
}
