import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSameOrigin, getOpsSession } from "@/lib/auth";
import { getPipelineTelemetry, runLiveGeoBatchSampling } from "@/lib/pipeline/geoBatch";
import { runPipelineJob } from "@/lib/pipeline/jobs";

export const dynamic = "force-dynamic";

const RunJobSchema = z.object({
  job: z.enum(["cap_poll", "ingest_latest", "ingest_status", "ingest_var_ref", "ingest_area", "geo_batch"]),
  maxPoints: z.number().int().min(1).max(27).optional(),
});

export async function GET() {
  return NextResponse.json(await getPipelineTelemetry());
}

export async function POST(req: Request) {
  if (!checkSameOrigin(req)) {
    return NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 });
  }
  const session = await getOpsSession();
  if (!session || (session.role !== "esdm" && session.role !== "admin")) {
    return NextResponse.json(
      { error: "Kontrol pipeline hanya dapat dijalankan oleh peran ESDM / Admin." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }

  const parsed = RunJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parameter job pipeline tidak valid." }, { status: 400 });
  }

  if (parsed.data.job === "geo_batch") {
    const res = await runLiveGeoBatchSampling(parsed.data.maxPoints ?? 9);
    return NextResponse.json({ result: res, telemetry: await getPipelineTelemetry() });
  }

  const res = await runPipelineJob(parsed.data.job);
  return NextResponse.json({ result: res, telemetry: await getPipelineTelemetry() });
}
