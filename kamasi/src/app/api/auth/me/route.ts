import { NextResponse } from "next/server";
import { getOpsSession, publicUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getOpsSession();
  if (!session) return NextResponse.json({ authenticated: false, user: null });
  return NextResponse.json({ authenticated: true, user: publicUser(session) });
}
