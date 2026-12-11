import { NextResponse } from "next/server";
import { ensureDatabaseReady, parseJsonField } from "@/lib/db";
import { getOpsSession } from "@/lib/auth";
import { getDataFreshness } from "@/lib/magma/sync";
import { computePriorityBoard } from "@/lib/siagaops/priority";
import { getCommunicationDashboardMetrics } from "@/lib/siagaops/metrics";

export const dynamic = "force-dynamic";

/**
 * F7 — Ringkasan Keputusan (1 Halaman) untuk rapat koordinasi daerah:
 * menyatukan rekomendasi resmi (verbatim A), usulan tindakan (B), wilayah prioritas,
 * laporan terverifikasi, serta status konfirmasi T1–T3.
 */
export async function GET() {
  const session = await getOpsSession();
  if (!session) {
    return NextResponse.json(
      { error: "Autentikasi diperlukan untuk menyusun Ringkasan Keputusan 1 Halaman." },
      { status: 401 }
    );
  }

  const db = await ensureDatabaseReady();
  const [freshness, activeLembar, verifiedReports, priorityBoard, commMetrics] = await Promise.all([
    getDataFreshness(),
    db.query<Record<string, unknown>>(
      "SELECT * FROM lembar_rekomendasi WHERE is_active = TRUE ORDER BY t0_issued_at DESC LIMIT 5"
    ),
    db.query<Record<string, unknown>>(
      `
      SELECT id, kab_name, kec_name, hazard_type, condition_summary, needs_list, urgency, verified_by, verified_role, verified_at
      FROM laporan_lapangan
      WHERE verification_status = 'terverifikasi'
      ORDER BY verified_at DESC
      LIMIT 8
      `
    ),
    computePriorityBoard({ weightMode: "roc" }),
    getCommunicationDashboardMetrics(),
  ]);

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    generatedBy: {
      name: session.name,
      role: session.role,
      institution: session.institution,
    },
    freshness,
    activeLembar: activeLembar.map((l) => ({
      ...l,
      extracted_actions: parseJsonField(l.extracted_actions, []),
      affected_areas: parseJsonField(l.affected_areas, []),
    })),
    topPriorityRegions: priorityBoard.rows.filter((r) => r.pintu === 1).slice(0, 6),
    priorityWeights: priorityBoard.weights,
    sensitivity: priorityBoard.sensitivity,
    verifiedReports: verifiedReports.map((r) => ({
      ...r,
      needs_list: parseJsonField<string[]>(r.needs_list, []),
    })),
    communicationSummary: commMetrics.summary,
    overdueList: commMetrics.overdueList,
    decisionNotice:
      "Dokumen ini mempercepat rapat koordinasi awal berdasarkan rekomendasi resmi MAGMA PVMBG. Kewenangan anggaran, evakuasi, pengerahan, dan status tanggap darurat tetap sepenuhnya di tangan Pemda/BPBD.",
  });
}
