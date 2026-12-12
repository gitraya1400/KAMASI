import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { getDataFreshness, runMagmaSync } from "@/lib/magma/sync";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await requireApi(req);
  if (g.response) return g.response;
  return NextResponse.json({ freshness: await getDataFreshness() });
}

export async function POST(req: Request) {
  const g = await requireApi(req, ["esdm", "admin"]);
  if (g.response) return g.response;

  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope") === "full" ? "full" : "quick";
  const result = await runMagmaSync(scope);
  return NextResponse.json({
    ...result,
    freshness: await getDataFreshness(),
  });
}
