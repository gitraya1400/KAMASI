import { test } from "node:test";
import assert from "node:assert/strict";
import { exactPermutationPValue, kendallTauB, permutationPValue } from "@/lib/siagaops/stats";
import { buildUjiMundurView, hitungUjiMundur, kelasDariMmi, loadUjiMundurDataset } from "@/lib/eval/ujiMundur";

test("p eksak: urutan sempurna n=4 → 1/24", () => {
  assert.equal(exactPermutationPValue([4, 3, 2, 1], [40, 30, 20, 10]), 1 / 24);
});

test("p eksak: urutan terbalik n=5 → 1 (semua permutasi ≥ tau minimum)", () => {
  assert.equal(exactPermutationPValue([1, 2, 3, 4, 5], [5, 4, 3, 2, 1]), 1);
});

test("p eksak sejalan dengan p acak (n=6)", () => {
  const s = [6, 2, 5, 1, 4, 3];
  const t = [60, 50, 40, 30, 20, 10];
  const eksak = exactPermutationPValue(s, t)!;
  const acak = permutationPValue(s, t, 20000)!;
  assert.ok(Math.abs(eksak - acak) < 0.02, `${eksak} vs ${acak}`);
});

test("Kendall tau-b: identik +1, terbalik −1", () => {
  assert.equal(kendallTauB([1, 2, 3], [10, 20, 30]), 1);
  assert.equal(kendallTauB([1, 2, 3], [30, 20, 10]), -1);
});

test("kelas guncangan dari MMI (Tinggi ≥ VII)", () => {
  assert.equal(kelasDariMmi(7.6), "tinggi");
  assert.equal(kelasDariMmi(7.0), "tinggi");
  assert.equal(kelasDariMmi(6.5), "menengah");
  assert.equal(kelasDariMmi(4.9), "rendah");
});

test("data BNPB per kabupaten berjumlah sama dengan total resmi", () => {
  const ds = loadUjiMundurDataset();
  const total = (id: string) =>
    Object.values(ds.kebenaran_dasar.find((k) => k.id === id)!.baris).reduce((s, r) => s + r.rb + r.rs + r.rr, 0);
  assert.equal(total("bnpb-2026-08-24"), 77912);
  assert.equal(total("bnpb-2026-08-22"), 53971);
  for (const kb of ds.kebenaran_dasar) {
    assert.equal(Object.keys(kb.baris).length, 7);
    assert.match(kb.url, /^https:\/\//);
  }
});

test("setiap kabupaten punya penduduk dan titik acuan; MMI kosong hanya yang tidak ada di PAGER", () => {
  const ds = loadUjiMundurDataset();
  for (const k of ds.kabupaten) {
    assert.ok(k.penduduk > 100_000, k.nama);
    assert.ok(k.acuan.lat < -8 && k.acuan.lat > -9.2 && k.acuan.lon > 119 && k.acuan.lon < 123, k.nama);
  }
  assert.deepEqual(
    ds.kabupaten.filter((k) => k.mmi === null).map((k) => k.ibukota).sort(),
    ["Bajawa", "Borong", "Mbay"]
  );
});

test("hasil uji mundur dapat diulang dan memuat semua pembanding", () => {
  const ds = loadUjiMundurDataset();
  const a = hitungUjiMundur(ds, "bnpb-2026-08-24", "total");
  const b = hitungUjiMundur(ds, "bnpb-2026-08-24", "total");
  assert.deepEqual(a, b);
  assert.equal(a.n, 7);
  assert.deepEqual(a.metode.map((m) => m.id), ["siaga", "penduduk", "jarak", "inarisk"]);
  const siaga = a.metode[0];
  assert.ok(siaga.tauMin! <= siaga.tau! && siaga.tau! <= siaga.tauMax!);
  assert.equal(a.metode[3].tersedia, false);
  assert.equal(buildUjiMundurView(ds).hasil.length, 4);
});
