/**
 * Uji ujung-ke-ujung SIAGA OPS terhadap server yang sedang berjalan (`npm run dev` atau `npm start`).
 *
 *   npm run test:e2e                      (bawaan http://localhost:3000)
 *   TEST_BASE_URL=http://host:port npm run test:e2e
 *
 * Hanya membaca data dan mencoba aksi yang harus DITOLAK, sehingga data demo tidak berubah.
 * Satu-satunya jejak yang tertinggal: baris "Masuk (demo)" di audit log.
 */
import assert from "node:assert/strict";

const BASE = (process.env.TEST_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const ORIGIN = new URL(BASE).origin;

const DEMO = {
  esdm: "usr-esdm-pvmbg",
  pemda: "usr-pemda-agam",
  relawan: "usr-relawan-agam",
  admin: "usr-admin",
};

let passed = 0;
async function step(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (e) {
    console.error(`  GAGAL  ${name}\n        ${e.message}`);
    process.exitCode = 1;
  }
}

async function call(path, { cookie, method = "GET", body, origin = ORIGIN, redirect = "follow" } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (method !== "GET") headers.Origin = origin;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* bukan JSON */
  }
  return { status: res.status, headers: res.headers, json, text };
}

async function demoLogin(userId) {
  const res = await fetch(`${BASE}/api/auth/demo`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN },
    body: JSON.stringify({ userId }),
  });
  assert.equal(res.status, 200, `masuk demo ${userId}: HTTP ${res.status}`);
  const cookie = (res.headers.get("set-cookie") || "").split(";")[0];
  assert.match(cookie, /^siagaops_session=/, "cookie sesi tidak ada");
  return cookie;
}

