import { NextResponse } from "next/server";
import { checkSameOrigin, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getServerConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!checkSameOrigin(req)) {
    return NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: getServerConfig().cookieSecure,
    path: "/",
    maxAge: 0,
  });
  return res;
}
