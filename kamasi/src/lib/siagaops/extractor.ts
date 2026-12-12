import { MATRIX_SOURCE, TINGKAT_KRB_MATRIX } from "@/lib/siagaops/matrix";
import type { StatusName } from "@/lib/siagaops/status";

/**
 * Ekstraktor rekomendasi berbasis aturan tetap (tanpa AI generatif), guide 7.2–7.3.
 * Memecah teks resmi PVMBG (A, apa adanya) menjadi daftar periksa usulan tim (B).
 *
 * Lima aturan B dijaga dengan cara berikut:
 * 1. Pemicu eksplisit — butir hanya muncul bila klausa A memuat kata pemicunya; isi butir
 *    hanya mengutip istilah yang ada di A (atau di matriks tingkat × KRB untuk tingkatnya).
 * 2. Tanpa angka baru — radius dikutip persis seperti tertulis di A ("radius 1.5 km").
 * 3. Tanpa kewajiban baru — setiap butir diawali kata kerja daftar periksa (Periksa, Pastikan,
 *    Teruskan, Catat, Lakukan konfirmasi); perintah mengungsi hanya bila A/matriks menyebutnya.
 * 4. Hanya di kartu — label tetap "Usulan tim, bukan rekomendasi PVMBG"; pesan WA menolak B.
 * 5. Kartu lima unsur — dicek di lib/eval/aturanB.ts.
 * Pemeriksaan otomatisnya ada di src/lib/eval/aturanB.ts.
 */

export type HazardKind = "VOLCANO" | "GROUNDMOVE" | "QUAKE";
export type DasarB = "teks_resmi" | "matriks_permen" | "aturan_gunungapi";

export const LABEL_B = "Usulan tim, bukan rekomendasi PVMBG" as const;

export interface ExtractedActionItem {
  id: string;
  taxonomyId: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  category: string;
  suggestedAction: string;
  actor: string;
  /** Kalimat A (atau baris matriks) yang memicu butir ini, apa adanya. */
  sourceClause: string;
  radiusKm: number | null;
  /** Dasar pemicu; kosong pada data lama = teks resmi. */
  dasar?: DasarB;
  label: typeof LABEL_B;
}

export interface ExtractionResult {
  hasOfficialRecommendation: boolean;
  radiusKm: number | null;
  mentionedKrbZones: string[];
  actions: ExtractedActionItem[];
  notice: string | null;
}

/** Kata kerja pembuka yang sah untuk butir daftar periksa (aturan 3). */
export const KATA_KERJA_DAFTAR_PERIKSA = ["Periksa", "Pastikan", "Teruskan", "Catat", "Lakukan konfirmasi"] as const;

/** Istilah isi kesiapsiagaan; hanya dikutip bila ada di A. Urut dari yang terpanjang. */
const ISTILAH_SIAGA = [
  "banjir lahar",
  "hujan abu",
  "abu vulkanik",
  "awan panas",
  "gas beracun",
  "gempa bumi susulan",
  "gempa susulan",
  "lontaran batu",
  "masker",
  "kacamata",
  "lahar",
  "guguran",
  "tsunami",
] as const;

/** Istilah isi tindak lanjut teknis/penataan; hanya dikutip bila ada di A. */
const ISTILAH_TEKNIS = [
  "penataan ruang",
  "gerakan tanah",
  "tahan gempa",
  "pemeriksaan mandiri",
  "relokasi",
  "lereng",
  "retakan",
  "drainase",
  "longsor",
  "hunian",
  "bangunan",
] as const;

/** Istilah yang menurut guide 7.3 wajib ada di B gunung api bila A memuat larangan radius/kawah/lahar. */
export const ISTILAH_ATURAN_GUNUNGAPI = ["pendaki", "jalur pendakian", "jalur wisata", "lembah sungai berhulu di puncak"] as const;

