import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { exportCredentialFreeSnapshot } from "@/lib/pipeline/geoBatch";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await requireApi(req, ["esdm", "admin"]);
  if (g.response) return g.response;

  const bundle = await exportCredentialFreeSnapshot();
  return new NextResponse(JSON.stringify(bundle, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="siagaops-magma-snapshot.json"',
      "Cache-Control": "no-store",
    },
  });
}
