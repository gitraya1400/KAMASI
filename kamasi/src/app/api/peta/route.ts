import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { readScope, requireApi } from "@/lib/auth";
import { getServerConfig } from "@/lib/env";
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

  // Seluruh 69 gunung api yang dipantau PVMBG. Tingkat aktivitas selalu persis dari MAGMA:
  // lembar simulasi atau lembar lama tidak boleh mengubah status yang ditampilkan (aturan atribusi panitia).
  const volcanoes = await db.query<{
    code: string;
    name: string;
    lat: number;
    lon: number;
    status_level: number;
    status_since: string | null;
    fetched_at: string | null;
  }>(
    "SELECT code, name, lat, lon, status_level, status_since, fetched_at FROM volcanoes WHERE lat IS NOT NULL AND lon IS NOT NULL ORDER BY code"
  );
  const mode = getServerConfig().dataMode;
  const fetchedAt = volcanoes.reduce<string | null>((maks, v) => {
    if (!v.fetched_at) return maks;
    const iso = new Date(v.fetched_at).toISOString();
    return !maks || iso > maks ? iso : maks;
  }, null);
  // Snapshot selalu bukan data terkini; mode live dianggap basi bila lebih dari 60 menit tidak diperbarui
  const stale = mode !== "live" || !fetchedAt || Date.now() - Date.parse(fetchedAt) > 60 * 60_000;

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
    volcanoes: volcanoes.map((v) => ({
      code: v.code,
      name: v.name,
      lat: v.lat,
      lon: v.lon,
      status_level: v.status_level,
      status: statusTextFromLevel(v.status_level),
      status_since: v.status_since,
    })),
    sumber: { mode, fetchedAt, stale },
    totals,
    params: BASE_PARAMS,
    sensitivity: runSensitivity(board.sensitivityUnits),
  });
}
