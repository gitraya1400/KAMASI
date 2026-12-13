import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady } from "@/lib/db";
import { getServerConfig } from "@/lib/env";
import { checkSameOrigin, loadOpsUser, publicUser, setSessionCookie } from "@/lib/auth";
import { writeAudit } from "@/lib/ops/audit";
import { DEMO_USERS } from "@/lib/ops/demoUsers";

export const dynamic = "force-dynamic";

const DemoSchema = z.object({ userId: z.string().min(1).max(64) });

/** Masuk satu klik untuk akun demo SIMULASI. Hanya aktif bila DEMO_QUICK_LOGIN mengizinkan. */
export async function POST(req: Request) {
  if (!getServerConfig().demoQuickLogin) {
    return NextResponse.json({ error: "Masuk cepat demo dinonaktifkan." }, { status: 404 });
  }
  if (!checkSameOrigin(req)) {
    return NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 });
  }
  const parsed = DemoSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !DEMO_USERS.some((u) => u.id === parsed.data.userId)) {
    return NextResponse.json({ error: "Akun demo tidak dikenal." }, { status: 400 });
  }

  const user = await loadOpsUser(parsed.data.userId);
  if (!user) return NextResponse.json({ error: "Akun demo tidak aktif." }, { status: 403 });

  const isSandboxSwitch = req.headers.get("x-siaga-sandbox") === "1";
  if (!isSandboxSwitch) {
    const db = await ensureDatabaseReady();
    await writeAudit(db, user, "OPS_LOGIN_DEMO", "ops_users", user.id, null, { simulasi: true });
  }
  const res = NextResponse.json({ ok: true, user: publicUser(user) });
  setSessionCookie(res, user);
  return res;
}
