import { NextResponse } from "next/server";
import { ensureDatabaseReady, parseJsonField } from "@/lib/db";
import { readScope, requireApi } from "@/lib/auth";
import { loadOpsBoard, type AffectedArea } from "@/lib/ops/queue";
import { extractRadiusKm, extractRecommendationActions, type HazardKind } from "@/lib/siagaops/extractor";
import { TINGKAT_KRB_MATRIX, MATRIX_SOURCE } from "@/lib/siagaops/matrix";
import { statusTextFromLevel } from "@/lib/siagaops/status";

export const dynamic = "force-dynamic";

/** Kartu tindak lanjut lengkap (5 unsur, A apa adanya, B berlabel) + bahan ringkasan satu halaman. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, ["esdm", "pemda"]);
  if (g.response) return g.response;
  const { id } = await params;
  const scope = readScope(g.session);
  const db = await ensureDatabaseReady();

  const l = await db.queryOne<{
    id: string;
    source_type: string;
    source_id: string;
    hazard_type: string;
    volcano_code: string | null;
    title: string;
    status_label: string;
    status_level: number | null;
    official_text: string;
    official_number: string | null;
    official_share_url: string | null;
    extracted_actions: unknown;
    affected_areas: unknown;
    t0_issued_at: string;
    berlaku_sampai: string | null;
    is_active: boolean;
    is_simulation: boolean;
  }>("SELECT * FROM lembar_rekomendasi WHERE id = $1", [id]);
  if (!l) return NextResponse.json({ error: "Lembar tidak ditemukan." }, { status: 404 });

  const areas = parseJsonField<AffectedArea[]>(l.affected_areas, []);
  if (scope !== null && !areas.some((a) => scope.includes(a.kab_code))) {
    return NextResponse.json({ error: "Lembar ini di luar wilayah kerja Anda." }, { status: 403 });
  }

  const board = await loadOpsBoard(db, scope);
  const items = board.items.filter((i) => i.lembarId === id);
  const volcano = l.volcano_code
    ? await db.queryOne<{ name: string; status_level: number }>("SELECT name, status_level FROM volcanoes WHERE code = $1", [l.volcano_code])
    : null;

  const reports = await db.query<{
    id: string;
    kec_name: string | null;
    kab_name: string | null;
    condition_summary: string;
    needs_list: unknown;
    urgency: string;
    status_teknis: string;
    status_kebutuhan: string;
    created_at: string;
  }>(
    `SELECT id, kec_name, kab_name, condition_summary, needs_list, urgency, status_teknis, status_kebutuhan, created_at
       FROM laporan_lapangan
      WHERE (lembar_id = $1 OR created_at >= $2)
        AND (status_teknis = 'terverifikasi' OR status_kebutuhan = 'terverifikasi')
        AND ($3::text[] IS NULL OR kab_code = ANY($3::text[]))
      ORDER BY created_at DESC`,
    [id, l.t0_issued_at, scope]
  );

  const status = l.hazard_type === "VOLCANO" ? statusTextFromLevel(l.status_level) : null;

  return NextResponse.json({
    lembar: {
      id: l.id,
      title: l.title,
      hazardType: l.hazard_type,
      volcanoCode: l.volcano_code,
      volcanoName: volcano?.name ?? null,
      status,
      statusLabel: l.status_label,
      t0: l.t0_issued_at,
      berlakuSampai: l.berlaku_sampai,
      isActive: l.is_active,
      isSimulation: l.is_simulation,
      source: {
        type: l.source_type,
        number: l.official_number,
        url: l.official_share_url,
        name: "MAGMA Indonesia, PVMBG",
      },
      officialText: l.official_text,
      radiusKm: extractRadiusKm(l.official_text),
      areas,
    },
    matrix: status ? { status, row: TINGKAT_KRB_MATRIX[status], source: MATRIX_SOURCE } : null,
    // B dihitung ulang dari teks A dengan aturan terbaru (kolom tersimpan = catatan saat T0)
    usulanB: extractRecommendationActions(l.official_text, l.status_level, l.hazard_type as HazardKind).actions,
    items,
    reports: reports.map((r) => ({ ...r, needs_list: parseJsonField<string[]>(r.needs_list, []) })),
    canAct: g.session.role === "pemda",
  });
}