/** Istilah isi yang tidak boleh muncul di B kecuali tertulis di A atau matriks (diuji di lib/eval). */
export const ISTILAH_ISI_B = [
  ...ISTILAH_SIAGA,
  ...ISTILAH_TEKNIS,
  "mengungsi",
  "evakuasi",
  "pengosongan",
] as const;

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Istilah dari daftar yang muncul di teks (tanpa tumpang tindih: "hujan abu" menutup "abu"). */
function pickTerms(text: string, list: readonly string[]): string[] {
  let rest = text.toLowerCase();
  const found: string[] = [];
  for (const term of list) {
    const re = new RegExp(`\\b${escapeRe(term)}\\b`, "i");
    if (re.test(rest)) {
      found.push(term);
      rest = rest.replace(new RegExp(`\\b${escapeRe(term)}\\b`, "gi"), " ");
    }
  }
  return found;
}

function joinId(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} dan ${items[items.length - 1]}`;
}

const RADIUS_RE = /radius\s*(?:sekitar\s*)?(\d+(?:[.,]\d+)?)\s*(km|kilometer|m|meter)\b/gi;

/**
 * Radius larangan dari teks resmi, dalam km. Mengenali "radius 3 km" dan "radius 500 m"
 * (rekomendasi G. Talang memakai meter). Bila ada beberapa, diambil yang terbesar (paling hati-hati).
 */
export function extractRadiusKm(text: string): number | null {
  const best = findRadius(text);
  return best ? best.km : null;
}

/** Radius terbesar beserta frasa aslinya di A ("radius 1.5 km"), untuk dikutip tanpa diubah. */
function findRadius(text: string): { km: number; phrase: string } | null {
  let best: { km: number; phrase: string } | null = null;
  for (const m of text.matchAll(RADIUS_RE)) {
    const n = Number.parseFloat(m[1].replace(",", "."));
    const km = /^k/i.test(m[2]) ? n : n / 1000;
    if (Number.isFinite(km) && km > 0 && km <= 30 && (best === null || km > best.km)) {
      best = { km, phrase: m[0].replace(/\s+/g, " ") };
    }
  }
  return best;
}

/** Teks radius dengan satuan yang lazim: 0,5 → "500 m", 3 → "3 km". Aman dipakai di klien. */
export function formatRadius(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${String(Number(km.toFixed(2))).replace(".", ",")} km`;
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

const STATUS_BY_LEVEL: Record<number, StatusName> = { 1: "Normal", 2: "Waspada", 3: "Siaga", 4: "Awas" };

/** Baris matriks tingkat × KRB (bagian dari A menurut guide 7.2 aturan 1), sebagai teks. */
export function matrixRowText(statusLevel: number | null | undefined): string | null {
  const name = typeof statusLevel === "number" ? STATUS_BY_LEVEL[statusLevel] : undefined;
  if (!name) return null;
  const row = TINGKAT_KRB_MATRIX[name];
  return `${name}: KRB I — ${row["KRB I"]}; KRB II — ${row["KRB II"]}; KRB III — ${row["KRB III"]} (${MATRIX_SOURCE})`;
}

const PEMICU = {
  larangan: /\b(?:tidak\s+(?:boleh\s+)?(?:memasuki|melakukan\s+(?:kegiatan|aktivitas)|beraktivitas|mendekati|mendaki)|radius|kawah|puncak|pendaki|pendakian|wisatawan|pengunjung|larangan|dilarang)\b/i,
  pengungsian: /\b(?:mengungsi|pengungsian|evakuasi|dikosongkan|kosongkan|pengosongan)\b/i,
  informasi: /\b(?:masyarakat|warga|pemerintah\s+daerah|bpbd|koordinasi|sosialisasi|informasi|terpancing|isu|hoaks|tidak\s+terpengaruh)\b/i,
  siaga: new RegExp(`\\b(?:${ISTILAH_SIAGA.map(escapeRe).join("|")}|waspada|hujan)\\b`, "i"),
  teknis: /\b(?:pos\s+pengamatan|pvmbg|pusat\s+vulkanologi|badan\s+geologi|pemantauan|evaluasi|cek\s+lapangan|seismik)\b/i,
  penataan: new RegExp(`\\b(?:${ISTILAH_TEKNIS.map(escapeRe).join("|")})\\b`, "i"),
  isu: /\b(?:terpancing|isu|hoaks|tidak\s+terpengaruh)\b/i,
  kawahLahar: /\b(?:radius|kawah|lahar|puncak)\b/i,
};

