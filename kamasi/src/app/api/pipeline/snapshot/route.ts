import { NextResponse } from "next/server";
import { getOpsSession } from "@/lib/auth";
import { exportCredentialFreeSnapshot } from "@/lib/pipeline/geoBatch";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getOpsSession();
  if (!session || (session.role !== "esdm" && session.role !== "admin")) {
    return NextResponse.json(
      { error: "Ekspor snapshot hanya diizinkan untuk peran ESDM / Admin." },
      { status: 403 }
    );
  }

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
