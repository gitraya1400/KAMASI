import { extractRadiusKm, extractRecommendationActions } from "@/lib/siagaops/extractor";

/**
 * M3 — akurasi ekstraksi pada set uji emas berlabel TIM (guide 9). Label dari AI tidak dipakai.
 * Kategori dianggap kena bila kategori label termasuk kategori yang dipicu ekstraktor untuk klausa itu.
 */

export interface KlausaBerlabel {
  klausa: string;
  labelKategori: number;
  labelRadiusKm: number | null;
}

export interface HasilUjiEmas {
  n: number;
  kategoriKena: number;
  radiusTepat: number;
  perKategori: Array<{ kategori: number; n: number; kena: number }>;
  salah: Array<{ klausa: string; label: number; prediksi: number[]; radiusLabel: number | null; radiusPrediksi: number | null }>;
}

export function evaluasiUjiEmas(rows: KlausaBerlabel[]): HasilUjiEmas {
  const per = new Map<number, { n: number; kena: number }>();
  const salah: HasilUjiEmas["salah"] = [];
  let kena = 0;
  let tepat = 0;
  for (const r of rows) {
    // Klausa diuji sendiri; butir 7 (konfirmasi balik) selalu ada, jadi tidak dihitung sebagai prediksi
    const prediksi = Array.from(
      new Set(extractRecommendationActions(r.klausa, null, "VOLCANO").actions.filter((a) => a.taxonomyId !== 7 && a.dasar !== "aturan_gunungapi").map((a) => a.taxonomyId))
    );
    const okKat = prediksi.includes(r.labelKategori as never) || (r.labelKategori === 7 && prediksi.length === 0);
    const rp = extractRadiusKm(r.klausa);
    const okRad = (rp === null && r.labelRadiusKm === null) || (rp !== null && r.labelRadiusKm !== null && Math.abs(rp - r.labelRadiusKm) < 1e-6);
    if (okKat) kena += 1;
    if (okRad) tepat += 1;
    const p = per.get(r.labelKategori) ?? { n: 0, kena: 0 };
    p.n += 1;
    if (okKat) p.kena += 1;
    per.set(r.labelKategori, p);
    if ((!okKat || !okRad) && salah.length < 20) {
      salah.push({ klausa: r.klausa, label: r.labelKategori, prediksi, radiusLabel: r.labelRadiusKm, radiusPrediksi: rp });
    }
  }
  return {
    n: rows.length,
    kategoriKena: kena,
    radiusTepat: tepat,
    perKategori: Array.from(per, ([kategori, v]) => ({ kategori, ...v })).sort((a, b) => a.kategori - b.kategori),
    salah,
  };
}
