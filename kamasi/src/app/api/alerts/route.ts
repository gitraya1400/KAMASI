import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await ensureDatabaseReady();

  const [events, activeLembar] = await Promise.all([
    db.query<{
      id: string;
      source_type: string;
      source_id: string;
      volcano_code: string | null;
      kab_name: string | null;
      title: string;
      summary: string | null;
      share_url: string | null;
      is_simulation: boolean;
      detected_at: string;
    }>(`
      SELECT id, source_type, source_id, volcano_code, kab_name, title, summary, share_url, is_simulation, detected_at
      FROM alert_events
      ORDER BY detected_at DESC
      LIMIT 20
    `),
    db.query<{
      id: string;
      title: string;
      status_label: string;
      hazard_type: string;
      t0_issued_at: string;
      is_simulation: boolean;
    }>(`
      SELECT id, title, status_label, hazard_type, t0_issued_at, is_simulation
      FROM lembar_rekomendasi
      WHERE is_active = TRUE
      ORDER BY t0_issued_at DESC
      LIMIT 10
    `),
  ]);

  return NextResponse.json({
    events: events.map((e) => ({ ...e, is_simulation: Boolean(e.is_simulation) })),
    activeLembar: activeLembar.map((l) => ({ ...l, is_simulation: Boolean(l.is_simulation) })),
    attribution: {
      source: "MAGMA Indonesia, PVMBG",
      disclaimer:
        "SIAGA OPS bukan kanal peringatan resmi dan tidak menerbitkan atau mengubah status bencana.",
    },
  });
}
