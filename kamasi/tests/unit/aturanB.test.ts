import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extractRecommendationActions,
  ISTILAH_ATURAN_GUNUNGAPI,
  LABEL_B,
  type ExtractionResult,
} from "@/lib/siagaops/extractor";
import { auditAturanB, auditPesanTersimpan, type TeksA } from "@/lib/eval/aturanB";

// Teks uji bergaya rekomendasi PVMBG (fixture, bukan kutipan laporan tertentu)
const SIAGA =
  "1. Masyarakat di sekitar G. Uji dan pengunjung/wisatawan agar tidak beraktivitas di dalam radius 1.5 km dari kawah. " +
  "2. Masyarakat agar mewaspadai potensi lahar di sungai-sungai yang berhulu di puncak terutama saat hujan. " +
  "3. Jika terjadi hujan abu masyarakat agar menggunakan masker.";
const WASPADA_SAJA = "Masyarakat di sekitar G. Uji agar tetap waspada dan tidak terpancing isu yang tidak bertanggung jawab.";
const GERAKAN_TANAH =
  "Masyarakat agar waspada terhadap retakan pada lereng dan memperbaiki drainase; relokasi hunian disarankan mengacu rekomendasi Badan Geologi.";

const teks = (id: string, text: string, level: number | null, hazard: TeksA["hazard"] = "VOLCANO"): TeksA => ({
  id,
  sumber: "VAR",
  nama: id,
  hazard,
  level,
  text,
});

test("radius dikutip persis seperti tertulis di teks resmi", () => {
  const ext = extractRecommendationActions(SIAGA, 3);
  const larangan = ext.actions.find((a) => a.taxonomyId === 1 && a.dasar === "teks_resmi");
  assert.ok(larangan);
  assert.match(larangan.suggestedAction, /radius 1\.5 km/);
  assert.equal(larangan.radiusKm, 1.5);
});

test("teks yang hanya meminta waspada tidak memunculkan masker, lahar, atau evakuasi", () => {
  const ext = extractRecommendationActions(WASPADA_SAJA, 2);
  const semua = ext.actions.map((a) => a.suggestedAction).join(" ").toLowerCase();
  for (const kata of ["masker", "lahar", "hujan abu", "evakuasi", "mengungsi"]) {
    assert.ok(!semua.includes(kata), `tidak boleh menyebut "${kata}"`);
  }
  assert.ok(ext.actions.some((a) => a.taxonomyId === 3 && /terpancing isu/.test(a.suggestedAction)));
});

test("siap mengungsi hanya dari teks resmi atau matriks Siaga/Awas", () => {
  const waspada = extractRecommendationActions(SIAGA, 2);
  assert.ok(!waspada.actions.some((a) => a.taxonomyId === 2), "Waspada tanpa kata mengungsi → tanpa butir pengungsian");
  const siaga = extractRecommendationActions(SIAGA, 3);
  const ungsi = siaga.actions.find((a) => a.taxonomyId === 2);
  assert.equal(ungsi?.dasar, "matriks_permen");
  assert.match(ungsi?.suggestedAction ?? "", /mulai siap mengungsi/);
  const awas = extractRecommendationActions(SIAGA, 4);
  assert.match(awas.actions.find((a) => a.taxonomyId === 2)?.suggestedAction ?? "", /segera mengungsi/);
});

test("aturan tambahan gunung api: pendaki, jalur wisata, lembah sungai berhulu di puncak", () => {
  const ext = extractRecommendationActions(SIAGA, 3, "VOLCANO");
  const semua = ext.actions.map((a) => a.suggestedAction).join(" ");
  for (const term of ISTILAH_ATURAN_GUNUNGAPI) assert.ok(semua.includes(term), term);
  const gt = extractRecommendationActions(GERAKAN_TANAH, null, "GROUNDMOVE");
  assert.ok(!gt.actions.some((a) => a.dasar === "aturan_gunungapi"), "bukan gunung api → tidak ditambahkan");
});

test("tanpa teks resmi, tanpa usulan", () => {
  const ext = extractRecommendationActions("  ", 3);
  assert.equal(ext.hasOfficialRecommendation, false);
  assert.equal(ext.actions.length, 0);
});

test("semua butir berlabel usulan tim", () => {
  for (const t of [SIAGA, WASPADA_SAJA, GERAKAN_TANAH]) {
    for (const a of extractRecommendationActions(t, 3).actions) assert.equal(a.label, LABEL_B);
  }
});

test("ekstraktor saat ini lulus semua aturan pada teks uji", () => {
  const r = auditAturanB([teks("siaga", SIAGA, 3), teks("waspada", WASPADA_SAJA, 2), teks("gt", GERAKAN_TANAH, null, "GROUNDMOVE")]);
  for (const a of r.aturan) assert.equal(a.lulus, a.total, `${a.kode}: ${JSON.stringify(a.pelanggaran)}`);
});

