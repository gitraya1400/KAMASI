import { test } from "node:test";
import assert from "node:assert/strict";
import { pengirimanBerlaku } from "@/lib/ops/queue";
import { tingkatPengiriman } from "@/lib/ops/escalation";

// Kontak demo Sumatera Barat dibuat per kecamatan; kontak SIMULASI nasional dibuat per kabupaten (kec_code kosong).
const kirim = [
  { id: "kec-agam", lembar_id: "lmb-mar", kec_code: "1307062", kab_code: "1307" },
  { id: "kab-sleman", lembar_id: "lmb-mer", kec_code: null, kab_code: "3404" },
  { id: "kab-magelang", lembar_id: "lmb-mer", kec_code: null, kab_code: "3308" },
  { id: "kab-sleman-lain", lembar_id: "lmb-lain", kec_code: null, kab_code: "3404" },
];

test("pengiriman kecamatan hanya berlaku untuk kecamatan itu", () => {
  assert.deepEqual(pengirimanBerlaku(kirim, "lmb-mar", "1307062", "1307").map((d) => d.id), ["kec-agam"]);
  assert.deepEqual(pengirimanBerlaku(kirim, "lmb-mar", "1307071", "1307"), []);
});

test("pengiriman tingkat kabupaten berlaku untuk semua kecamatan di kabupaten itu, hanya untuk lembarnya", () => {
  for (const kec of ["3404170", "3404160", "3404150"]) {
    assert.deepEqual(pengirimanBerlaku(kirim, "lmb-mer", kec, "3404").map((d) => d.id), ["kab-sleman"], kec);
  }
  assert.deepEqual(pengirimanBerlaku(kirim, "lmb-mer", "3308060", "3308").map((d) => d.id), ["kab-magelang"]);
  assert.deepEqual(pengirimanBerlaku(kirim, "lmb-mer", "3309030", "3309"), []); // kabupaten tanpa kontak
});

const kartu = [
  { lembarId: "lmb-mer", kecCode: "3404170", kabCode: "3404", tier: "tinggi" as const }, // Cangkringan
  { lembarId: "lmb-mer", kecCode: "3404150", kabCode: "3404", tier: "rendah" as const }, // Turi
  { lembarId: "lmb-mer", kecCode: "3308090", kabCode: "3308", tier: "sedang" as const }, // Sawangan
  { lembarId: "lmb-mar", kecCode: "1307062", kabCode: "1307", tier: "rendah" as const },
];

test("pengingat pengiriman kabupaten memakai tingkat tertinggi kecamatannya", () => {
  assert.equal(tingkatPengiriman(kartu, { lembar_id: "lmb-mer", kec_code: null, kab_code: "3404" }), "tinggi");
  assert.equal(tingkatPengiriman(kartu, { lembar_id: "lmb-mer", kec_code: null, kab_code: "3308" }), "sedang");
});

test("pengingat pengiriman kecamatan memakai tingkat kecamatan itu; tanpa kartu = rendah", () => {
  assert.equal(tingkatPengiriman(kartu, { lembar_id: "lmb-mer", kec_code: "3404150", kab_code: "3404" }), "rendah");
  assert.equal(tingkatPengiriman(kartu, { lembar_id: "lmb-mar", kec_code: "1307062", kab_code: "1307" }), "rendah");
  assert.equal(tingkatPengiriman(kartu, { lembar_id: "lmb-mer", kec_code: null, kab_code: "3310" }), "rendah");
});
