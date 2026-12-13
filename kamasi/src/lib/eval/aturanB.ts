import {
  extractRecommendationActions,
  ISTILAH_ATURAN_GUNUNGAPI,
  ISTILAH_ISI_B,
  KATA_KERJA_DAFTAR_PERIKSA,
  LABEL_B,
  matrixRowText,
  type ExtractedActionItem,
  type HazardKind,
} from "@/lib/siagaops/extractor";
import { buildWaMessage } from "@/lib/ops/wa";
import { laranganClauses, waspadaClauses } from "@/lib/ops/zona";

/**
 * Pemeriksaan otomatis lima aturan usulan tim (B), guide 7.3, atas teks resmi MAGMA (A).
 * Murni (tanpa DB): dipanggil oleh lib/eval/bukti.ts dengan teks dari basis data.
 * Ini pemeriksaan kepatuhan aturan, bukan uji akurasi M3 (yang butuh set uji emas berlabel tim).
 */

export interface TeksA {
  id: string;
  sumber: "VAR" | "GERAKAN_TANAH" | "GEMPA" | "LEMBAR";
  nama: string;
  hazard: HazardKind;
  level: number | null;
  text: string;
}

export interface Pelanggaran {
  teksId: string;
  nama: string;
  butir: string | null;
  alasan: string;
}

