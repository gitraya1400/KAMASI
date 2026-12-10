import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getStaffSession();
  if (!session) {
    return NextResponse.json({ authenticated: false, user: null });
  }
  return NextResponse.json({
    authenticated: true,
    user: {
      id: session.id,
      email: session.email,
      name: session.name,
      role: session.role,
      scopeKab: session.scopeKab,
    },
  });
}
