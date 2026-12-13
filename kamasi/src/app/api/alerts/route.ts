import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { readScope, requireApi } from "@/lib/auth";
import { lembarAreaFilter } from "@/lib/ops/scope";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await requireApi(req);
  if (g.response) return g.response;
  const scope = readScope(g.session);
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
    }>(
      `SELECT l.id, l.title, l.status_label, l.hazard_type, l.t0_issued_at, l.is_simulation
         FROM lembar_rekomendasi l
        WHERE l.is_active = TRUE AND ${lembarAreaFilter("l", 1)}
        ORDER BY l.t0_issued_at DESC
        LIMIT 10`,
      [scope]
    ),
  ]);

  return NextResponse.json({
    events,
    activeLembar,
    attribution: {
      source: "MAGMA Indonesia, PVMBG",
      disclaimer: "KOMPAK bukan kanal peringatan resmi PVMBG dan tidak menerbitkan atau mengubah status bencana.",
    },
  });
}
