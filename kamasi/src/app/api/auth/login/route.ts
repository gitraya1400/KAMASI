import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady } from "@/lib/db";
import { checkSameOrigin, loadOpsUser, publicUser, setSessionCookie, verifyPassword } from "@/lib/auth";
import { writeAudit } from "@/lib/ops/audit";
import { clearLoginFails, clientKey, isLoginThrottled, recordLoginFail } from "@/lib/ops/loginThrottle";

export const dynamic = "force-dynamic";

const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(4).max(128),
});

export async function POST(req: Request) {
  if (!checkSameOrigin(req)) {
    return NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 });
  }
  const key = clientKey(req);
  if (isLoginThrottled(key)) {
    return NextResponse.json({ error: "Terlalu banyak percobaan. Coba lagi 15 menit lagi." }, { status: 429 });
  }

  const parsed = LoginSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Email atau kata sandi tidak valid." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const row = await db.queryOne<{ id: string; password_hash: string; is_active: boolean }>(
    "SELECT id, password_hash, is_active FROM ops_users WHERE email = $1",
    [parsed.data.email.toLowerCase()]
  );
  if (!row || !row.is_active || !verifyPassword(parsed.data.password, row.password_hash)) {
    recordLoginFail(key);
    return NextResponse.json({ error: "Email atau kata sandi salah." }, { status: 401 });
  }

  const user = await loadOpsUser(row.id);
  if (!user) return NextResponse.json({ error: "Akun tidak aktif." }, { status: 403 });

  clearLoginFails(key);
  await writeAudit(db, user, "OPS_LOGIN", "ops_users", user.id);
  const res = NextResponse.json({ ok: true, user: publicUser(user) });
  setSessionCookie(res, user);
  return res;
}