// Uji mutasi: ekstraktor sengaja dirusak; tiap aturan harus menangkapnya
function rusak(mut: (e: ExtractionResult) => void) {
  return (text: string | null | undefined, level?: number | null, hazard?: TeksA["hazard"]) => {
    const e = extractRecommendationActions(text, level, hazard);
    if (e.actions.length > 0) mut(e);
    return e;
  };
}
const kasus = [teks("siaga", SIAGA, 3), teks("waspada", WASPADA_SAJA, 2)];
const gagal = (r: ReturnType<typeof auditAturanB>, kode: string) => {
  const a = r.aturan.find((x) => x.kode === kode)!;
  return a.total - a.lulus;
};

test("mutasi: istilah yang tidak ada di A tertangkap aturan pemicu", () => {
  const r = auditAturanB(kasus, rusak((e) => e.actions.forEach((a) => { if (a.taxonomyId === 3) a.suggestedAction += " Bagikan masker."; })));
  assert.ok(gagal(r, "pemicu") >= 1);
});

test("mutasi: klausa pemicu karangan tertangkap aturan pemicu", () => {
  const r = auditAturanB(kasus, rusak((e) => { e.actions[0].sourceClause = "Kalimat yang tidak pernah ada di teks resmi."; }));
  assert.ok(gagal(r, "pemicu") >= 1);
});

test("mutasi: angka baru tertangkap", () => {
  const r = auditAturanB(kasus, rusak((e) => { e.actions[0].suggestedAction = "Periksa larangan dalam radius 5 km."; }));
  assert.ok(gagal(r, "angka") >= 1);
});

test("mutasi: perintah baru dan bukan daftar periksa tertangkap", () => {
  const r1 = auditAturanB(kasus, rusak((e) => { e.actions[0].suggestedAction = "Warga wajib menutup jalan desa."; }));
  assert.ok(gagal(r1, "kewajiban") >= 1);
  const r2 = auditAturanB(kasus, rusak((e) => { e.actions[0].suggestedAction = "Periksa jalan, lalu warga harus pulang."; }));
  assert.ok(gagal(r2, "kewajiban") >= 1);
});

test("mutasi: label dihapus tertangkap aturan kartu", () => {
  const r = auditAturanB(kasus, rusak((e) => { (e.actions[0] as { label: string }).label = "Rekomendasi"; }));
  assert.ok(gagal(r, "kartu") >= 1);
});

test("mutasi: aturan gunung api tertangkap bila pendaki/lembah hilang", () => {
  const r = auditAturanB(kasus, rusak((e) => { e.actions = e.actions.filter((a) => a.dasar !== "aturan_gunungapi"); }));
  assert.ok(gagal(r, "gunungapi") >= 1);
});

test("mutasi: usulan dibuat tanpa teks resmi tertangkap", () => {
  const bocorTanpaDasar = (text: string | null | undefined, level?: number | null, hazard?: TeksA["hazard"]) => {
    const e = extractRecommendationActions(text, level, hazard);
    if (!e.hasOfficialRecommendation) e.actions.push(extractRecommendationActions(SIAGA, 3).actions[0]);
    return e;
  };
  const r = auditAturanB(kasus, bocorTanpaDasar);
  assert.ok(gagal(r, "tanpa_dasar") >= 1);
});

test("pesan WA tersimpan yang memuat B terdeteksi", () => {
  const b = extractRecommendationActions(SIAGA, 3).actions;
  const res = auditPesanTersimpan([
    { id: "bersih", isi: `REKOMENDASI RESMI\n${SIAGA}`, usulanB: b },
    { id: "bocor", isi: `Tugas: ${b[0].suggestedAction}`, usulanB: b },
  ]);
  assert.deepEqual(res.bocor, ["bocor"]);
});

test("uji emas: kategori dan radius dinilai terhadap label tim (data uji buatan)", async () => {
  const { evaluasiUjiEmas } = await import("@/lib/eval/ujiEmas");
  const r = evaluasiUjiEmas([
    { klausa: "Masyarakat agar tidak beraktivitas di dalam radius 2 km dari kawah.", labelKategori: 1, labelRadiusKm: 2 },
    { klausa: "Masyarakat agar menggunakan masker bila terjadi hujan abu.", labelKategori: 4, labelRadiusKm: null },
    { klausa: "Tidak melakukan aktivitas di sektor tenggara sejauh 13 km dari puncak.", labelKategori: 1, labelRadiusKm: null },
    { klausa: "Masyarakat agar tetap tenang dan mengikuti arahan pemerintah daerah.", labelKategori: 6, labelRadiusKm: null },
  ]);
  assert.equal(r.n, 4);
  assert.equal(r.radiusTepat, 4);
  assert.equal(r.kategoriKena, 3, JSON.stringify(r.salah));
  assert.equal(r.salah.length, 1);
});
