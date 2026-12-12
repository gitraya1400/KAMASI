import type { StatusName } from "@/lib/siagaops/status";

/**
 * Baseline tindakan resmi gunung api: Tingkat Aktivitas × Zona KRB
 * (Permen ESDM No. 15 Tahun 2011, Lampiran I bagian III.A.5; ringkasan di guide 7.2).
 */
export const KRB_ZONES = ["KRB I", "KRB II", "KRB III"] as const;
export type KrbZone = (typeof KRB_ZONES)[number];

export const TINGKAT_KRB_MATRIX: Record<StatusName, Record<KrbZone, string>> = {
  Normal: {
    "KRB I": "Aktivitas biasa",
    "KRB II": "Aktivitas biasa",
    "KRB III": "Aktivitas biasa, patuhi aturan pemda",
  },
  Waspada: {
    "KRB I": "Waspada",
    "KRB II": "Waspada",
    "KRB III": "Tidak beraktivitas di sekitar kawah",
  },
  Siaga: {
    "KRB I": "Tidak beraktivitas di lembah sungai berhulu di puncak",
    "KRB II": "Mulai siap mengungsi, tunggu perintah pemda",
    "KRB III": "Tidak boleh beraktivitas, mulai siap mengungsi",
  },
  Awas: {
    "KRB I": "Segera mengungsi atas perintah pemda",
    "KRB II": "Segera mengungsi atas perintah pemda",
    "KRB III": "Tidak boleh beraktivitas, segera mengungsi",
  },
};

export const MATRIX_SOURCE = "Permen ESDM No. 15 Tahun 2011, Lampiran I bagian III.A.5";
