import { NextResponse } from "next/server";
import { getOpsSession } from "@/lib/auth";
import { computePriorityBoard, type ZoneScaleMode } from "@/lib/siagaops/priority";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const modeParam = searchParams.get("mode");
  const weightMode: "roc" | "equal" | "custom" =
    modeParam === "equal" ? "equal" : modeParam === "custom" ? "custom" : "roc";

  const scaleParam = searchParams.get("scale");
  const zoneScale: ZoneScaleMode = scaleParam === "geometric" ? "geometric" : "equal_step";

  const tauParam = Number.parseInt(searchParams.get("tau") || "60", 10);
  const tauMinutes = Number.isFinite(tauParam) ? tauParam : 60;

  const parseFloatOpt = (k: string) => {
    const raw = searchParams.get(k);
    if (!raw) return undefined;
    const v = Number.parseFloat(raw);
    return Number.isFinite(v) ? v : undefined;
  };

  const session = await getOpsSession();
  const saveSnapshot =
    searchParams.get("snapshot") === "true" &&
    Boolean(session && (session.role === "esdm" || session.role === "pemda" || session.role === "admin"));

  const board = await computePriorityBoard({
    weightMode,
    zoneScale,
    tauMinutes,
    saveSnapshot,
    weights: {
      z: parseFloatOpt("w_z"),
      e: parseFloatOpt("w_e"),
      l: parseFloatOpt("w_l"),
      v: parseFloatOpt("w_v"),
    },
  });

  return NextResponse.json(board);
}