export interface HasilAturan {
  kode: "pemicu" | "angka" | "kewajiban" | "kartu" | "lima_unsur" | "gunungapi" | "tanpa_dasar";
  judul: string;
  satuan: string;
  lulus: number;
  total: number;
  pelanggaran: Pelanggaran[];
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Angka bermakna (bukan kode tahap T1–T3 atau bagian kata). */
function numbersIn(s: string): string[] {
  return (s.match(/(?<![A-Za-z\d])\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(",", "."));
}

const PERINTAH_BARU = /\b(?:wajib|diwajibkan|harus|dilarang|segera|kosongkan|perintahkan|tetapkan|naikkan|turunkan)\b/i;

function hasTerm(text: string, term: string): boolean {
  return new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text);
}

export interface AuditAturanB {
  teks: number;
  butir: number;
  aturan: HasilAturan[];
  cakupan: {
    gunungApiWaspadaKeAtas: number;
    radiusTerbaca: number;
    matriksTersedia: number;
    perKategori: Array<{ kategori: string; jumlah: number }>;
  };
}

function hasil(kode: HasilAturan["kode"], judul: string, satuan: string): HasilAturan {
  return { kode, judul, satuan, lulus: 0, total: 0, pelanggaran: [] };
}

function catat(h: HasilAturan, ok: boolean, p: Omit<Pelanggaran, "alasan"> & { alasan: string }) {
  h.total += 1;
  if (ok) h.lulus += 1;
  else if (h.pelanggaran.length < 12) h.pelanggaran.push(p);
}

/** Pesan WA uji untuk teks A; dipakai memastikan B tidak pernah ikut terkirim (aturan 4). */
function waUji(t: TeksA): string {
  return buildWaMessage({
    pemda: "Pemda uji",
    relawan: "Relawan uji",
    tugas: {
      id: "uji",
      judul: "Tugas aman uji",
      deskripsi: "Membantu menyebarkan rekomendasi resmi.",
      kecName: null,
      kabName: "KABUPATEN UJI",
      lat: null,
      lon: null,
      zonaKrb: null,
      zonaSumber: null,
    },
    lembar: {
      title: t.nama,
      status: "Uji",
      officialText: t.text,
      officialNumber: null,
      shareUrl: null,
      t0: new Date(0).toISOString(),
    },
    klausaLarangan: laranganClauses(t.text),
    klausaWaspada: waspadaClauses(t.text),
    laporUrl: "http://localhost/relawan",
    isSimulation: true,
  });
}

type Extractor = typeof extractRecommendationActions;

/** `extractor` bisa diganti untuk uji mutasi (memastikan tiap aturan benar-benar menangkap pelanggaran). */
export function auditAturanB(texts: TeksA[], extractor: Extractor = extractRecommendationActions): AuditAturanB {
  const pemicu = hasil("pemicu", "Pemicu eksplisit di teks resmi", "butir");
  const angka = hasil("angka", "Tanpa angka baru", "butir");
  const kewajiban = hasil("kewajiban", "Tanpa kewajiban baru (daftar periksa)", "butir");
  const kartu = hasil("kartu", "Hanya di kartu, tidak ikut pesan WA", "teks");
  const gunungapi = hasil("gunungapi", "Pendaki, jalur wisata & lembah sungai (gunung api)", "teks");
  const tanpaDasar = hasil("tanpa_dasar", "Tanpa teks resmi, tanpa usulan", "uji");

  const kategori = new Map<string, number>();
  let butir = 0;
  let gaWaspada = 0;
  let radiusTerbaca = 0;
  let matriksAda = 0;

  for (const t of texts) {
    const A = norm(t.text);
    if (!A) continue;
    const ext = extractor(t.text, t.level, t.hazard);
    const matriks = t.hazard === "VOLCANO" ? matrixRowText(t.level) : null;
    const dasarA = norm(`${t.text} ${matriks ?? ""}`);
    const angkaA = new Set(numbersIn(t.text));

    for (const b of ext.actions) {
      butir += 1;
      kategori.set(b.category, (kategori.get(b.category) ?? 0) + 1);
      const ref = { teksId: t.id, nama: t.nama, butir: b.suggestedAction };

      // Aturan 1: klausa pemicu ada di A (atau baris matriks untuk tingkatnya) dan istilah isi B tertelusur
      const klausaOk = b.dasar === "matriks_permen" ? norm(b.sourceClause) === norm(matriks ?? "") : A.includes(norm(b.sourceClause));
      const istilahBaru = ISTILAH_ISI_B.filter((term) => hasTerm(b.suggestedAction, term) && !hasTerm(dasarA, term));
      catat(pemicu, klausaOk && istilahBaru.length === 0, {
        ...ref,
        alasan: !klausaOk ? "Kalimat pemicu tidak ditemukan di teks resmi" : `Menyebut "${istilahBaru.join(", ")}" yang tidak ada di teks resmi`,
      });

      // Aturan 2: tidak ada angka yang tidak tertulis di A
      const angkaBaru = numbersIn(b.suggestedAction).filter((n) => !angkaA.has(n));
      catat(angka, angkaBaru.length === 0, { ...ref, alasan: `Angka ${angkaBaru.join(", ")} tidak ada di teks resmi` });

      // Aturan 3: berbentuk daftar periksa dan tidak memerintah hal baru
      const kerjaOk = KATA_KERJA_DAFTAR_PERIKSA.some((k) => b.suggestedAction.startsWith(k));
      const perintah = b.suggestedAction.match(PERINTAH_BARU)?.[0];
      const perintahBaru = perintah && !hasTerm(dasarA, perintah) ? perintah : null;
      catat(kewajiban, kerjaOk && !perintahBaru, {
        ...ref,
        alasan: !kerjaOk ? "Tidak diawali kata kerja daftar periksa" : `Memuat perintah "${perintahBaru}" yang tidak ada di teks resmi`,
      });
    }

    // Aturan 4: label B dan pesan WA bebas B
    const pesan = waUji(t);
    const bocor = ext.actions.find((b) => pesan.includes(b.suggestedAction));
    const labelSalah = ext.actions.find((b) => b.label !== LABEL_B);
    catat(kartu, !bocor && !labelSalah && !pesan.includes(LABEL_B), {
      teksId: t.id,
      nama: t.nama,
      butir: bocor?.suggestedAction ?? null,
      alasan: bocor ? "Teks usulan ikut masuk pesan WA" : "Label usulan tim tidak sesuai",
    });

    // Tambahan gunung api: bila A memuat larangan radius/kawah/lahar
    if (t.hazard === "VOLCANO" && /\b(?:radius|kawah|lahar|puncak)\b/i.test(t.text)) {
      const semua = ext.actions.map((b) => b.suggestedAction).join(" ");
      const kurang = ISTILAH_ATURAN_GUNUNGAPI.filter((term) => !hasTerm(semua, term));
      catat(gunungapi, kurang.length === 0, { teksId: t.id, nama: t.nama, butir: null, alasan: `Belum memuat: ${kurang.join(", ")}` });
    }

    if (t.hazard === "VOLCANO" && (t.level ?? 0) >= 2) {
      gaWaspada += 1;
      if (ext.radiusKm !== null) radiusTerbaca += 1;
      if (matriks) matriksAda += 1;
    }
  }

  // Aturan 3 guide 7.2: tanpa dasar resmi, tidak ada tindakan
  for (const kosong of ["", "   ", "\n"]) {
    const ext = extractor(kosong, 3, "VOLCANO");
    catat(tanpaDasar, ext.actions.length === 0 && !ext.hasOfficialRecommendation, {
      teksId: "kosong",
      nama: "Teks kosong",
      butir: null,
      alasan: "Usulan tetap dibuat tanpa teks resmi",
    });
  }

  return {
    teks: texts.filter((t) => norm(t.text)).length,
    butir,
    aturan: [pemicu, angka, kewajiban, kartu, gunungapi, tanpaDasar],
    cakupan: {
      gunungApiWaspadaKeAtas: gaWaspada,
      radiusTerbaca,
      matriksTersedia: matriksAda,
      perKategori: Array.from(kategori, ([k, jumlah]) => ({ kategori: k, jumlah })).sort((a, b) => b.jumlah - a.jumlah),
    },
  };
}

export interface LembarUnsur {
  id: string;
  nama: string;
  hazard: string | null;
  officialText: string | null;
  areas: number;
  volcanoCode: string | null;
  t0: string | null;
  sumber: string | null;
}

/** Aturan 5: kartu lima unsur - bahaya, panduan tindakan, lokasi, waktu berlaku, sumber resmi. */
export function auditLimaUnsur(lembar: LembarUnsur[]): HasilAturan & { tanpaWilayah: number } {
  const h = hasil("lima_unsur", "Kartu lima unsur lengkap", "lembar");
  let tanpaWilayah = 0;
  for (const l of lembar) {
    if (l.areas === 0) {
      // Tidak ada kecamatan berpaparan → tidak menjadi kartu di antrean (dicatat terpisah)
      tanpaWilayah += 1;
      continue;
    }
    const kurang = [
      !l.hazard && "bahaya",
      !l.officialText?.trim() && "panduan tindakan",
      l.areas === 0 && "lokasi",
      !l.t0 && "waktu",
      !l.sumber && "sumber resmi",
    ].filter(Boolean) as string[];
    catat(h, kurang.length === 0, { teksId: l.id, nama: l.nama, butir: null, alasan: `Kurang: ${kurang.join(", ")}` });
  }
  return { ...h, tanpaWilayah };
}

/** Aturan 4 di data nyata: pesan WA tersimpan tidak memuat teks B dari lembarnya. */
export function auditPesanTersimpan(
  pesan: Array<{ id: string; isi: string; usulanB: Array<Pick<ExtractedActionItem, "suggestedAction">> }>
): { total: number; bersih: number; bocor: string[] } {
  const bocor = pesan
    .filter((p) => p.isi.includes(LABEL_B) || p.usulanB.some((b) => b.suggestedAction && p.isi.includes(b.suggestedAction)))
    .map((p) => p.id);
  return { total: pesan.length, bersih: pesan.length - bocor.length, bocor };
}
