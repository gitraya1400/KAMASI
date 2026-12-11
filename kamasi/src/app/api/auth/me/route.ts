import { NextResponse } from "next/server";
import { getOpsSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getOpsSession();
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
      institution: session.institution,
      scopeKab: session.scopeKab,
    },
  });
}
