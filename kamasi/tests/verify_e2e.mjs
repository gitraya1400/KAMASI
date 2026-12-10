import assert from "node:assert/strict";

const BASE = process.env.TEST_BASE_URL || "http://127.0.0.1:3100";

async function reqJson(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, opts);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, json };
}

async function main() {
  console.log("1. Testing public pages...");
  for (const page of ["/", "/simulator", "/dashboard", "/metodologi"]) {
    const r = await fetch(`${BASE}${page}`);
    assert.equal(r.status, 200, `Page ${page} returned ${r.status}`);
  }

  console.log("2. Testing /api/overview & MAGMA snapshot seed...");
  const ov = await reqJson("/api/overview");
  assert.equal(ov.status, 200);
  assert.equal(ov.json.allVolcanoes.length, 69, "Should seed 69 volcanoes");
  assert.equal(ov.json.sumbarVolcanoes.length, 4, "Should highlight 4 Sumbar volcanoes (MAR, TAL, TAN, KER)");
  assert.equal(ov.json.attribution.source, "MAGMA Indonesia, PVMBG");

  console.log("3. Testing /api/volcanoes?code=MAR...");
  const mar = await reqJson("/api/volcanoes?code=MAR");
  assert.equal(mar.status, 200);
  assert.equal(mar.json.volcano.code, "MAR");
  assert.equal(mar.json.volcano.status_level, 2);

  console.log("4. Testing /api/geo/my-location (Marapi, Padang, out-of-range)...");
  const myMar = await reqJson("/api/geo/my-location?lat=-0.355&lng=100.431");
  assert.equal(myMar.status, 200);
  assert.equal(myMar.json.nearestVolcano.code, "MAR");

  const myPdg = await reqJson("/api/geo/my-location?lat=-0.947&lng=100.358");
  assert.equal(myPdg.status, 200);
  assert.ok(myPdg.json.nearestShelters.length >= 1, "Padang should return nearby TES shelters");

  const badCoord = await reqJson("/api/geo/my-location?lat=55&lng=100");
  assert.equal(badCoord.status, 400);

  console.log("5. Testing /api/claims/verify golden cases...");
  const c1 = await reqJson("/api/claims/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Apakah benar Gunung Marapi meletus pada tanggal 4 Desember 2026 malam?" }),
  });
  assert.equal(c1.status, 200);
  assert.equal(c1.json.verdict, "MATCHED", `Expected MATCHED, got ${c1.json.verdict}`);

  const c2 = await reqJson("/api/claims/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Gunung Marapi sudah naik Level IV Awas" }),
  });
  assert.equal(c2.status, 200);
  assert.equal(c2.json.verdict, "CONFLICTING");

  const c3 = await reqJson("/api/claims/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Viral video Gunung Anak Krakatau meletus tanggal 4 Juli 2026" }),
  });
  assert.equal(c3.status, 200);
  assert.equal(c3.json.verdict, "CONFLICTING");

  const c4 = await reqJson("/api/claims/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Bakal ada gempa Padang M 7.8 berpotensi tsunami besok jam 3 sore" }),
  });
  assert.equal(c4.status, 200);
  assert.equal(c4.json.verdict, "OUT_OF_SCOPE");
  assert.ok(c4.json.tsunamiNotice.includes("BMKG"));

  const c5 = await reqJson("/api/claims/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Gunung Talang meletus besar barusan pagi ini" }),
  });
  assert.equal(c5.status, 200);
  assert.equal(c5.json.verdict, "STALE_DATA");

  console.log("6. Testing Auth & Security blocks (401 unauthenticated & SSRF protection)...");
  const unauthCheckins = await reqJson("/api/hilir/checkins");
  assert.equal(unauthCheckins.status, 401);

  const unauthUpload = await reqJson("/api/hilir/upload", { method: "POST" });
  assert.equal(unauthUpload.status, 401);

  const ssrfAttempt = await reqJson("/api/proxy/media?url=http://169.254.169.254/latest/meta-data/");
  assert.equal(ssrfAttempt.status, 400);

  console.log("7. Testing Relawan login, RBAC scopeKab, & Pemerintah priorities...");
  const loginRelawan = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "relawan.agam@kamasi.local",
      password: process.env.DEMO_STAFF_PASSWORD || "kamasi-demo-staf-2026",
    }),
  });
  assert.equal(loginRelawan.status, 200);
  const relawanCookie = loginRelawan.headers.get("set-cookie")?.split(";")[0] || "";
  assert.ok(relawanCookie.includes("kamasi_staff_session="));

  const relawanData = await reqJson("/api/hilir/checkins", {
    headers: { Cookie: relawanCookie },
  });
  assert.equal(relawanData.status, 200);
  assert.ok(
    relawanData.json.checkins.every((c) =>
      ["KABUPATEN AGAM", "KOTA BUKITTINGGI", "KOTA PADANG PANJANG"].includes(c.kab_name)
    ),
    "Relawan Agam should only receive checkins in their scopeKab"
  );

  // Relawan Agam mencoba memverifikasi tiket Tanah Datar -> harus 403 Forbidden!
  const crossScope = await reqJson("/api/hilir/checkins", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: relawanCookie },
    body: JSON.stringify({ id: "sim-chk-03", verificationStatus: "verified" }),
  });
  assert.equal(crossScope.status, 403);

  const loginGov = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "pemerintah.sumbar@kamasi.local",
      password: process.env.DEMO_STAFF_PASSWORD || "kamasi-demo-staf-2026",
    }),
  });
  assert.equal(loginGov.status, 200);
  const govCookie = loginGov.headers.get("set-cookie")?.split(";")[0] || "";
  const govData = await reqJson("/api/hilir/checkins", { headers: { Cookie: govCookie } });
  assert.equal(govData.status, 200);
  assert.ok(govData.json.priorityReport.rows.length >= 10);
  assert.ok(govData.json.auditLogs.length >= 1);

  console.log("ALL_E2E_CHECKS_PASSED");
}

main().catch((err) => {
  console.error("E2E_FAILED:", err);
  process.exit(1);
});
