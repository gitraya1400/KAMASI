import path from "node:path";
import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { requireApi } from "@/lib/auth";
import { getServerConfig } from "@/lib/env";
import { writeAudit } from "@/lib/ops/audit";
import { exportMagmaSnapshot } from "@/lib/magma/snapshotExport";

export const dynamic = "force-dynamic";

/** Mengambil data MAGMA terbaru dan menulis ulang snapshot demo. Hanya pada DATA_MODE=live. */
export async function POST(req: Request) {
  const g = await requireApi(req, ["admin", "esdm"]);
  if (g.response) return g.response;

  if (getServerConfig().dataMode !== "live") {
    return NextResponse.json(
      { ok: false, error: "Ekspor snapshot butuh DATA_MODE=live (server sedang memakai snapshot)." },
      { status: 409 }
    );
  }

  const result = await exportMagmaSnapshot();
  const db = await ensureDatabaseReady();
  await writeAudit(db, g.session, "EKSPOR_SNAPSHOT_MAGMA", "sistem", "magma_snapshot", null, {
    ok: result.ok,
    fetched_at: result.fetchedAt,
    requests: result.requests,
    parts: Object.fromEntries(Object.entries(result.parts).map(([k, v]) => [k, v.status])),
  });

  // Path lokal tidak dikirim utuh ke klien; cukup nama berkasnya
  return NextResponse.json(
    {
      ok: result.ok,
      fetchedAt: result.fetchedAt,
      requests: result.requests,
      backup: result.backupPath ? path.basename(result.backupPath) : null,
      parts: result.parts,
    },
    { status: result.ok ? 200 : 502 }
  );
}
