import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady } from "@/lib/db";
import { canActKab, requireApi } from "@/lib/auth";
import { writeAudit } from "@/lib/ops/audit";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import { sanitizeTextInput } from "@/lib/security";

export const dynamic = "force-dynamic";

/** Keputusan yang wajib disertai catatan (alasan penolakan atau rujukan ke PVMBG). */
const NEEDS_NOTE = new Set(["ditolak", "perlu_evaluasi_pvmbg"]);

const TeknisSchema = z.object({
  status: z.enum(["terverifikasi", "ditolak", "perlu_evaluasi_pvmbg"]),
  catatan: z.string().trim().max(600).optional().default(""),
});
const KebutuhanSchema = z.object({
  status: z.enum(["terverifikasi", "ditolak"]),
  catatan: z.string().trim().max(600).optional().default(""),
});

/**
 * Verifikasi dua jalur (guide 6, 11.6): ESDM memutuskan status teknis geologi untuk semua wilayah,
 * Pemda memutuskan status kebutuhan hanya di wilayah kerjanya. Status terverifikasi menyalakan penanda V.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, ["esdm", "pemda"]);
  if (g.response) return g.response;
  const { id } = await params;
  const isEsdm = g.session.role === "esdm";

  const parsed = (isEsdm ? TeknisSchema : KebutuhanSchema).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Status verifikasi tidak valid." }, { status: 400 });
  const { status } = parsed.data;
  const catatan = sanitizeTextInput(parsed.data.catatan, 600);
  if (NEEDS_NOTE.has(status) && catatan.length < 3) {
    return NextResponse.json({ error: "Tulis alasannya singkat." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const before = await db.queryOne<{
    id: string;
    kab_code: string;
    kec_name: string;
    status_teknis: string;
    teknis_catatan: string | null;
    status_kebutuhan: string;
    kebutuhan_catatan: string | null;
  }>(
    "SELECT id, kab_code, kec_name, status_teknis, teknis_catatan, status_kebutuhan, kebutuhan_catatan FROM laporan_lapangan WHERE id = $1",
    [id]
  );
  if (!before) return NextResponse.json({ error: "Laporan tidak ditemukan." }, { status: 404 });
  if (!isEsdm && !canActKab(g.session, before.kab_code)) {
    return NextResponse.json({ error: "Laporan ini di luar wilayah kerja Anda." }, { status: 403 });
  }

  const current = isEsdm ? before.status_teknis : before.status_kebutuhan;
  if (current === status) return NextResponse.json({ error: "Status sudah sama." }, { status: 409 });

  const n = isEsdm
    ? await db.execute(
        `UPDATE laporan_lapangan SET status_teknis = $2, teknis_oleh = $3, teknis_at = NOW(), teknis_catatan = $4
          WHERE id = $1 AND status_teknis = $5`,
        [id, status, g.session.email, catatan || null, current]
      )
    : await db.execute(
        `UPDATE laporan_lapangan SET status_kebutuhan = $2, kebutuhan_oleh = $3, kebutuhan_at = NOW(), kebutuhan_catatan = $4
          WHERE id = $1 AND status_kebutuhan = $5`,
        [id, status, g.session.email, catatan || null, current]
      );
  if (n === 0) return NextResponse.json({ error: "Status sudah berubah. Muat ulang." }, { status: 409 });

  const lane = isEsdm ? "teknis" : "kebutuhan";
  await writeAudit(
    db,
    g.session,
    isEsdm ? "VERIFIKASI_TEKNIS" : "VERIFIKASI_KEBUTUHAN",
    "laporan_lapangan",
    id,
    { [`status_${lane}`]: current, catatan: isEsdm ? before.teknis_catatan : before.kebutuhan_catatan },
    { [`status_${lane}`]: status, catatan: catatan || null }
  );
  emitPipelineEvent("laporan_updated", { id, jalur: lane, status, kecamatan: before.kec_name });

  return NextResponse.json({ ok: true, jalur: lane, status });
}
