import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { checkSameOrigin, getOpsSession } from "@/lib/auth";
import { stripImageExifMetadata, validateImageMagicBytes } from "@/lib/security";

export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");

export async function GET(req: Request) {
  const session = await getOpsSession();
  if (!session) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const file = searchParams.get("file") || "";
  if (!/^[a-f0-9-]+\.(jpg|png)$/.test(file)) {
    return NextResponse.json({ error: "Nama berkas tidak valid." }, { status: 400 });
  }

  const target = path.resolve(UPLOAD_DIR, file);
  if (!target.startsWith(UPLOAD_DIR) || !fs.existsSync(target)) {
    return NextResponse.json({ error: "Berkas tidak ditemukan." }, { status: 404 });
  }

  const buf = fs.readFileSync(target);
  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": file.endsWith(".png") ? "image/png" : "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    },
  });
}

export async function POST(req: Request) {
  if (!checkSameOrigin(req)) {
    return NextResponse.json({ error: "Origin permintaan tidak sah." }, { status: 403 });
  }
  const session = await getOpsSession();
  if (!session) {
    return NextResponse.json(
      { error: "Unggah foto lapangan hanya diizinkan setelah login." },
      { status: 401 }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Format multipart/form-data tidak valid." }, { status: 400 });
  }

  if (formData.get("consent") !== "true") {
    return NextResponse.json(
      { error: "Persetujuan pelapor wajib diberikan sebelum mengunggah foto lapangan." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Berkas gambar tidak ditemukan." }, { status: 400 });
  }

  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "Ukuran berkas harus antara 1 byte hingga 5 MB." }, { status: 400 });
  }

  const rawBuf = Buffer.from(await file.arrayBuffer());
  const detectedMime = validateImageMagicBytes(rawBuf);
  if (!detectedMime) {
    return NextResponse.json(
      { error: "Hanya gambar JPEG atau PNG yang sah (divalidasi via magic bytes)." },
      { status: 400 }
    );
  }

  // Hapus EXIF / metadata teks sebelum menyimpan ke disk (Bagian 13)
  const sanitizedBuf = stripImageExifMetadata(rawBuf, detectedMime);

  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }

  const ext = detectedMime === "image/png" ? "png" : "jpg";
  const safeName = `${crypto.randomUUID()}.${ext}`;
  const outPath = path.resolve(UPLOAD_DIR, safeName);
  fs.writeFileSync(outPath, sanitizedBuf);

  return NextResponse.json({
    ok: true,
    fileName: safeName,
    mimeType: detectedMime,
    exifStripped: true,
    originalBytes: rawBuf.length,
    savedBytes: sanitizedBuf.length,
  });
}
