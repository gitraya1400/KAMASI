import { NextResponse } from "next/server";
import { checkSameOrigin, getOpsSession } from "@/lib/auth";
import { getDataFreshness, runMagmaSync } from "@/lib/magma/sync";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ freshness: await getDataFreshness() });
}

export async function POST(req: Request) {
  if (!checkSameOrigin(req)) {
    return NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 });
  }
  const session = await getOpsSession();
  if (!session || (session.role !== "esdm" && session.role !== "admin")) {
    return NextResponse.json(
      { error: "Sinkronisasi manual ke server MAGMA hanya dapat dijalankan oleh peran ESDM / Admin." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope") === "full" ? "full" : "quick";
  const result = await runMagmaSync(scope);
  return NextResponse.json({
    ...result,
    freshness: await getDataFreshness(),
  });
}
