/**
 * F1 — Ekstraktor Rekomendasi Berbasis Aturan Deterministik (Tanpa AI Generatif).
 * Memecah teks rekomendasi resmi PVMBG (Tindakan A, verbatim) menjadi daftar periksa
 * usulan tindakan (Tindakan B) berdasarkan taksonomi 7 kelas (Bagian 7.2 & 7.3).
 * Aturan keras: Tanpa dasar teks resmi, tidak ada usulan tindakan.
 */

export interface ExtractedActionItem {
  id: string;
  taxonomyId: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  category: string;
  suggestedAction: string;
  actor: string;
  sourceClause: string;
  radiusKm: number | null;
  label: "Usulan tim, bukan rekomendasi PVMBG";
}

export interface ExtractionResult {
  hasOfficialRecommendation: boolean;
  radiusKm: number | null;
  mentionedKrbZones: string[];
  actions: ExtractedActionItem[];
  notice: string | null;
}

const TAXONOMY_RULES: Array<{
  taxonomyId: 1 | 2 | 3 | 4 | 5 | 6;
  category: string;
  regex: RegExp;
  actor: string;
  buildAction: (clause: string, radiusKm: number | null) => string;
}> = [
  {
    taxonomyId: 1,
    category: "Pembatasan aktivitas",
    regex: /\b(tidak\s+(?:memasuki|melakukan\s+kegiatan|beraktivitas|mendekati)|radius|kawah|puncak|pendaki|wisatawan|pengunjung|larangan)\b/i,
    actor: "Pemda & Pengelola Kawasan",
    buildAction: (_clause, radiusKm) =>
      radiusKm
        ? `Verifikasi rambu larangan, batas akses jalur wisata/pendakian, dan aktivitas masyarakat dalam radius ${radiusKm} km dari pusat erupsi/kawah.`
        : "Verifikasi pembatasan akses, rambu larangan kawasan kawah/puncak, dan penutupan jalur yang disebut dalam rekomendasi resmi.",
  },
  {
    taxonomyId: 2,
    category: "Pengosongan atau evakuasi zona",
    regex: /\b(sungai|lembah|aliran\s+lahar|lahar|awan\s+panas|guguran|mengungsi|kosongkan|pengosongan|krb\s*(?:iii|ii|3|2)|bantaran)\b/i,
    actor: "Pemda / BPBD",
    buildAction: () =>
      "Periksa daftar permukiman di lembah/bantaran sungai berhulu puncak serta zona KRB terdampak untuk kesiapan pengosongan/evakuasi sesuai kewenangan Pemda/BPBD.",
  },
  {
    taxonomyId: 3,
    category: "Penyampaian informasi ke warga",
    regex: /\b(masyarakat|pemerintah\s+daerah|koordinasi|sosialisasi|informasi|terpancing|isu|hoaks|tidak\s+terpengaruh)\b/i,
    actor: "Pemda, Aparat Desa, & Relawan (atas koordinasi Pemda)",
    buildAction: () =>
      "Teruskan teks rekomendasi resmi apa adanya ke camat, wali nagari/lurah, dan tokoh masyarakat di wilayah terdampak tanpa mengubah tingkat status.",
  },
  {
    taxonomyId: 4,
    category: "Kesiapsiagaan",
    regex: /\b(masker|hujan\s+abu|abu\s+vulkanik|kacamata|hujan|waspada|kesiapsiagaan|saluran\s+pernapasan)\b/i,
    actor: "Pemda & Komunitas Terdaftar",
    buildAction: () =>
      "Siagakan imbauan pelindung pernapasan (masker/kacamata) saat potensi hujan abu serta pemantauan curah hujan pada alur sungai rawan lahar.",
  },
  {
    taxonomyId: 5,
    category: "Pemantauan dan verifikasi teknis",
    regex: /\b(pos\s+pengamatan|pvmbg|pusat\s+vulkanologi|badan\s+geologi|pemantauan|evaluasi|cek\s+lapangan|seismik)\b/i,
    actor: "Pos PGA / Tim Teknis PVMBG",
    buildAction: () =>
      "Buka kanal klarifikasi teknis dengan Pos PGA/PVMBG dan eskalasikan temuan anomali lapangan terverifikasi untuk evaluasi teknis.",
  },
  {
    taxonomyId: 6,
    category: "Relokasi atau penataan ruang",
    regex: /\b(relokasi|penataan\s+ruang|lereng|retakan|drainase|longsor|gerakan\s+tanah|hunian|bangunan|tahan\s+gempa)\b/i,
    actor: "Pemda (dengan acuan rekomendasi teknis Badan Geologi)",
    buildAction: () =>
      "Catat kebutuhan tindak lanjut teknis penataan lereng, drainase, pemeriksaan struktur bangunan, atau rencana relokasi mengacu pada rekomendasi Badan Geologi.",
  },
];

