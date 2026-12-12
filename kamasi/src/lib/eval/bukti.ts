import { parseJsonField, type DbExecutor } from "@/lib/db";
import { extractRecommendationActions, type HazardKind } from "@/lib/siagaops/extractor";
import fs from "node:fs";
import path from "node:path";
import { auditAturanB, auditLimaUnsur, auditPesanTersimpan, type TeksA } from "@/lib/eval/aturanB";
import { evaluasiUjiEmas } from "@/lib/eval/ujiEmas";

/**
 * Bahan tab "Bukti" di dasbor ESDM: pemeriksaan aturan B atas semua teks resmi yang tersimpan
 * (VAR terbaru per gunung, rekomendasi gerakan tanah, kajian gempa, dan teks lembar).
 */
export async function loadBuktiAturanB(db: DbExecutor) {
  const vars = await db.query<{ volcano_code: string; name: string | null; status_level: number | null; rekomendasi: string | null; noticenumber: string }>(
    `SELECT DISTINCT ON (r.volcano_code) r.volcano_code, v.name, v.status_level, r.rekomendasi, r.noticenumber
       FROM var_reports r LEFT JOIN volcanoes v ON v.code = r.volcano_code
      ORDER BY r.volcano_code, r.tanggal DESC NULLS LAST, r.noticenumber DESC`
  );
  const gm = await db.query<{ id: string; judul: string; rekomendasi: string | null }>(
    "SELECT id, judul, rekomendasi FROM ground_movements WHERE rekomendasi IS NOT NULL"
  );
  const gempa = await db.query<{ id: string; judul: string; rekomendasi_text: string | null }>(
    "SELECT id, judul, rekomendasi_text FROM quake_studies WHERE rekomendasi_text IS NOT NULL"
  );
  const lembar = await db.query<{
    id: string;
    title: string;
    hazard_type: string;
    status_level: number | null;
    official_text: string;
    official_number: string | null;
    official_share_url: string | null;
    source_id: string;
    volcano_code: string | null;
    affected_areas: unknown;
    t0_issued_at: string | null;
  }>(
    `SELECT id, title, hazard_type, status_level, official_text, official_number, official_share_url, source_id,
            volcano_code, affected_areas, t0_issued_at
       FROM lembar_rekomendasi`
  );

  const texts: TeksA[] = [
    ...vars.map((v) => ({
      id: `var-${v.volcano_code}-${v.noticenumber}`,
      sumber: "VAR" as const,
      nama: `VAR ${v.name ?? v.volcano_code}`,
      hazard: "VOLCANO" as const,
      level: v.status_level,
      text: v.rekomendasi ?? "",
    })),
    ...gm.map((g) => ({ id: `gt-${g.id}`, sumber: "GERAKAN_TANAH" as const, nama: g.judul, hazard: "GROUNDMOVE" as const, level: null, text: g.rekomendasi ?? "" })),
    ...gempa.map((q) => ({ id: `gempa-${q.id}`, sumber: "GEMPA" as const, nama: q.judul, hazard: "QUAKE" as const, level: null, text: q.rekomendasi_text ?? "" })),
  ];
  // Teks lembar yang belum terwakili (mis. lembar simulasi) ikut diperiksa
  const seen = new Set(texts.map((t) => t.text.replace(/\s+/g, " ").trim()));
  for (const l of lembar) {
    const key = l.official_text.replace(/\s+/g, " ").trim();
    if (seen.has(key)) continue;
    seen.add(key);
    texts.push({ id: `lembar-${l.id}`, sumber: "LEMBAR", nama: l.title, hazard: l.hazard_type as HazardKind, level: l.status_level, text: l.official_text });
  }

  const audit = auditAturanB(texts);
  const limaUnsur = auditLimaUnsur(
    lembar.map((l) => ({
      id: l.id,
      nama: l.title,
      hazard: l.hazard_type,
      officialText: l.official_text,
      areas: parseJsonField<unknown[]>(l.affected_areas, []).length,
      volcanoCode: l.volcano_code,
      t0: l.t0_issued_at,
      sumber: l.official_number || l.official_share_url || l.source_id || null,
    }))
  );

  const pesan = await db.query<{ id: string; isi_pesan: string; official_text: string | null; status_level: number | null; hazard_type: string | null; extracted_actions: unknown }>(
    `SELECT w.id, w.isi_pesan, l.official_text, l.status_level, l.hazard_type, l.extracted_actions
       FROM pesan_wa w
       JOIN penugasan p ON p.id = w.penugasan_id
       JOIN tugas_relawan t ON t.id = p.tugas_id
       LEFT JOIN lembar_rekomendasi l ON l.id = t.lembar_id`
  );
  const pesanTersimpan = auditPesanTersimpan(
    pesan.map((p) => ({
      id: p.id,
      isi: p.isi_pesan,
      usulanB: [
        ...parseJsonField<Array<{ suggestedAction: string }>>(p.extracted_actions, []),
        ...(p.official_text ? extractRecommendationActions(p.official_text, p.status_level, (p.hazard_type ?? "VOLCANO") as HazardKind).actions : []),
      ],
    }))
  );

  const perSumber = (["VAR", "GERAKAN_TANAH", "GEMPA", "LEMBAR"] as const).map((s) => ({
    sumber: s,
    jumlah: texts.filter((t) => t.sumber === s && t.text.trim()).length,
  }));

  // Set uji emas M3: label dari tim (tabel uji_emas_klausa); kandidat dari data/ujiemas/kandidat_klausa.csv
  const emas = await db.query<{ klausa: string; label_kategori: number; label_radius_km: number | null }>(
    "SELECT klausa, label_kategori, label_radius_km FROM uji_emas_klausa"
  );
  let kandidat = 0;
  try {
    kandidat = fs.readFileSync(path.resolve(process.cwd(), "data", "ujiemas", "kandidat_klausa.csv"), "utf8").trim().split(/\r?\n/).length - 1;
  } catch {
    kandidat = 0;
  }
  const ujiEmas = {
    kandidat,
    berlabel: emas.length,
    hasil: emas.length > 0
      ? evaluasiUjiEmas(emas.map((e) => ({ klausa: e.klausa, labelKategori: e.label_kategori, labelRadiusKm: e.label_radius_km })))
      : null,
  };

  return {
    ...audit,
    ujiEmas,
    aturan: [...audit.aturan.slice(0, 4), limaUnsur, ...audit.aturan.slice(4)],
    limaUnsurTanpaWilayah: limaUnsur.tanpaWilayah,
    pesanTersimpan,
    perSumber,
  };
}

export type BuktiAturanB = Awaited<ReturnType<typeof loadBuktiAturanB>>;
