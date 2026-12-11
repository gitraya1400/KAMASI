import assert from "node:assert/strict";

const BASE = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const PASS = process.env.DEMO_STAFF_PASSWORD || "siaga-ops-2026";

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

async function loginAs(email) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASS }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}: HTTP ${res.status}`);
  const cookie = res.headers.get("set-cookie")?.split(";")[0] || "";
  assert.ok(cookie.includes("siagaops_session="), "Missing siagaops_session cookie");
  return cookie;
}

async function main() {
  console.log("1. Testing SIAGA OPS pages (/, /lembar, /prioritas, /lapangan, /dasbor, /metodologi)...");
  for (const page of ["/", "/lembar", "/prioritas", "/lapangan", "/dasbor", "/metodologi"]) {
    const r = await fetch(`${BASE}${page}`);
    assert.equal(r.status, 200, `Page ${page} returned ${r.status}`);
  }

  console.log("2. Testing /api/overview & MAGMA snapshot seed (69 volcanoes + 4 Sumbar)...");
  const ov = await reqJson("/api/overview");
  assert.equal(ov.status, 200);
  assert.equal(ov.json.allVolcanoes.length, 69);
  assert.equal(ov.json.sumbarVolcanoes.length, 4);
  assert.ok(ov.json.opsSummary.activeLembar >= 3);
  assert.equal(ov.json.attribution.source, "MAGMA Indonesia, PVMBG");

  console.log("3. Testing PostGIS nearest volcano & /api/geo/my-location...");
  const myMar = await reqJson("/api/geo/my-location?lat=-0.355&lng=100.431");
  assert.equal(myMar.status, 200);
  assert.equal(myMar.json.nearestVolcano.code, "MAR");
  const badCoord = await reqJson("/api/geo/my-location?lat=55&lng=100");
  assert.equal(badCoord.status, 400);

  console.log("4. Testing F4 MCDA Priority Board (ROC weights + Dirichlet Sensitivity)...");
  const prio = await reqJson("/api/prioritas?mode=roc");
  assert.equal(prio.status, 200);
  assert.equal(prio.json.weights.z, 0.521);
  assert.ok(prio.json.activeRegionsCount >= 6);
  assert.ok(prio.json.sensitivity.draws === 200);
  assert.ok(prio.json.sensitivity.spearmanMean >= 0.5);

  console.log("5. Testing Auth & Security blocks (401 unauthenticated & SSRF protection)...");
  assert.equal((await reqJson("/api/lapangan")).status, 401);
  assert.equal((await reqJson("/api/kolaborasi")).status, 401);
  assert.equal((await reqJson("/api/dasbor")).status, 401);
  assert.equal((await reqJson("/api/ringkasan")).status, 401);
  assert.equal(
    (await reqJson("/api/proxy/media?url=http://169.254.169.254/latest/meta-data/")).status,
    400
  );

  console.log("6. Testing RBAC 3 Roles (ESDM, Pemda Agam, Relawan Sumbar)...");
  const esdmCookie = await loginAs("esdm.pvmbg@siagaops.local");
  const pemdaAgamCookie = await loginAs("pemda.agam@siagaops.local");
  const relawanCookie = await loginAs("relawan.sumbar@siagaops.local");

  // F1 & F2: Lembar + Dispatches
  const lembarRes = await reqJson("/api/lembar", { headers: { Cookie: pemdaAgamCookie } });
  assert.equal(lembarRes.status, 200);
  assert.ok(lembarRes.json.items.length >= 3);
  const marLembar = lembarRes.json.items.find((l) => l.id === "lmb-mar-01");
  assert.ok(marLembar && marLembar.extracted_actions.length >= 3, "F1 rule extractor should output checklist");

  // Pemda Agam confirms T1/T2 on Agam dispatch -> 200
  const okConfirm = await reqJson("/api/konfirmasi", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: pemdaAgamCookie },
    body: JSON.stringify({
      dispatchId: "dsp-mar-agam-02",
      action: "confirm_t2",
      note: "Portal akses ladang atas di Batu Palano telah diperiksa.",
    }),
  });
  assert.equal(okConfirm.status, 200);

  // Pemda Agam tries confirming Tanah Datar dispatch -> 403 Forbidden!
  const crossKabConfirm = await reqJson("/api/konfirmasi", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: pemdaAgamCookie },
    body: JSON.stringify({ dispatchId: "dsp-mar-td-01", action: "confirm_t1" }),
  });
  assert.equal(crossKabConfirm.status, 403);

  // Relawan tries confirming dispatch -> 403 Forbidden!
  const relConfirm = await reqJson("/api/konfirmasi", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: relawanCookie },
    body: JSON.stringify({ dispatchId: "dsp-mar-agam-01", action: "confirm_t3" }),
  });
  assert.equal(relConfirm.status, 403);

  console.log("7. Testing F3 Field Report submission, EXIF-strip upload guard, & ESDM verification...");
  // Minimal valid JPEG with APP1 EXIF marker to test stripImageExifMetadata
  const fakeExifJpeg = Buffer.from([
    0xff, 0xd8, // SOI
    0xff, 0xe1, 0x00, 0x0a, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x11, 0x22, // APP1 EXIF (10 bytes len)
    0xff, 0xda, 0x00, 0x04, 0x01, 0x02, // SOS
    0xff, 0xd9, // EOI
  ]);
  const fdNoConsent = new FormData();
  fdNoConsent.append("file", new Blob([fakeExifJpeg], { type: "image/jpeg" }), "test.jpg");
  fdNoConsent.append("consent", "false");
  const upNoConsent = await fetch(`${BASE}/api/lapangan/upload`, {
    method: "POST",
    headers: { Cookie: relawanCookie },
    body: fdNoConsent,
  });
  assert.equal(upNoConsent.status, 400, "Upload without consent must fail 400");

  const fdOk = new FormData();
  fdOk.append("file", new Blob([fakeExifJpeg], { type: "image/jpeg" }), "test.jpg");
  fdOk.append("consent", "true");
  const upOk = await fetch(`${BASE}/api/lapangan/upload`, {
    method: "POST",
    headers: { Cookie: relawanCookie },
    body: fdOk,
  });
  assert.equal(upOk.status, 200);
  const upJson = await upOk.json();
  assert.equal(upJson.exifStripped, true);
  assert.ok(upJson.savedBytes < upJson.originalBytes, "EXIF APP1 segment should be stripped");

  const repCreate = await reqJson("/api/lapangan", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: relawanCookie },
    body: JSON.stringify({
      kecCode: "1306070",
      hazardType: "VOLCANO",
      conditionSummary: "Uji laporan relawan di zona aman Canduang dengan foto tanpa EXIF.",
      needsList: ["Masker medis"],
      urgency: "sedang",
      photoPath: upJson.fileName,
      photoConsent: true,
    }),
  });
  assert.equal(repCreate.status, 200);
  assert.equal(repCreate.json.verification_status, "belum_terverifikasi");

  // Relawan cannot verify own report -> 403
  const selfVerif = await reqJson("/api/lapangan", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: relawanCookie },
    body: JSON.stringify({ id: repCreate.json.id, verificationStatus: "terverifikasi" }),
  });
  assert.equal(selfVerif.status, 403);

  // ESDM verifies report -> 200
  const esdmVerif = await reqJson("/api/lapangan", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: esdmCookie },
    body: JSON.stringify({
      id: repCreate.json.id,
      verificationStatus: "terverifikasi",
      verificationNote: "Diverifikasi oleh tim ESDM/Pos PGA.",
    }),
  });
  assert.equal(esdmVerif.status, 200);

  console.log("8. Testing F5 Collaboration (Relawan offer -> Pemda accept), F6 Dashboard M1-M6, & F7 Brief...");
  const offerRes = await reqJson("/api/kolaborasi", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: relawanCookie },
    body: JSON.stringify({
      taskId: "kol-sim-02",
      action: "offer",
      note: "Siap membantu pemasangan papan informasi di luar radius 3 km.",
    }),
  });
  assert.equal(offerRes.status, 200);

  const acceptRes = await reqJson("/api/kolaborasi", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: pemdaAgamCookie },
    body: JSON.stringify({
      taskId: "kol-sim-02",
      action: "decide_offer",
      volunteerEmail: "relawan.sumbar@siagaops.local",
      decision: "diterima",
    }),
  });
  assert.equal(acceptRes.status, 200);

  // F6 ESDM Dashboard + M1-M6
  const dasborRes = await reqJson("/api/dasbor", { headers: { Cookie: esdmCookie } });
  assert.equal(dasborRes.status, 200);
  assert.ok(dasborRes.json.metrics.measurements.m1BacktestFlores.models.length === 4);
  assert.ok(dasborRes.json.metrics.auditLogs.length >= 3);

  // F7 Decision Brief
  const briefRes = await reqJson("/api/ringkasan", { headers: { Cookie: pemdaAgamCookie } });
  assert.equal(briefRes.status, 200);
  assert.ok(briefRes.json.activeLembar.length >= 1);
  assert.ok(briefRes.json.topPriorityRegions.length >= 3);

  // ESDM simulate new lembar dispatch + snapshot export
  const simRes = await reqJson("/api/pipeline/simulate-event", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: esdmCookie },
    body: JSON.stringify({
      volcanoCode: "MAR",
      kabName: "KABUPATEN AGAM",
      title: "Uji Simulasi Rekomendasi Erupsi Marapi",
      officialText: "Masyarakat agar tidak memasuki radius 3 km dari kawah aktif dan mewaspadai lahar saat hujan.",
    }),
  });
  assert.equal(simRes.status, 200);
  assert.ok(simRes.json.lembarId);
  assert.ok(simRes.json.dispatchesCreated >= 1);

  const snapRes = await reqJson("/api/pipeline/snapshot", { headers: { Cookie: esdmCookie } });
  assert.equal(snapRes.status, 200);
  assert.equal(snapRes.json.snapshot_meta.contains_credentials, false);
  assert.equal(snapRes.json.counts.volcanoes, 69);

  console.log("9. Testing SSE real-time stream (/api/stream)...");
  const ac = new AbortController();
  const sseResp = await fetch(`${BASE}/api/stream`, { signal: ac.signal });
  assert.equal(sseResp.status, 200);
  assert.ok(sseResp.headers.get("content-type")?.includes("text/event-stream"));
  const reader = sseResp.body.getReader();
  const firstChunk = await reader.read();
  const sseText = new TextDecoder().decode(firstChunk.value);
  assert.ok(sseText.includes("event: heartbeat"), "SSE stream should emit initial heartbeat");
  ac.abort();

  console.log("ALL_SIAGA_OPS_E2E_CHECKS_PASSED");
}

main().catch((err) => {
  console.error("E2E_FAILED:", err);
  process.exit(1);
});