/** Memecah teks A menjadi klausa (butir bernomor/kalimat); dipakai juga untuk set uji emas M3. */
export function splitClauses(text: string): string[] {
  const raw = text
    // Tidak memecah setelah singkatan ("G. Marapi", "Kab. Agam", "No. 12"); butir "(2)" ikut dipecah
    .split(/\n+|(?<=[.;])(?<!\b(?:G|Gn|Gng|Kab|Kec|Kel|Ds|Prov|No|Jl|Sdr|dll|dsb|Tlp)\.)\s*(?=\(\d+\))|(?<=[.;])(?<!\b(?:G|Gn|Gng|Kab|Kec|Kel|Ds|Prov|No|Jl|Sdr|dll|dsb|Tlp)\.)\s+(?=\d+\.|[A-Z])/)
    .map((c) => c.replace(/^(?:rekomendasi\s*:?|\(\d+\)\s*|\d+[.)]\s*|•\s*|-\s*)/i, "").trim())
    .filter((c) => c.length >= 18);
  return raw.length > 0 ? raw : [text];
}

function item(
  taxonomyId: ExtractedActionItem["taxonomyId"],
  category: string,
  suggestedAction: string,
  actor: string,
  sourceClause: string,
  dasar: DasarB,
  radiusKm: number | null = null
): ExtractedActionItem {
  return {
    id: `act-${taxonomyId}${dasar === "teks_resmi" ? "" : `-${dasar}`}`,
    taxonomyId,
    category,
    suggestedAction,
    actor,
    sourceClause: sourceClause.slice(0, 260),
    radiusKm,
    dasar,
    label: LABEL_B,
  };
}