export function extractRadiusKm(text: string): number | null {
  const m = text.match(/radius\s*(?:sekitar\s*)?(\d+(?:[.,]\d+)?)\s*(?:km|kilometer)/i);
  if (!m) return null;
  const val = Number.parseFloat(m[1].replace(",", "."));
  return Number.isFinite(val) && val > 0 && val <= 30 ? val : null;
}

export function extractKrbZones(text: string, statusLevel?: number | null): string[] {
  const zones = new Set<string>();
  if (/\bkrb\s*(?:iii|3)\b/i.test(text)) zones.add("KRB III");
  if (/\bkrb\s*(?:ii|2)\b/i.test(text)) zones.add("KRB II");
  if (/\bkrb\s*(?:i|1)\b(?!\s*i)/i.test(text)) zones.add("KRB I");

  if (zones.size === 0 && typeof statusLevel === "number") {
    if (statusLevel >= 4) {
      zones.add("KRB III");
      zones.add("KRB II");
      zones.add("KRB I");
    } else if (statusLevel === 3) {
      zones.add("KRB III");
      zones.add("KRB II");
    } else if (statusLevel === 2) {
      zones.add("KRB III");
    }
  }
  return Array.from(zones);
}

export function extractRecommendationActions(
  officialText: string | null | undefined,
  statusLevel?: number | null
): ExtractionResult {
  const cleaned = (officialText || "").trim();
  if (!cleaned) {
    return {
      hasOfficialRecommendation: false,
      radiusKm: null,
      mentionedKrbZones: [],
      actions: [],
      notice: "Belum ada rekomendasi resmi — tanpa dasar resmi, sistem tidak membentuk usulan tindakan.",
    };
  }

  const radiusKm = extractRadiusKm(cleaned);
  const mentionedKrbZones = extractKrbZones(cleaned, statusLevel);

  // Pecah menjadi kalimat/butir bernomor untuk ketelusuran ke klausa asli
  const rawClauses = cleaned
    .split(/\n+|(?<=[.;])\s+(?=\d+\.|[A-Z])/)
    .map((c) => c.replace(/^(?:rekomendasi\s*:?|\d+[.)]\s*|•\s*|-\s*)/i, "").trim())
    .filter((c) => c.length >= 18);

  const clauses = rawClauses.length > 0 ? rawClauses : [cleaned];
  const actions: ExtractedActionItem[] = [];
  const usedTaxonomy = new Set<number>();

  for (const clause of clauses) {
    const clauseRadius = extractRadiusKm(clause) ?? radiusKm;
    for (const rule of TAXONOMY_RULES) {
      if (usedTaxonomy.has(rule.taxonomyId)) continue;
      if (rule.regex.test(clause)) {
        usedTaxonomy.add(rule.taxonomyId);
        actions.push({
          id: `act-${rule.taxonomyId}`,
          taxonomyId: rule.taxonomyId,
          category: rule.category,
          suggestedAction: rule.buildAction(clause, clauseRadius),
          actor: rule.actor,
          sourceClause: clause.slice(0, 260),
          radiusKm: rule.taxonomyId === 1 ? clauseRadius : null,
          label: "Usulan tim, bukan rekomendasi PVMBG",
        });
      }
    }
  }

  // Butir 7 (Konfirmasi balik) selalu dilampirkan jika ada rekomendasi resmi aktif
  actions.push({
    id: "act-7",
    taxonomyId: 7,
    category: "Konfirmasi balik",
    suggestedAction:
      "Lakukan konfirmasi penerimaan (T1), tindak lanjut pertama (T2), dan penyelesaian atau kendala (T3) pada kartu tindak lanjut SIAGA OPS.",
    actor: "Pemda (Kontak Terdaftar)",
    sourceClause: clauses[0].slice(0, 220),
    radiusKm: null,
    label: "Usulan tim, bukan rekomendasi PVMBG",
  });

  return {
    hasOfficialRecommendation: true,
    radiusKm,
    mentionedKrbZones,
    actions,
    notice: null,
  };
}
