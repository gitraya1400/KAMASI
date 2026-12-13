import type { OpsRole } from "@/components/auth/AuthContext";
import type { CopilotAdegan } from "@/lib/copilot/types";
import { COPILOT_TOUR_STEPS } from "@/lib/copilot/tourSteps";

/*
 * Naskah auto-demo Co-Pilot, mengikuti pola interlude di prototipe FigCraft:
 * tiap pergantian peran dibuka dengan dialog maskot (serah dan jawab), lalu Sorotan
 * (elemen nyata di layar diberi label bernomor di atas lapisan gelap), lalu Kalimat
 * (satu kartu penjelasan dengan gambar kecil). Sesudah itu langkah aksi berjalan sendiri
 * dengan petunjuk biru di dekat elemen target. Demo ditutup kartu Pemetaan Masalah & Solusi.
 */

export interface MasalahDemo {
  label: string;
}

/** Tiga masalah inti (guide Bagian 1): turun, naik, ukur */
export const MASALAH_DEMO: MasalahDemo[] = [
  { label: "Rekomendasi lambat sampai ke daerah" },
  { label: "Relawan bergerak tanpa terhubung" },
  { label: "Tindak lanjut belum terukur" },
];

export type VisualKalimat = "alur-waktu" | "eskalasi" | "dua-jalur" | "rekam-tahap" | "jejak-audit";

export interface ButirSorotan {
  selector: string;
  label: string;
  /** Sisi label yang diutamakan bila muat di layar; bila tidak, dipilih otomatis */
  sisi?: "kiri" | "kanan" | "atas" | "bawah";
}

export type FaseInterlude =
  | {
      jenis: "bicara";
      peran: OpsRole;
      sisi: "kiri" | "kanan";
      /** Satu kalimat pendek tanpa titik di akhir */
      teks: string;
      /** Maskot peran sebelumnya yang tetap terlihat tanpa balon */
      pendamping?: OpsRole;
    }
  | { jenis: "sorotan"; butir: ButirSorotan[] }
  | { jenis: "kalimat"; teks: string; visual: VisualKalimat };

export interface BabDemo {
  peran: OpsRole;
  /** Indeks langkah pertama bab ini di COPILOT_TOUR_STEPS */
  langkahAwal: number;
  /** Indeks masalah yang sedang dibahas (chip aktif) */
  masalah: number;
  fase: FaseInterlude[];
}

export const BAB_DEMO: BabDemo[] = [
  {
    peran: "esdm",
    langkahAwal: 0,
    masalah: 0,
    fase: [
      {
        jenis: "bicara",
        peran: "esdm",
        sisi: "kiri",
        teks: "Skenario simulasi: G. Marapi naik ke Siaga, rekomendasi PVMBG harus segera sampai ke daerah yang terdampak",
      },
      {
        jenis: "sorotan",
        butir: [
          { selector: '[data-tour="peta-queue-panel"]', label: "Kecamatan terdampak diurutkan otomatis" },
          { selector: '[data-tour="peta-simulasi"]', label: "Kejadian MAGMA masuk dari sini, bisa juga disimulasikan" },
          { selector: '[data-tour="peta-tab-kejadian"]', label: "Gunung api dan CCTV MAGMA dipantau di tab ini" },
        ],
      },
      {
        jenis: "kalimat",
        teks: "Tiap kejadian MAGMA langsung menjadi **lembar rekomendasi** yang dikirim ke kontak daerah, lalu **waktu tiap tahap** dicatat sejak lembar terbit",
        visual: "alur-waktu",
      },
    ],
  },
  {
    peran: "pemda",
    langkahAwal: 2,
    masalah: 0,
    fase: [
      {
        jenis: "bicara",
        peran: "esdm",
        sisi: "kiri",
        teks: "Lembar Marapi sudah dikirim ke BPBD Agam, apakah rekomendasinya sudah diterima?",
      },
      {
        jenis: "bicara",
        peran: "pemda",
        sisi: "kanan",
        pendamping: "esdm",
        teks: "Saya cek dulu di antrean wilayah saya",
      },
      {
        jenis: "sorotan",
        butir: [
          { selector: '[data-tour="peta-queue-panel"]', label: "Pemda hanya melihat wilayah kerjanya" },
          { selector: '[data-tour="peta-antrean-pertama"]', label: "Kecamatan paling mendesak ada di atas" },
        ],
      },
      {
        jenis: "kalimat",
        teks: "Pemda cukup **menekan Diterima** dan **mencatat tindak lanjut**, bila batas waktu lewat sistem **mengingatkan lalu naik ke atasan** secara otomatis",
        visual: "eskalasi",
      },
    ],
  },
  {
    peran: "relawan",
    langkahAwal: 5,
    masalah: 1,
    fase: [
      {
        jenis: "bicara",
        peran: "pemda",
        sisi: "kiri",
        teks: "Rizky, ada tugas memasang papan imbauan di Sungai Pua dan titiknya sudah dicek aman",
      },
      {
        jenis: "bicara",
        peran: "relawan",
        sisi: "kanan",
        pendamping: "pemda",
        teks: "Siap, saya terima dan langsung berangkat",
      },
      {
        jenis: "sorotan",
        butir: [
          { selector: '[data-tour="relawan-lapor-btn"]', label: "Kondisi lapangan dilaporkan dari sini" },
          { selector: '[data-tour="relawan-tugas-list"]', label: "Tugas dari BPBD langsung masuk ke HP relawan" },
          { selector: '[data-tour="relawan-zona-chip"]', label: "Zona KRB titik tugas sudah dicek, larangan PVMBG ikut tampil" },
        ],
      },
      {
        jenis: "kalimat",
        teks: "Relawan bergerak **dengan tugas resmi** dari Pemda, dan laporannya **diperiksa dua jalur**: teknis oleh ESDM, kebutuhan oleh Pemda",
        visual: "dua-jalur",
      },
    ],
  },
  {
    peran: "esdm",
    langkahAwal: 7,
    masalah: 2,
    fase: [
      {
        jenis: "bicara",
        peran: "relawan",
        sisi: "kiri",
        teks: "Ada hujan abu tipis di Sungai Pua dan warga butuh masker, laporannya sudah saya kirim",
      },
      {
        jenis: "bicara",
        peran: "esdm",
        sisi: "kanan",
        pendamping: "relawan",
        teks: "Saya cocokkan dulu dengan laporan aktivitas Marapi",
      },
      {
        jenis: "sorotan",
        butir: [
          { selector: '[data-tour="dasbor-tab-verifikasi"]', label: "Laporan relawan menunggu diperiksa di sini", sisi: "kanan" },
          { selector: '[data-tour="dasbor-tab-waktu"]', label: "Waktu tindak lanjut tiap daerah", sisi: "atas" },
          { selector: '[data-tour="dasbor-laporan-grid"]', label: "Tiap laporan punya jalur teknis dan kebutuhan", sisi: "atas" },
        ],
      },
      {
        jenis: "kalimat",
        teks: "Semua tahap dari terbit sampai selesai **terekam waktunya**, jadi ESDM bisa melihat **daerah mana yang cepat dan mana yang terlambat**",
        visual: "rekam-tahap",
      },
    ],
  },
  {
    peran: "admin",
    langkahAwal: 9,
    masalah: 2,
    fase: [
      {
        jenis: "bicara",
        peran: "esdm",
        sisi: "kiri",
        teks: "Semua langkah tadi harus bisa diperiksa ulang",
      },
      {
        jenis: "bicara",
        peran: "admin",
        sisi: "kanan",
        pendamping: "esdm",
        teks: "Tenang, semuanya tercatat di jejak audit",
      },
      {
        jenis: "sorotan",
        butir: [{ selector: '[data-tour="admin-audit-section"]', label: "Setiap aksi tercatat berurutan dan tidak bisa diubah" }],
      },
      {
        jenis: "kalimat",
        teks: "Jejak audit **hanya bisa ditambah**, dan demo ini berjalan di cache browser sehingga **database asli tidak berubah**",
        visual: "jejak-audit",
      },
    ],
  },
];

