import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSameOrigin, getOpsSession } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/db";
import { triggerSimulatedLembarDispatch } from "@/lib/pipeline/changeDetector";

export const dynamic = "force-dynamic";

const SimulateEventSchema = z.object({
  volcanoCode: z.string().trim().min(2).max(10).default("MAR"),
  kabName: z.string().trim().min(2).max(80).default("KABUPATEN AGAM"),
  title: z.string().trim().min(5).max(160),
  officialText: z.string().trim().min(10).max(1200).optional(),
  summary: z.string().trim().min(5).max(600).optional(),
  slaMinutes: z.number().int().min(10).max(240).default(30),
});

export async function POST(req: Request) {
  if (!checkSameOrigin(req)) {
    return NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 });
  }
  const session = await getOpsSession();
  if (!session || (session.role !== "esdm" && session.role !== "admin")) {
    return NextResponse.json(
      { error: "Simulasi penerbitan lembar hanya dapat dipicu oleh peran ESDM / Admin." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }

  const parsed = SimulateEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Data simulasi kejadian tidak valid." }, { status: 400 });
  }

  const text =
    parsed.data.officialText ||
    parsed.data.summary ||
    "Masyarakat agar tidak memasuki radius 3 km dari kawah aktif serta mewaspadai potensi aliran lahar di bantaran sungai berhulu puncak saat hujan.";

  const res = await triggerSimulatedLembarDispatch({
    volcanoCode: parsed.data.volcanoCode,
    kabName: parsed.data.kabName,
    title: parsed.data.title,
    officialText: text,
    slaMinutes: parsed.data.slaMinutes,
  });

  const db = await ensureDatabaseReady();
  await db.execute(
    `
    INSERT INTO audit_logs (actor_email, actor_role, action, entity_type, entity_id, after_json, created_at)
    VALUES ($1, $2, 'SIMULATE_LEMBAR_DISPATCH', 'lembar_rekomendasi', $3, $4::jsonb, $5)
    `,
    [
      session.email,
      session.role,
      res.lembarId || res.eventId,
      JSON.stringify(res),
      new Date().toISOString(),
    ]
  );

  return NextResponse.json({
    ok: true,
    isSimulation: true,
    ...res,
    banner: "DATA SIMULASI UNTUK DEMONSTRASI — BUKAN PERINGATAN RESMI PVMBG",
  });
}
