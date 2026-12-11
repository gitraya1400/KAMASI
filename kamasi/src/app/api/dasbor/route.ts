import { NextResponse } from "next/server";
import { getOpsSession } from "@/lib/auth";
import { getCommunicationDashboardMetrics } from "@/lib/siagaops/metrics";
import { getPipelineTelemetry } from "@/lib/pipeline/geoBatch";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getOpsSession();
  if (!session) {
    return NextResponse.json(
      { error: "Autentikasi diperlukan untuk mengakses Dasbor Waktu Komunikasi ESDM." },
      { status: 401 }
    );
  }

  const [metrics, telemetry] = await Promise.all([
    getCommunicationDashboardMetrics(),
    getPipelineTelemetry(),
  ]);

  return NextResponse.json({
    role: session.role,
    user: {
      email: session.email,
      name: session.name,
      institution: session.institution,
    },
    metrics,
    telemetry,
  });
}
