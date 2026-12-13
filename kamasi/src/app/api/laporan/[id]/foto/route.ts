import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { canReadKab, requireApi } from "@/lib/auth";
import { UPLOAD_DIR } from "@/lib/ops/penugasan";

export const dynamic = "force-dynamic";

/** Foto laporan hanya untuk ESDM, Pemda di wilayah laporan, dan pelapornya sendiri. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, ["esdm", "pemda", "relawan"]);
  if (g.response) return g.response;
  const { id } = await params;

  const db = await ensureDatabaseReady();
  const r = await db.queryOne<{ reporter_id: string; kab_code: string; photo_path: string | null; photo_consent: boolean }>(
    "SELECT reporter_id, kab_code, photo_path, photo_consent FROM laporan_lapangan WHERE id = $1",
    [id]
  );
  const allowed = r && (g.session.role === "relawan" ? r.reporter_id === g.session.id : canReadKab(g.session, r.kab_code));
  if (!r || !allowed || !r.photo_path || !r.photo_consent || !/^[a-f0-9-]+\.(jpg|png)$/.test(r.photo_path)) {
    return NextResponse.json({ error: "Foto tidak ditemukan." }, { status: 404 });
  }

  const target = path.resolve(UPLOAD_DIR, r.photo_path);
  if (!target.startsWith(UPLOAD_DIR + path.sep)) return NextResponse.json({ error: "Foto tidak ditemukan." }, { status: 404 });
  let buf: Buffer | null = null;
  let mimeType = r.photo_path.endsWith(".png") ? "image/png" : "image/jpeg";
  if (!process.env.VERCEL) {
    try {
      buf = await fs.readFile(target);
    } catch {
      buf = null;
    }
  }
  if (!buf) {
    const stored = await db.queryOne<{ mime_type: string; bytes: Buffer }>(
      "SELECT mime_type, bytes FROM laporan_foto WHERE photo_path = $1",
      [r.photo_path]
    );
    if (!stored?.bytes) {
      return NextResponse.json({ error: "Foto tidak ditemukan." }, { status: 404 });
    }
    buf = Buffer.isBuffer(stored.bytes) ? stored.bytes : Buffer.from(stored.bytes);
    mimeType = stored.mime_type || mimeType;
  }
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": mimeType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    },
  });
}
