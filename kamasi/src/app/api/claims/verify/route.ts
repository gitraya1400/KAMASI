import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyClaimAgainstMagma } from "@/lib/claims/verify";
import { getClaimsBarometer } from "@/lib/hilir/analytics";

export const dynamic = "force-dynamic";

declare global {
  var __claimsRateMap: Map<string, number[]> | undefined;
}

const VerifyClaimSchema = z.object({
  text: z.string().trim().min(4, "Pesan minimal 4 karakter.").max(1200, "Pesan maksimal 1200 karakter."),
  isSimulation: z.boolean().optional(),
  kabHint: z.string().max(80).optional(),
});

function checkClaimRateLimit(ip: string): boolean {
  if (!globalThis.__claimsRateMap) globalThis.__claimsRateMap = new Map();
  const now = Date.now();
  const arr = (globalThis.__claimsRateMap.get(ip) || []).filter((t) => now - t < 60_000);
  if (arr.length >= 30) return false;
  arr.push(now);
  globalThis.__claimsRateMap.set(ip, arr);
  return true;
}

export async function GET() {
  return NextResponse.json(getClaimsBarometer(5));
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkClaimRateLimit(ip)) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan cek kabar dalam 1 menit. Coba sebentar lagi." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }

  const parsed = VerifyClaimSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Input tidak valid." },
      { status: 400 }
    );
  }

  const result = verifyClaimAgainstMagma(parsed.data.text, {
    logToBarometer: true,
    isSimulation: parsed.data.isSimulation ?? false,
    kabHint: parsed.data.kabHint,
  });

  return NextResponse.json(result);
}
