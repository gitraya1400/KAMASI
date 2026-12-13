import { test } from "node:test";
import assert from "node:assert/strict";
import {
  kejadianTerlaluLama,
  lembarMasihBerlaku,
  normTeks,
  radiusGempaKm,
  rekomendasiVarBerubah,
  urutkanKejadian,
} from "@/lib/pipeline/changeDetector";
import { entriPemicu, type CapFeedEntry } from "@/lib/pipeline/capParser";
import { parseCsv } from "@/lib/db/gazetir";
import { kunciGunung } from "@/lib/ops/zona";

const NOW = Date.parse("2026-12-12T06:25:00Z");

test("riwayat lama: laporan gerakan tanah Sep–Okt tidak menjadi lembar pada polling 12 Des", () => {
  for (const t of ["2026-10-21T20:00:00+07:00", "2026-10-05T16:22:00+07:00", "2026-09-24T18:56:00+07:00"]) {
    assert.equal(kejadianTerlaluLama("GROUNDMOVE", t, NOW), true, t);
  }
});

test("kejadian baru tetap menjadi lembar", () => {
  assert.equal(kejadianTerlaluLama("GROUNDMOVE", "2026-12-05T10:00:00+07:00", NOW), false); // 7 hari < 14 hari
  assert.equal(kejadianTerlaluLama("VEN", "2026-12-12T05:14:00Z", NOW), false); // 71 menit
  assert.equal(kejadianTerlaluLama("QUAKE", "2026-12-08T08:00:00+07:00", NOW), false); // ±4 hari < 7 hari
});

test("VEN lebih dari 48 jam dilewati", () => {
  assert.equal(kejadianTerlaluLama("VEN", "2026-12-10T05:00:00Z", NOW), true);
});

test("waktu tidak diketahui atau tidak terbaca: tidak disaring (lebih aman meneruskan)", () => {
  assert.equal(kejadianTerlaluLama("GROUNDMOVE", null, NOW), false);
  assert.equal(kejadianTerlaluLama("GROUNDMOVE", "bukan tanggal", NOW), false);
});

test("perubahan tingkat gunung api tidak memakai batas umur", () => {
  assert.equal(kejadianTerlaluLama("LEVEL_CHANGE", "2020-01-01T00:00:00Z", NOW), false);
});

test("radius wilayah terdampak gempa naik menurut magnitudo; tanpa magnitudo dianggap M5", () => {
  assert.equal(radiusGempaKm(4.2), 25);
  assert.equal(radiusGempaKm(5), 50);
  assert.equal(radiusGempaKm(6.4), 100);
  assert.equal(radiusGempaKm(7.8), 150);
  assert.equal(radiusGempaKm(null), 50);
  assert.equal(radiusGempaKm(Number.NaN), 50);
});

test("parser CSV gazetir: kutip, koma di dalam kutip, CRLF, BOM", () => {
  const rows = parseCsv('﻿kec_code,kec_name,penduduk\r\n1307062,Sungai Pua,29737\r\n9418048,"Wari / Taiyeve, ""Atas""",0\r\n');
  assert.deepEqual(rows, [
    { kec_code: "1307062", kec_name: "Sungai Pua", penduduk: "29737" },
    { kec_code: "9418048", kec_name: 'Wari / Taiyeve, "Atas"', penduduk: "0" },
  ]);
});

test("nama gunung dari layanan zona MAGMA cocok dengan daftar gunung api", () => {
  assert.equal(kunciGunung("BURNI TELONG"), kunciGunung("Bur Ni Telong"));
  assert.equal(kunciGunung("SORIK MARAPI"), kunciGunung("Sorikmarapi"));
  assert.equal(kunciGunung("ILE BOLENG"), kunciGunung("Ili Boleng"));
  assert.equal(kunciGunung("LEWOTOLO"), kunciGunung("Ili Lewotolok"));
  assert.notEqual(kunciGunung("LEREBOLENG"), kunciGunung("Ili Boleng"));
});

// --- Pemicu CAP: entri lama di luar halaman 1 tidak memicu tarikan setiap menit ---------------------------------

const cap = (kind: CapFeedEntry["kind"], id: string): CapFeedEntry => ({
  urnId: `urn:magma:${kind.toLowerCase()}:${id}`,
  kind,
  externalId: id,
  title: "",
  updated: "",
  linkHref: null,
});

test("CAP: bacaan pertama memicu tarikan untuk entri yang belum ada di DB", () => {
  const feed = [cap("VEN", "a"), cap("VEN", "b"), cap("VONA", "2026SMR2337")];
  const pemicu = entriPemicu(feed, null, new Set(["a"]));
  assert.deepEqual(pemicu.map((e) => e.externalId), ["b", "2026SMR2337"]);
});

test("CAP: feed yang sama pada menit berikutnya tidak memicu lagi walau entrinya tetap tidak ada di DB", () => {
  // 12 Des 2026: 50 entri, 20 di antaranya di luar halaman 1 VEN/VONA, terhitung "baru" tiap menit
  const feed = Array.from({ length: 50 }, (_, i) => cap(i % 2 ? "VEN" : "VONA", `x${i}`));
  const diDb = new Set(feed.slice(0, 30).map((e) => e.externalId));
  assert.equal(entriPemicu(feed, null, diDb).length, 20);
  assert.equal(entriPemicu(feed, new Set(feed.map((e) => e.urnId)), diDb).length, 0);
});

