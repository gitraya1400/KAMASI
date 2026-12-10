import { NextResponse } from "next/server";
import { getPadangShelters, getSiagaContent } from "@/lib/geo/reference";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    siaga: getSiagaContent(),
    shelters: getPadangShelters(),
  });
}
