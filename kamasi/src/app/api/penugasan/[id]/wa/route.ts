import { NextResponse } from "next/server";
import { ensureDatabaseReady, parseJsonField } from "@/lib/db";
import { canActKab, isProvinsiSession, requireApi } from "@/lib/auth";
import { getServerConfig } from "@/lib/env";
import { writeAudit } from "@/lib/ops/audit";
import { loadLembarById } from "@/lib/ops/penugasan";
import { assertNoUsulanB, buildWaMessage, normalizeWaNumber, waLink } from "@/lib/ops/wa";
import { extractRecommendationActions, type ExtractedActionItem, type HazardKind } from "@/lib/siagaops/extractor";

export const dynamic = "force-dynamic";

/**
 * Membuat pesan WhatsApp untuk satu penugasan (guide F5, 7.5). Server hanya menyusun teks dan tautan wa.me;
 * pengiriman tetap dilakukan petugas Pemda dari WhatsApp-nya sendiri. Setiap pesan dicatat di pesan_wa.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, ["pemda"]);
  if (g.response) return g.response;
  if (isProvinsiSession(g.session)) {
    return NextResponse.json({ error: "Pemda Provinsi hanya memantau; pengiriman pesan tugas dilakukan oleh Pemda Kab/Kota." }, { status: 403 });
  }
  const { id } = await params;

  const db = await ensureDatabaseReady();
  const row = await db.queryOne<{
    id: string;
    status: string;
    relawan_name: string;
    wa_number: string | null;
    tugas_id: string;
    judul: string;
    deskripsi_tugas: string;
    kab_code: string;
    kab_name: string;
    kec_name: string | null;
    lat: number | null;
    lon: number | null;
    zona_krb: string | null;
    zona_sumber: "magma" | "estimasi" | null;
    lembar_id: string | null;
    tugas_status: string;
    is_simulation: boolean;
    extracted_actions: unknown;
  }>(
    `SELECT p.id, p.status, u.name AS relawan_name, u.wa_number, t.id AS tugas_id, t.judul, t.deskripsi_tugas,
            t.kab_code, t.kab_name, t.kec_name, t.lat, t.lon, t.zona_krb, t.zona_sumber, t.lembar_id, t.status AS tugas_status,
            t.is_simulation, l.extracted_actions
       FROM penugasan p
       JOIN ops_users u ON u.id = p.relawan_id
       JOIN tugas_relawan t ON t.id = p.tugas_id
       LEFT JOIN lembar_rekomendasi l ON l.id = t.lembar_id
      WHERE p.id = $1`,
    [id]
  );
  if (!row) return NextResponse.json({ error: "Penugasan tidak ditemukan." }, { status: 404 });
  if (!canActKab(g.session, row.kab_code)) return NextResponse.json({ error: "Penugasan ini di luar wilayah kerja Anda." }, { status: 403 });
  if (!["diminta", "diterima", "berjalan"].includes(row.status)) {
    return NextResponse.json({ error: "Pesan hanya untuk penugasan yang masih aktif." }, { status: 409 });
  }
  if (row.tugas_status === "selesai" || row.tugas_status === "ditutup") {
    return NextResponse.json({ error: "Tugas sudah ditutup." }, { status: 409 });
  }
  const lembar = row.lembar_id ? await loadLembarById(db, row.lembar_id) : null;
  if (!lembar) return NextResponse.json({ error: "Tugas ini belum terkait rekomendasi resmi." }, { status: 409 });

  const base = getServerConfig().publicBaseUrl || new URL(req.url).origin;
  const isi = buildWaMessage({
    pemda: g.session.institution,
    relawan: row.relawan_name,
    tugas: {
      id: row.tugas_id,
      judul: row.judul,
      deskripsi: row.deskripsi_tugas,
      kecName: row.kec_name,
      kabName: row.kab_name,
      lat: row.lat,
      lon: row.lon,
      zonaKrb: row.zona_krb,
      zonaSumber: row.zona_sumber,
    },
    lembar: {
      title: lembar.title,
      status: lembar.status,
      officialText: lembar.officialText,
      officialNumber: lembar.officialNumber,
      shareUrl: lembar.shareUrl,
      t0: lembar.t0,
    },
    klausaLarangan: lembar.klausaLarangan,
    klausaWaspada: lembar.klausaWaspada,
    laporUrl: `${base}/relawan?tugas=${encodeURIComponent(row.tugas_id)}`,
    isSimulation: row.is_simulation || lembar.isSimulation,
  });

  try {
    assertNoUsulanB(isi, [
      ...parseJsonField<ExtractedActionItem[]>(row.extracted_actions, []),
      ...extractRecommendationActions(lembar.officialText, lembar.statusLevel, lembar.hazard as HazardKind).actions,
    ]);
  } catch {
    return NextResponse.json({ error: "Pesan dibatalkan: memuat usulan tim, bukan teks resmi." }, { status: 422 });
  }

  const nomor = normalizeWaNumber(row.wa_number);
  const tautan = waLink(nomor, isi);
  await db.execute("INSERT INTO pesan_wa (penugasan_id, isi_pesan, tautan_wa, dibuat_oleh, dibuat_at) VALUES ($1, $2, $3, $4, NOW())", [
    id,
    isi,
    tautan,
    g.session.email,
  ]);
  await writeAudit(db, g.session, "PESAN_WA_DIBUAT", "penugasan", id, null, { relawan: row.relawan_name, ada_nomor: Boolean(nomor) });

  return NextResponse.json({ ok: true, isi, tautan, adaNomor: Boolean(nomor) });
}