async function main() {
  console.log(`SIAGA OPS e2e → ${BASE}\n`);

  console.log("1. Tanpa login");
  await step("/masuk terbuka", async () => assert.equal((await call("/masuk")).status, 200));
  await step("/peta mengarah ke /masuk", async () => {
    const r = await call("/peta", { redirect: "manual" });
    assert.ok([303, 307, 308].includes(r.status), `HTTP ${r.status}`);
    assert.match(r.headers.get("location") || "", /\/masuk/);
  });
  for (const p of ["/api/peta", "/api/volcanoes", "/api/dasbor", "/api/admin/pengaturan", "/api/relawan"]) {
    await step(`${p} → 401`, async () => assert.equal((await call(p)).status, 401));
  }
  await step("masuk demo dengan ID asing → 400", async () => {
    const r = await call("/api/auth/demo", { method: "POST", body: { userId: "usr-tidak-ada" } });
    assert.equal(r.status, 400);
  });
  await step("masuk demo dari origin asing → 403", async () => {
    const r = await call("/api/auth/demo", { method: "POST", body: { userId: DEMO.esdm }, origin: "https://contoh-asing.example" });
    assert.equal(r.status, 403);
  });

  console.log("\n2. Masuk empat peran (akun demo SIMULASI)");
  const jar = {};
  for (const [role, id] of Object.entries(DEMO)) {
    await step(`masuk ${role}`, async () => {
      jar[role] = await demoLogin(id);
      const me = await call("/api/auth/me", { cookie: jar[role] });
      assert.equal(me.json?.user?.role, role);
    });
  }
  if (Object.keys(jar).length < 4) throw new Error("Tidak semua peran bisa masuk; uji dihentikan.");

  console.log("\n3. Akses per peran");
  const matrix = {
    "/api/peta": { esdm: 200, pemda: 200, relawan: 403, admin: 403 },
    "/api/dasbor": { esdm: 200, pemda: 200, relawan: 403, admin: 403 },
    "/api/relawan": { esdm: 403, pemda: 403, relawan: 200, admin: 403 },
    "/api/evaluasi": { esdm: 200, pemda: 403, relawan: 403, admin: 200 },
    "/api/pipeline/status": { esdm: 200, pemda: 403, relawan: 403, admin: 200 },
    "/api/admin/pengaturan": { esdm: 403, pemda: 403, relawan: 403, admin: 200 },
    "/api/admin/audit": { esdm: 403, pemda: 403, relawan: 403, admin: 200 },
    "/api/volcanoes": { esdm: 200, pemda: 200, relawan: 200, admin: 200 },
  };
  for (const [path, want] of Object.entries(matrix)) {
    await step(`${path} ${Object.entries(want).map(([r, s]) => `${r}:${s}`).join(" ")}`, async () => {
      for (const [role, status] of Object.entries(want)) {
        const r = await call(path, { cookie: jar[role] });
        assert.equal(r.status, status, `${role} mendapat HTTP ${r.status}`);
      }
    });
  }
  const pages = { "/peta": "pemda", "/penugasan": "pemda", "/dasbor": "esdm", "/relawan": "relawan", "/admin": "admin" };
  for (const [page, role] of Object.entries(pages)) {
    await step(`halaman ${page} terbuka untuk ${role}`, async () => assert.equal((await call(page, { cookie: jar[role], redirect: "manual" })).status, 200));
  }
  await step("halaman /admin menolak Pemda (dialihkan)", async () => {
    const r = await call("/admin", { cookie: jar.pemda, redirect: "manual" });
    assert.ok([303, 307, 308].includes(r.status), `HTTP ${r.status}`);
  });

  console.log("\n4. Data MAGMA dan cakupan wilayah");
  await step("69 gunung api, satu baris per gunung, VAR terbaru", async () => {
    const r = await call("/api/volcanoes", { cookie: jar.esdm });
    const v = r.json.volcanoes;
    assert.equal(v.length, 69);
    assert.equal(new Set(v.map((x) => x.code)).size, 69);
    assert.ok(["snapshot", "live"].includes(r.json.freshness?.mode));
  });
  await step("Pemda hanya melihat wilayah kerjanya; ESDM melihat lebih banyak", async () => {
    const me = await call("/api/auth/me", { cookie: jar.pemda });
    const scope = new Set(me.json.user.kabScope);
    const p = await call("/api/peta", { cookie: jar.pemda });
    const e = await call("/api/peta", { cookie: jar.esdm });
    assert.ok(p.json.items.length > 0, "antrean Pemda kosong");
    for (const it of p.json.items) assert.ok(scope.has(it.kabCode), `butir di luar wilayah: ${it.kabCode}`);
    assert.ok(e.json.items.length >= p.json.items.length);
    assert.equal(p.json.canAct, true);
    assert.equal(e.json.canAct, false);
  });
  await step("antrean terurut: tingkat R lalu L terbesar", async () => {
    const order = { tinggi: 0, sedang: 1, rendah: 2 };
    const items = (await call("/api/peta", { cookie: jar.esdm })).json.items;
    for (let i = 1; i < items.length; i++) {
      const a = items[i - 1], b = items[i];
      assert.ok(order[a.tier] < order[b.tier] || (order[a.tier] === order[b.tier] && a.L >= b.L), `urutan salah di posisi ${i}`);
    }
  });

  console.log("\n5. Aksi yang harus ditolak");
  await step("konfirmasi T1 dari origin asing → 403", async () => {
    const r = await call("/api/konfirmasi/dsp-mar-agam-02", { cookie: jar.pemda, method: "PATCH", body: { aksi: "terima" }, origin: "https://contoh-asing.example" });
    assert.equal(r.status, 403);
  });
  await step("konfirmasi dengan isian tidak sah → 400", async () => {
    const r = await call("/api/konfirmasi/dsp-mar-agam-02", { cookie: jar.pemda, method: "PATCH", body: { aksi: "tindak" } });
    assert.equal(r.status, 400);
  });
  await step("konfirmasi oleh ESDM → 403 (hanya Pemda)", async () => {
    const r = await call("/api/konfirmasi/dsp-mar-agam-02", { cookie: jar.esdm, method: "PATCH", body: { aksi: "terima" } });
    assert.equal(r.status, 403);
  });
  await step("titik tugas 2,8 km dari kawah Marapi → blokir (radius 3 km teks resmi)", async () => {
    const r = await call("/api/tugas/zona?lembarId=lmb-mar-01&lat=-0.381&lon=100.473", { cookie: jar.pemda });
    assert.equal(r.status, 200);
    assert.equal(r.json.level, "blokir");
  });
  await step("proxy media ke host di luar MAGMA → 400", async () => {
    const r = await call(`/api/proxy/media?url=${encodeURIComponent("https://contoh-asing.example/a.png")}`, { cookie: jar.esdm });
    assert.equal(r.status, 400);
  });
  await step("koordinat di luar Indonesia → 400", async () => {
    assert.equal((await call("/api/geo/my-location?lat=55&lng=100", { cookie: jar.esdm })).status, 400);
  });
  await step("Admin tidak bisa menghapus aturan τ umum → 400", async () => {
    assert.equal((await call("/api/admin/tau?hazard=VOLCANO", { cookie: jar.admin, method: "DELETE" })).status, 400);
  });

  console.log("\n6. Bukti dan jejak");
  await step("aturan usulan B: semua butir lulus", async () => {
    const r = await call("/api/evaluasi", { cookie: jar.esdm });
    for (const a of r.json.aturanB.aturan) assert.equal(a.lulus, a.total, `${a.kode}: ${a.lulus}/${a.total}`);
  });
  await step("uji mundur memuat kebenaran dasar BNPB bertanggal", async () => {
    const r = await call("/api/evaluasi", { cookie: jar.esdm });
    assert.ok(r.json.ujiMundur, "uji mundur tidak ada");
    assert.ok(JSON.stringify(r.json.ujiMundur).includes("bnpb-2026-08-24"));
  });
  await step("ekspor CSV jejak audit", async () => {
    const r = await call("/api/admin/audit?format=csv&action=OPS_LOGIN_DEMO", { cookie: jar.admin });
    assert.equal(r.status, 200);
    assert.match(r.headers.get("content-type") || "", /text\/csv/);
    assert.match(r.headers.get("content-disposition") || "", /jejak-audit-siaga-ops-\d{4}-\d{2}-\d{2}\.csv/);
    assert.ok(r.text.replace(/^﻿/, "").startsWith("id,waktu,pelaku,peran,aksi"));
  });
  await step("jejak audit terurut terbaru dulu", async () => {
    const ids = (await call("/api/admin/audit?limit=20", { cookie: jar.admin })).json.rows.map((x) => Number(x.id));
    for (let i = 1; i < ids.length; i++) assert.ok(ids[i - 1] > ids[i]);
  });

  console.log(`\n${passed} langkah lulus${process.exitCode ? ", ada yang GAGAL" : ""}.`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
