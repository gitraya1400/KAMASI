import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApi } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/db";
import { triggerSimulatedLembarDispatch } from "@/lib/pipeline/changeDetector";
import { writeAudit } from "@/lib/ops/audit";
import { statusTextFromLevel } from "@/lib/siagaops/status";

export const dynamic = "force-dynamic";

const SimulateEventSchema = z.object({
  volcanoCode: z.string().trim().toUpperCase().regex(/^[A-Z]{2,5}$/).default("MAR"),
  statusLevel: z.number().int().min(2).max(4).default(2),
  officialText: z.string().trim().min(10).max(2000).optional(),
});

/** Simulasi terbitnya rekomendasi baru (demo). Teks resmi memakai VAR terbaru gunung tersebut. */
export async function POST(req: Request) {
  const g = await requireApi(req, ["esdm", "admin"]);
  if (g.response) return g.response;

  const parsed = SimulateEventSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Data simulasi tidak valid." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const volcano = await db.queryOne<{ name: string }>("SELECT name FROM volcanoes WHERE code = $1", [parsed.data.volcanoCode]);
  if (!volcano) return NextResponse.json({ error: "Gunung api tidak dikenal." }, { status: 404 });

  const res = await triggerSimulatedLembarDispatch({
    volcanoCode: parsed.data.volcanoCode,
    statusLevel: parsed.data.statusLevel,
    title: `G. ${volcano.name} — ${statusTextFromLevel(parsed.data.statusLevel)}`,
    officialText: parsed.data.officialText,
  });
  if (!res.lembarId) {
    return NextResponse.json({ error: "Belum ada teks rekomendasi resmi untuk gunung ini; lembar tidak dibuat." }, { status: 422 });
  }

  await writeAudit(db, g.session, "SIMULASI_LEMBAR", "lembar_rekomendasi", res.lembarId, null, res);
  return NextResponse.json({ ok: true, isSimulation: true, ...res });
}
