import { NextResponse } from "next/server";
import { isSafeMagmaAssetUrl } from "@/lib/security";
import { requireApi } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ALLOWED_IMAGE_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB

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
    const resp = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) {
      return NextResponse.json({ error: "Media tidak tersedia." }, { status: 404 });
    }
    const rawContentType = (resp.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!ALLOWED_IMAGE_MIME.has(rawContentType)) {
      return NextResponse.json({ error: "Tipe konten gambar tidak diizinkan." }, { status: 415 });
    }
    const declaredLen = Number(resp.headers.get("content-length") || "0");
    if (Number.isFinite(declaredLen) && declaredLen > MAX_MEDIA_BYTES) {
      return NextResponse.json({ error: "Ukuran media melebihi batas." }, { status: 413 });
    }
    const buf = await resp.arrayBuffer();
    if (buf.byteLength > MAX_MEDIA_BYTES) {
      return NextResponse.json({ error: "Ukuran media melebihi batas." }, { status: 413 });
    }
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": rawContentType === "image/jpg" ? "image/jpeg" : rawContentType,
        "Cache-Control": "private, max-age=180",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
      },
    });
  } catch {
    return NextResponse.json({ error: "Gagal memuat media dari server MAGMA." }, { status: 504 });
  }
}
