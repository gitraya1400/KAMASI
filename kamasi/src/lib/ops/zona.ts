import type { DbExecutor } from "@/lib/db";
import { analyzeLocation } from "@/lib/geo/mylocation";
import { extractRadiusKm, formatRadius } from "@/lib/siagaops/extractor";
import { TINGKAT_KRB_MATRIX, type KrbZone } from "@/lib/siagaops/matrix";
import { statusTextFromLevel, type StatusName } from "@/lib/siagaops/status";
import { haversineKm } from "@/lib/security";

/**
 * Guardrail zona larangan untuk titik tugas relawan (guide 7.5 & 11.6 halaman 3).
 * Dasarnya hanya teks resmi A dan matriks tingkat × KRB (Permen ESDM 15/2011), bukan aturan karangan tim.
 *
 *  - blokir     : titik di dalam radius larangan A, KRB III saat Siaga, KRB mana pun saat Awas,
 *                 atau A menyatakan KRB III dilarang dan titik ada di KRB III.
 *  - peringatan : KRB yang menurut matriks perlu kewaspadaan/siap mengungsi, atau zona tidak dapat ditentukan.
 *  - aman       : di luar radius dan zona tidak menuntut pembatasan.
 * Larangan sektor/lembah sungai tidak dapat diperiksa otomatis, jadi selalu ditampilkan sebagai pengingat.
 */

/**
 * Kunci pencocokan nama gunung antara layanan zona MAGMA (my-location) dan daftar gunung api.
 * Ejaan bisa beda spasi ("BURNI TELONG" vs "Bur Ni Telong") atau beda nama ("LEWOTOLO" vs "Ili Lewotolok").
 */
const ALIAS_GUNUNG: Record<string, string> = {
  ILEBOLENG: "ILIBOLENG",
  LEWOTOLO: "ILILEWOTOLOK",
};

export function kunciGunung(nama: string): string {
  const k = nama.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return ALIAS_GUNUNG[k] ?? k;
}

export type ZoneLevel = "aman" | "peringatan" | "blokir";

export interface ZoneCheck {
  level: ZoneLevel;
  alasan: string[];
  /** Kalimat A yang memuat larangan (apa adanya) */
  klausaLarangan: string[];
  /** Kalimat A tentang lembah/sungai/lahar yang tidak dapat dicek otomatis */
  klausaWaspada: string[];
  zonaKrb: KrbZone | null;
  zonaSumber: "magma" | "estimasi" | null;
  matriks: string | null;
  status: StatusName | null;
  radiusKm: number | null;
  jarakKm: number | null;
  volcano: { code: string; name: string; lat: number; lon: number } | null;
}

/** Memecah teks resmi menjadi kalimat/butir bernomor tanpa mengubah isinya. */
export function splitClauses(text: string): string[] {
  return text
    .split(/\n+|(?<=[.;])\s+(?=\d+\.\s)/)
    .map((c) => c.replace(/^\s*\d+[.)]\s*/, "").trim())
    .filter((c) => c.length >= 12);
}

const LARANGAN_RE = /\b(radius|dilarang|tidak\s+(?:boleh|diperbolehkan|memasuki|mendekati|beraktivitas|melakukan\s+(?:kegiatan|aktivitas)))\b/i;
const WASPADA_RE = /\b(lembah|bantaran|aliran\s+sungai|sungai[-\s]sungai|sungai|lahar|sektor|lereng\s+terjal)\b/i;

export function laranganClauses(text: string): string[] {
  return splitClauses(text).filter((c) => LARANGAN_RE.test(c));
}

export function waspadaClauses(text: string): string[] {
  return splitClauses(text).filter((c) => WASPADA_RE.test(c) && !LARANGAN_RE.test(c));
}

const KRB_BY_INDGA: Record<number, KrbZone> = { 1: "KRB I", 2: "KRB II", 3: "KRB III" };