export function extractRecommendationActions(
  officialText: string | null | undefined,
  statusLevel?: number | null,
  hazard: HazardKind = "VOLCANO"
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

  const radius = findRadius(cleaned);
  const mentionedKrbZones = hazard === "VOLCANO" ? extractKrbZones(cleaned, statusLevel) : [];
  const clauses = splitClauses(cleaned);
  const firstMatch = (re: RegExp) => clauses.find((c) => re.test(c));
  const actions: ExtractedActionItem[] = [];

  // 1. Pembatasan aktivitas — mengutip radius persis seperti di A
  const cLarangan = firstMatch(PEMICU.larangan);
  if (cLarangan) {
    const r = findRadius(cLarangan) ?? radius;
    actions.push(
      item(
        1,
        "Pembatasan aktivitas",
        r
          ? `Periksa penerapan larangan dalam ${r.phrase} di lapangan: rambu, pengawasan akses, dan aktivitas warga.`
          : "Periksa penerapan larangan yang disebut rekomendasi resmi di lapangan: rambu, pengawasan akses, dan aktivitas warga.",
        "Pemda & pengelola kawasan",
        cLarangan,
        "teks_resmi",
        r?.km ?? null
      )
    );
  }

  // Aturan tambahan gunung api (guide 7.3): pendaki, jalur wisata, lembah sungai berhulu puncak
  const cKawah = hazard === "VOLCANO" ? firstMatch(PEMICU.kawahLahar) : undefined;
  if (cKawah) {
    actions.push(
      item(
        1,
        "Pembatasan aktivitas",
        "Pastikan larangan itu juga sampai ke pendaki, pengelola jalur pendakian dan jalur wisata, serta warga di lembah sungai berhulu di puncak.",
        "Pemda & pengelola kawasan",
        cKawah,
        "aturan_gunungapi"
      )
    );
  }

  // 2. Siap mengungsi — hanya bila A menyebutnya, atau matriks Siaga/Awas untuk tingkatnya
  const cUngsi = firstMatch(PEMICU.pengungsian);
  if (cUngsi) {
    actions.push(
      item(
        2,
        "Siap mengungsi / evakuasi zona",
        "Periksa kesiapan langkah pengungsian yang disebut rekomendasi resmi; perintahnya tetap di tangan Pemda/BPBD.",
        "Pemda / BPBD",
        cUngsi,
        "teks_resmi"
      )
    );
  } else if (hazard === "VOLCANO" && typeof statusLevel === "number" && statusLevel >= 3) {
    const row = matrixRowText(statusLevel)!;
    const frasa = statusLevel >= 4 ? "segera mengungsi atas perintah pemda" : "mulai siap mengungsi";
    actions.push(
      item(
        2,
        "Siap mengungsi / evakuasi zona",
        `Periksa kesiapan warga KRB II dan KRB III untuk "${frasa}" sesuai matriks tingkat × KRB; perintahnya tetap di tangan Pemda/BPBD.`,
        "Pemda / BPBD",
        row,
        "matriks_permen"
      )
    );
  }

  // 3. Penyampaian informasi ke warga
  const cInfo = firstMatch(PEMICU.informasi);
  if (cInfo) {
    const isu = PEMICU.isu.test(cleaned);
    actions.push(
      item(
        3,
        "Penyampaian informasi ke warga",
        `Teruskan teks rekomendasi resmi apa adanya ke camat, kepala desa/lurah, dan tokoh masyarakat di wilayah terdampak${isu ? ", termasuk imbauan resmi agar tidak terpancing isu" : ""}, tanpa mengubah tingkat status.`,
        "Pemda, aparat desa, relawan atas koordinasi Pemda",
        cInfo,
        "teks_resmi"
      )
    );
  }

  // 4. Kesiapsiagaan — hanya mengutip istilah yang ada di A
  const cSiaga = firstMatch(PEMICU.siaga);
  if (cSiaga) {
    const terms = pickTerms(cleaned, ISTILAH_SIAGA);
    actions.push(
      item(
        4,
        "Kesiapsiagaan",
        terms.length > 0
          ? `Pastikan imbauan resmi tentang ${joinId(terms)} sampai ke warga di wilayah terdampak.`
          : "Pastikan imbauan resmi agar warga tetap waspada sampai apa adanya ke wilayah terdampak.",
        "Pemda & komunitas terdaftar",
        cSiaga,
        "teks_resmi"
      )
    );
  }

  // 5. Pemantauan dan verifikasi teknis
  const cTeknis = firstMatch(PEMICU.teknis);
  if (cTeknis) {
    actions.push(
      item(
        5,
        "Pemantauan dan verifikasi teknis",
        "Catat kontak Pos PGA/PVMBG untuk klarifikasi teknis, dan teruskan temuan lapangan yang sudah terverifikasi untuk dievaluasi.",
        "Pos PGA / tim teknis PVMBG",
        cTeknis,
        "teks_resmi"
      )
    );
  }

  // 6. Relokasi atau penataan ruang — hanya mengutip istilah yang ada di A
  const cTata = firstMatch(PEMICU.penataan);
  if (cTata) {
    const terms = pickTerms(cleaned, ISTILAH_TEKNIS);
    actions.push(
      item(
        6,
        "Relokasi atau penataan ruang",
        `Catat tindak lanjut teknis yang disebut rekomendasi resmi (${joinId(terms)}) untuk ditangani Pemda bersama Badan Geologi.`,
        "Pemda, dengan rekomendasi teknis Badan Geologi",
        cTata,
        "teks_resmi"
      )
    );
  }

  // 7. Konfirmasi balik — selalu ada bila ada rekomendasi resmi aktif
  actions.push(
    item(
      7,
      "Konfirmasi balik",
      "Lakukan konfirmasi penerimaan (T1), tindak lanjut pertama (T2), dan penyelesaian atau kendala (T3) pada kartu tindak lanjut SIAGA OPS.",
      "Pemda (kontak terdaftar)",
      clauses[0],
      "teks_resmi"
    )
  );

  return {
    hasOfficialRecommendation: true,
    radiusKm: radius?.km ?? null,
    mentionedKrbZones,
    actions,
    notice: null,
  };
}
