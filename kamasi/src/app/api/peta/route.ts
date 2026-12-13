import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { readScope, requireApi } from "@/lib/auth";
import { loadOpsBoard } from "@/lib/ops/queue";
import { BASE_PARAMS, runSensitivity } from "@/lib/siagaops/score";
import { statusTextFromLevel } from "@/lib/siagaops/status";

export const dynamic = "force-dynamic";

/** Papan peta & antrean prioritas. ESDM: semua wilayah. Pemda: wilayah kerjanya (dan boleh bertindak). */
export async function GET(req: Request) {
  const g = await requireApi(req, ["esdm", "pemda"]);
  if (g.response) return g.response;
  const db = await ensureDatabaseReady();
  const board = await loadOpsBoard(db, readScope(g.session));

  // Seluruh 69 gunung api yang dipantau PVMBG, dengan tingkat terkini (atau simulasi aktif bila sedang dijalankan)
  const volcanoes = await db.query<{ code: string; name: string; lat: number; lon: number; status_level: number }>(
    "SELECT code, name, lat, lon, status_level FROM volcanoes WHERE lat IS NOT NULL AND lon IS NOT NULL ORDER BY code"
  );
  const activeLevelByVolcano = new Map<string, number>();
  for (const l of board.lembar) {
    if (l.hazardType === "VOLCANO" && l.volcanoCode && typeof l.statusLevel === "number") {
      const prev = activeLevelByVolcano.get(l.volcanoCode) ?? 0;
      if (l.statusLevel > prev) activeLevelByVolcano.set(l.volcanoCode, l.statusLevel);
    }
  }

  const totals = {
    tinggi: board.items.filter((i) => i.tier === "tinggi").length,
    sedang: board.items.filter((i) => i.tier === "sedang").length,
    rendah: board.items.filter((i) => i.tier === "rendah").length,
    terlambat: board.items.filter((i) => i.overdue).length,
    selesai: board.items.filter((i) => i.stage === "T3").length,
    v: board.items.filter((i) => i.v).length,
    tanpaKontak: board.items.filter((i) => !i.dispatch).length,
  };

  return NextResponse.json({
    generatedAt: board.generatedAt,
    canAct: g.session.role === "pemda",
    lembar: board.lembar,
    items: board.items,
    points: board.points,
    volcanoes: volcanoes.map((v) => {
      const effectiveLevel = Math.max(v.status_level, activeLevelByVolcano.get(v.code) ?? 0);
      return { ...v, status_level: effectiveLevel, status: statusTextFromLevel(effectiveLevel) };
    }),
    totals,
    params: BASE_PARAMS,
    sensitivity: runSensitivity(board.sensitivityUnits),
  });
}