export interface LembarForZone {
  hazard_type: string;
  volcano_code: string | null;
  status_level: number | null;
  official_text: string;
}

export async function checkTaskZone(db: DbExecutor, lembar: LembarForZone, lat: number, lon: number): Promise<ZoneCheck> {
  const text = lembar.official_text || "";
  const klausaLarangan = laranganClauses(text);
  const klausaWaspada = waspadaClauses(text);
  const radiusKm = extractRadiusKm(text);
  const alasan: string[] = [];
  let level: ZoneLevel = "aman";
  const raise = (to: ZoneLevel) => {
    if (to === "blokir" || (to === "peringatan" && level === "aman")) level = to;
  };

  const volcano = lembar.volcano_code
    ? ((await db.queryOne<{ code: string; name: string; lat: number; lon: number }>("SELECT code, name, lat, lon FROM volcanoes WHERE code = $1", [lembar.volcano_code])) ?? null)
    : null;
  const status = lembar.hazard_type === "VOLCANO" ? statusTextFromLevel(lembar.status_level) : null;

  let jarakKm: number | null = null;
  if (volcano) {
    jarakKm = Number(haversineKm(lat, lon, volcano.lat, volcano.lon).toFixed(2));
    if (radiusKm !== null && jarakKm <= radiusKm) {
      raise("blokir");
      alasan.push(`Di dalam radius larangan ${formatRadius(radiusKm)} dari kawah G. ${volcano.name}`);
    }
  }

  // Kelas KRB di titik: MAGMA my-location (live/cache) atau cadangan per kecamatan (ESTIMASI)
  let zonaKrb: KrbZone | null = null;
  let zonaSumber: ZoneCheck["zonaSumber"] = null;
  if (lembar.hazard_type === "VOLCANO" && volcano) {
    try {
      const loc = await analyzeLocation(lat, lon);
      const v = loc.hazard.volcano;
      const sameVolcano = v?.namobj ? kunciGunung(v.namobj).includes(kunciGunung(volcano.name)) : false;
      const indga = Number(v?.indga ?? 0);
      if (sameVolcano && KRB_BY_INDGA[indga]) {
        zonaKrb = KRB_BY_INDGA[indga];
        zonaSumber = loc.hazard.source_mode === "snapshot_fallback" ? "estimasi" : "magma";
      }
    } catch {
      // koordinat di luar cakupan: zona tidak diketahui
    }
  }

  let matriks: string | null = null;
  if (status && zonaKrb) {
    matriks = TINGKAT_KRB_MATRIX[status][zonaKrb];
    const krbBannedInA = /(dilarang|tidak\s+boleh)[^.]*KRB\s*III|KRB\s*III[^.]*(dilarang|tidak\s+boleh)/i.test(text);
    if (status === "Awas") {
      raise("blokir");
      alasan.push(`Status Awas di ${zonaKrb}: ${matriks}`);
    } else if (status === "Siaga" && zonaKrb === "KRB III") {
      raise("blokir");
      alasan.push(`Status Siaga di KRB III: ${matriks}`);
    } else if (zonaKrb === "KRB III" && krbBannedInA) {
      raise("blokir");
      alasan.push("Rekomendasi resmi melarang aktivitas di KRB III");
    } else if (status === "Siaga" || (status === "Waspada" && zonaKrb === "KRB III")) {
      raise("peringatan");
      alasan.push(`${status} di ${zonaKrb}: ${matriks}`);
    }
  } else if (lembar.hazard_type === "VOLCANO" && volcano && !zonaKrb && radiusKm === null) {
    raise("peringatan");
    alasan.push("Zona titik ini tidak dapat ditentukan; periksa teks resmi");
  }

  // klausaWaspada (lembah/sungai/sektor) tidak menaikkan tingkat: selalu tampil sebagai pengingat di kartu & pesan WA

  return { level, alasan, klausaLarangan, klausaWaspada, zonaKrb, zonaSumber, matriks, status, radiusKm, jarakKm, volcano };
}