test("CAP: entri yang benar-benar baru tetap memicu; entri tak dikenal diabaikan", () => {
  const lama = [cap("VEN", "a"), cap("VEN", "b")];
  const baru = [cap("VEN", "c"), ...lama, cap("UNKNOWN", "lain")];
  const pemicu = entriPemicu(baru, new Set(lama.map((e) => e.urnId)), new Set());
  assert.deepEqual(pemicu.map((e) => e.externalId), ["c"]);
});

// --- Urutan proses kejadian -------------------------------------------------------------------------------------

test("kejadian diproses dari yang paling lama; waktu tak terbaca di akhir, urutan asal dipertahankan", () => {
  // Urutan API: terbaru dulu (VEN Semeru 12 Des 10.26 WIB, 06.37 WIB, 11 Des 19.30 WIB)
  const urut = urutkanKejadian([
    { id: "10.26", kejadianAt: "2026-12-12T03:26:00Z" },
    { id: "tanpa-waktu-1", kejadianAt: null },
    { id: "06.37", kejadianAt: "2026-12-11T23:37:00Z" },
    { id: "tanpa-waktu-2", kejadianAt: "bukan tanggal" },
    { id: "19.30", kejadianAt: "2026-12-11T19:30:00+07:00" },
  ]);
  assert.deepEqual(urut.map((x) => x.id), ["19.30", "06.37", "10.26", "tanpa-waktu-1", "tanpa-waktu-2"]);
});

// --- Erupsi berulang dengan teks sama tidak membuat lembar baru ---------------------------------------------------

const TEKS_SMR = "Rekomendasi\n1. Tidak melakukan aktivitas apapun di sektor tenggara di sepanjang Besuk Kobokan, sejauh 13 km dari puncak.";

test("normTeks: beda spasi, baris baru, dan huruf besar-kecil dianggap teks yang sama", () => {
  assert.equal(normTeks("  Rekomendasi\r\n1.  Tidak  MELAKUKAN "), "rekomendasi 1. tidak melakukan");
  assert.equal(normTeks(null), "");
});

test("lembar aktif dipakai ulang bila tingkat dan teks rekomendasi sama", () => {
  const aktif = { id: "lmb-smr", status_level: 3, official_text: TEKS_SMR, is_simulation: false };
  assert.equal(lembarMasihBerlaku(aktif, 3, TEKS_SMR.replace("\n", "\r\n  "), false), "lmb-smr");
});

test("lembar baru terbit bila tingkat atau teks berubah, tidak ada lembar aktif, atau melibatkan simulasi", () => {
  const aktif = { id: "lmb-smr", status_level: 3, official_text: TEKS_SMR, is_simulation: false };
  assert.equal(lembarMasihBerlaku(aktif, 4, TEKS_SMR, false), null); // Siaga → Awas
  assert.equal(lembarMasihBerlaku(aktif, 3, TEKS_SMR.replace("13 km", "17 km"), false), null);
  assert.equal(lembarMasihBerlaku(null, 3, TEKS_SMR, false), null);
  assert.equal(lembarMasihBerlaku(aktif, 3, TEKS_SMR, true), null); // simulasi demo selalu T0 baru
  assert.equal(lembarMasihBerlaku({ ...aktif, is_simulation: true }, 3, TEKS_SMR, false), null);
});

// --- Rekomendasi VAR yang berubah --------------------------------------------------------------------------------

test("VAR: teks rekomendasi berubah pada laporan baru → dianggap rekomendasi baru", () => {
  const lama = { noticenumber: "202612120600", tanggal: "2026-12-12", rekomendasi: "Radius 3 km dari kawah." };
  assert.equal(rekomendasiVarBerubah(lama, { noticenumber: "202612121200", tanggal: "2026-12-12", rekomendasi: "Radius 5 km dari kawah." }), true);
});

test("VAR: tidak dianggap berubah bila tanpa pembanding, nomor sama, laporan lebih lama, teks sama, atau teks kosong", () => {
  const lama = { noticenumber: "202612120600", tanggal: "2026-12-12", rekomendasi: "Radius 3 km dari kawah." };
  const baru = (o: Partial<typeof lama>) => ({ ...lama, noticenumber: "202612121200", ...o });
  assert.equal(rekomendasiVarBerubah(undefined, baru({ rekomendasi: "Radius 5 km." })), false);
  assert.equal(rekomendasiVarBerubah(lama, { ...lama, rekomendasi: "Radius 5 km." }), false);
  assert.equal(rekomendasiVarBerubah(lama, baru({ tanggal: "2026-12-11", rekomendasi: "Radius 5 km." })), false);
  assert.equal(rekomendasiVarBerubah(lama, baru({ rekomendasi: "radius 3 km   dari kawah." })), false);
  assert.equal(rekomendasiVarBerubah(lama, baru({ rekomendasi: "" })), false);
});
