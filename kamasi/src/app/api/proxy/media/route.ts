import { NextResponse } from "next/server";
import { isSafeMagmaAssetUrl } from "@/lib/security";
import { requireApi } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await requireApi(req);
  if (g.response) return g.response;
  const { searchParams } = new URL(req.url);
  const url = searchParams.get("url");

  if (!url || !isSafeMagmaAssetUrl(url)) {
    return NextResponse.json(
      { error: "URL aset media tidak diizinkan (hanya host resmi PVMBG/MAGMA via HTTPS)." },
      { status: 400 }
    );
  }

  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!resp.ok) {
      return NextResponse.json({ error: "Media tidak tersedia." }, { status: 404 });
    }
    const contentType = resp.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      return NextResponse.json({ error: "Tipe konten bukan gambar." }, { status: 415 });
    }
    const buf = await resp.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=180",
      },
    });
  } catch {
    return NextResponse.json({ error: "Gagal memuat media dari server MAGMA." }, { status: 504 });
  }
}
