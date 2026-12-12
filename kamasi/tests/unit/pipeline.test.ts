import { test } from "node:test";
import assert from "node:assert/strict";
import { kejadianTerlaluLama, radiusGempaKm } from "@/lib/pipeline/changeDetector";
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