/** Bab tempat langkah ke-i berada */
export function babDariLangkah(stepIndex: number): number {
  let bab = 0;
  BAB_DEMO.forEach((b, i) => {
    if (stepIndex >= b.langkahAwal) bab = i;
  });
  return bab;
}

/** Adegan yang dibuka saat pindah ke langkah ke-i: interlude bila langkah itu membuka bab baru */
export function adeganUntukLangkah(stepIndex: number): CopilotAdegan {
  const bab = BAB_DEMO.findIndex((b) => b.langkahAwal === stepIndex);
  return bab >= 0 ? { jenis: "interlude", bab, fase: 0 } : { jenis: "langkah" };
}

function batasi(ms: number, min: number, max: number) {
  return Math.max(min, Math.min(max, ms));
}

/** Lama tiap adegan sebelum auto-demo lanjut sendiri (ms); null = menunggu pengguna */
export function durasiAdegan(adegan: CopilotAdegan, stepIndex: number, langkahSelesai: boolean): number | null {
  if (adegan.jenis === "penutup") return null;
  if (adegan.jenis === "langkah") {
    if (!langkahSelesai) return 3800;
    return stepIndex >= COPILOT_TOUR_STEPS.length - 1 ? 3600 : 4800;
  }
  const fase = BAB_DEMO[adegan.bab]?.fase[adegan.fase];
  if (!fase) return 1000;
  if (fase.jenis === "bicara") return batasi(2400 + fase.teks.length * 40, 4200, 8000);
  if (fase.jenis === "sorotan") return batasi(3000 + fase.butir.length * 1500, 5000, 8500);
  return batasi(3200 + fase.teks.replace(/\*\*/g, "").length * 38, 7000, 10500);
}

export interface KolomPenutup {
  judul: string;
  masalah: string;
  solusi: string;
  peran: OpsRole[];
}

/** Kartu Pemetaan Masalah & Solusi di akhir demo */
export const KOLOM_PENUTUP: KolomPenutup[] = [
  {
    judul: "Rekomendasi turun",
    masalah: "Rekomendasi lambat sampai dan sulit dipastikan diterima",
    solusi: "Lembar **dikirim otomatis** ke kontak daerah, dikonfirmasi, lalu **naik ke atasan** bila terlambat",
    peran: ["esdm", "pemda"],
  },
  {
    judul: "Laporan naik",
    masalah: "Relawan bergerak tanpa terhubung ke pemerintah",
    solusi: "Tugas resmi dengan **cek zona larangan**, laporan lapangan **diverifikasi dua jalur**",
    peran: ["pemda", "relawan", "esdm"],
  },
  {
    judul: "Tindak lanjut terukur",
    masalah: "Belum terlihat kapan rekomendasi ditindaklanjuti",
    solusi: "Waktu tiap tahap **terekam per daerah** dan semua aksi masuk **jejak audit**",
    peran: ["esdm", "admin"],
  },
];

export const KALIMAT_PENUTUP = "Satu kejadian MAGMA, empat peran, dan semuanya tercatat serta terukur";
