import type { DasborPayload } from "@/components/dasbor/types";
import type { BoardPayload, PenugasanView, PortalPayload, TugasView } from "@/components/penugasan/types";
import type { LembarDetail, PetaData } from "@/components/peta/types";
import type { SandboxAuditRow, SandboxLaporanItem, SandboxState } from "@/lib/copilot/types";
import {
  COPILOT_SIM_LAPORAN_ID,
  COPILOT_SIM_LEMBAR_ID,
  COPILOT_SIM_PENUGASAN_ID,
  COPILOT_SIM_TUGAS_ID,
  appendSandboxAudit,
  buildSimulatedVolcanoEvent,
  getSandboxLembarDetail,
  isSandboxActive,
  mergeAdminAudit,
  mergeDasborPayload,
  mergePenugasanBoard,
  mergePetaData,
  mergeRelawanPortal,
  mutateSandboxState,
  readSandboxState,
} from "@/lib/copilot/sandboxStore";

let originalFetch: typeof window.fetch | null = null;
let installed = false;

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

async function parseJsonBody(init?: RequestInit): Promise<Record<string, unknown>> {
  if (!init?.body) return {};
  if (typeof init.body === "string") {
    try {
      return JSON.parse(init.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

function resolveSameOriginApiUrl(input: RequestInfo | URL): URL | null {
  try {
    const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(rawUrl, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    if (!url.pathname.startsWith("/api/")) return null;
    return url;
  } catch {
    return null;
  }
}

function buildOfficialSandboxWaMessage(args: {
  relawanName: string;
  tugasJudul: string;
  tugasDeskripsi: string;
  kecName: string;
  kabName: string;
  tugasId: string;
}): { isi: string; tautan: string; adaNomor: boolean } {
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const laporUrl = `${origin}/relawan?tugas=${encodeURIComponent(args.tugasId)}`;
  const isi = [
    `*[SIMULASI CO-PILOT] PENUGASAN LAPANGAN KOMPAK*`,
    ``,
    `Yth. *${args.relawanName}*,`,
    `BPBD Kabupaten Agam menugaskan Anda pada kegiatan:`,
    `*${args.tugasJudul}*`,
    `Lokasi: ${args.kecName}, ${args.kabName} (Zona KRB I — Aman)`,
    `Tugas: ${args.tugasDeskripsi}`,
    ``,
    `*Rekomendasi Resmi PVMBG (G. Marapi, Status Siaga):*`,
    `- Tidak memasuki radius 4,5 km dari Kawah Verbeek.`,
    `- Waspadai potensi lahar di lembah/aliran sungai berhulu puncak saat hujan.`,
    `- Imbau warga menggunakan masker bila terjadi hujan abu.`,
    ``,
    `Konfirmasi tugas & kirim laporan kondisi lapangan:`,
    laporUrl,
    ``,
    `_Catatan: Pesan ini dihasilkan dalam Mode Simulasi Co-Pilot (cache browser, tidak terkirim ke WhatsApp & tidak tersimpan ke database)._`,
  ].join("\n");

  const tautan = `https://wa.me/6281200000000?text=${encodeURIComponent(isi)}`;
  return { isi, tautan, adaNomor: true };
}

function findTugasTitleAndRelawan(
  state: SandboxState,
  penugasanId: string
): { relawanName: string; tugasJudul: string; tugasDeskripsi: string; kecName: string; kabName: string; tugasId: string } {
  for (const t of state.virtualTugas) {
    const p = t.penugasan.find((x) => x.id === penugasanId);
    if (p) {
      return {
        relawanName: p.relawanName,
        tugasJudul: t.judul,
        tugasDeskripsi: t.deskripsi,
        kecName: t.kecName || "Sungai Pua",
        kabName: t.kabName || "KABUPATEN AGAM",
        tugasId: t.id,
      };
    }
  }
  return {
    relawanName: "Rizky Pratama",
    tugasJudul: "Pemasangan Papan Imbauan & Distribusi Masker",
    tugasDeskripsi: "Sosialisasi rekomendasi resmi PVMBG dan distribusi masker di posko nagari luar radius bahaya.",
    kecName: "Sungai Pua",
    kabName: "KABUPATEN AGAM",
    tugasId: COPILOT_SIM_TUGAS_ID,
  };
}

async function handleSandboxMutation(url: URL, method: string, init?: RequestInit): Promise<Response> {
  const path = url.pathname;
  const nowIso = new Date().toISOString();

  // 1. Simulasi kenaikan aktivitas gunung api
  if (path === "/api/pipeline/simulate-event" && method === "POST") {
    const body = await parseJsonBody(init);
    const volcanoCode = String(body.volcanoCode || "MAR").toUpperCase();
    const statusLevel = Number(body.statusLevel || 3);
    const ev = buildSimulatedVolcanoEvent(volcanoCode, statusLevel);

    mutateSandboxState((cur) => ({
      ...cur,
      simulatedEvents: [ev, ...cur.simulatedEvents.filter((e) => e.volcanoCode !== ev.volcanoCode)],
      auditRows: appendSandboxAudit(cur, "SIMULASI_LEMBAR", "lembar_rekomendasi", ev.lembar.id, null, {
        gunung: `G. ${ev.detail.lembar.volcanoName}`,
        tingkat: ev.lembar.statusLabel,
        wilayah_terdampak: ev.items.length,
      }),
    }));
    return jsonRes({ ok: true, lembarId: ev.lembar.id, sandbox: true });
  }

  // 2. Reset simulasi demo (hanya hapus cache sandbox, DB asli tetap utuh)
  if (path === "/api/admin/demo-reset" && method === "POST") {
    mutateSandboxState((cur) => ({
      ...cur,
      simulatedEvents: [],
      dispatchOverrides: {},
      virtualTugas: [],
      tugasPatches: {},
      penugasanPatches: {},
      virtualLaporan: [],
      laporanPatches: {},
      lastWaMessage: null,
      auditRows: appendSandboxAudit(cur, "RESET_SKENARIO_DEMO", "sistem", "sandbox", null, {
        keterangan: "Cache simulasi Co-Pilot dibersihkan",
      }),
    }));
    return jsonRes({ ok: true, sandbox: true });
  }

  // 3. Konfirmasi Pemda T1 / T2 / T3 / Kendala
  const konfMatch = path.match(/^\/api\/konfirmasi\/([^/]+)$/);
  if (konfMatch && method === "PATCH") {
    const dispatchId = decodeURIComponent(konfMatch[1]);
    const body = await parseJsonBody(init);
    const aksi = String(body.aksi || "terima");
    const catatan = typeof body.catatan === "string" ? body.catatan.trim() : "";
    const pj = typeof body.penanggungJawab === "string" ? body.penanggungJawab.trim() : "";

    mutateSandboxState((cur) => {
      const prev = cur.dispatchOverrides[dispatchId];
      let nextPatch = prev ?? { stage: "T0" as const, status: "terkirim" };
      let auditAction = "KONFIRMASI_T1";

      if (aksi === "terima") {
        nextPatch = { ...nextPatch, stage: "T1", status: "diterima", t1: prev?.t1 ?? nowIso };
        auditAction = "KONFIRMASI_T1";
      } else if (aksi === "tindak") {
        nextPatch = {
          ...nextPatch,
          stage: "T2",
          status: "ditindaklanjuti",
          t1: prev?.t1 ?? nowIso,
          t2: nowIso,
          t2Note: catatan || "Posko nagari diaktifkan dan imbauan resmi PVMBG disebarkan ke warga.",
          penanggungJawab: pj || "Kalaksa BPBD Kab. Agam",
        };
        auditAction = "KONFIRMASI_T2";
      } else if (aksi === "selesai") {
        nextPatch = {
          ...nextPatch,
          stage: "T3",
          status: "selesai",
          t1: prev?.t1 ?? nowIso,
          t2: prev?.t2 ?? nowIso,
          t3: nowIso,
          t3Note: catatan || "Seluruh titik prioritas telah ditindaklanjuti.",
        };
        auditAction = "KONFIRMASI_T3";
      } else if (aksi === "kendala") {
        nextPatch = { ...nextPatch, kendala: catatan || "Akses jalan sempit menuju posko." };
        auditAction = "KENDALA_DILAPORKAN";
      }

      return {
        ...cur,
        dispatchOverrides: { ...cur.dispatchOverrides, [dispatchId]: nextPatch },
        auditRows: appendSandboxAudit(
          cur,
          auditAction,
          "pengiriman_wilayah",
          dispatchId,
          { tahap: prev?.stage ?? "T0" },
          { tahap: nextPatch.stage, penanggung_jawab: nextPatch.penanggungJawab ?? null, catatan: catatan || null }
        ),
      };
    });
    return jsonRes({ ok: true, sandbox: true });
  }

  // 4. Buat tugas lapangan baru (/api/tugas)
  if (path === "/api/tugas" && method === "POST") {
    const body = await parseJsonBody(init);
    const id = String(body.sandboxId || `${COPILOT_SIM_TUGAS_ID}-${Date.now().toString(36)}`);
    const penugasanId = String(body.sandboxPenugasanId || `${COPILOT_SIM_PENUGASAN_ID}-${Date.now().toString(36)}`);
    const autoAssign = body.autoAssignRelawan !== false;

    const assignedRelawan: PenugasanView[] = autoAssign
      ? [
          {
            id: penugasanId,
            relawanId: "usr-relawan-agam",
            relawanName: "Rizky Pratama",
            relawanInstitution: "Relawan Nagari Canduang, Agam (simulasi)",
            hasWa: true,
            asal: "dipilih_pemda",
            status: "diminta",
            catatanRelawan: null,
            progres: null,
            progresAt: null,
            diputuskanAt: nowIso,
            createdAt: nowIso,
            waCount: 0,
            waLastAt: null,
          },
        ]
      : [];

    const newTugas: TugasView = {
      id,
      judul: String(body.judul || "Pemasangan Papan Imbauan & Distribusi Masker — Sungai Pua"),
      kategori: String(body.kategori || "Penyampaian informasi ke warga"),
      deskripsi: String(
        body.deskripsi ||
          "Memasang ringkasan rekomendasi resmi PVMBG di kantor nagari Sungai Pua dan membagikan masker ke warga terdampak abu tipis (di luar radius 4,5 km)."
      ),
      kabCode: String(body.kabCode || "1307"),
      kabName: String(body.kabName || "KABUPATEN AGAM"),
      kecCode: String(body.kecCode || "1307090"),
      kecName: String(body.kecName || "Sungai Pua"),
      lat: typeof body.lat === "number" ? body.lat : -0.352,
      lon: typeof body.lon === "number" ? body.lon : 100.415,
      kebutuhan: Number(body.kebutuhan || 3),
      zonaKrb: "KRB I",
      zonaSumber: "magma",
      peringatan: null,
      status: "dibuka",
      lembarId: typeof body.lembarId === "string" ? body.lembarId : COPILOT_SIM_LEMBAR_ID,
      laporanId: typeof body.laporanId === "string" ? body.laporanId : null,
      dibuatOleh: "pemda.agam@siagaops.local",
      createdAt: nowIso,
      isSimulation: true,
      penugasan: assignedRelawan,
      terisi: assignedRelawan.length,
    };

    mutateSandboxState((cur) => ({
      ...cur,
      virtualTugas: [newTugas, ...cur.virtualTugas.filter((t) => t.id !== id)],
      auditRows: appendSandboxAudit(cur, "TUGAS_DIBUAT", "tugas_relawan", id, null, {
        judul: newTugas.judul,
        kecamatan: newTugas.kecName,
        zona_krb: "KRB I (Aman)",
        relawan: assignedRelawan.map((p) => p.relawanName),
      }),
    }));
    return jsonRes({ ok: true, id, penugasanId, sandbox: true });
  }

  // 5. Tambah relawan / ubah status pada tugas tertentu (/api/tugas/[id])
  const tugasMatch = path.match(/^\/api\/tugas\/([^/]+)$/);
  if (tugasMatch && (method === "POST" || method === "PATCH")) {
    const tugasId = decodeURIComponent(tugasMatch[1]);
    const body = await parseJsonBody(init);

    if (method === "POST") {
      const relawanId = String(body.relawanId || "usr-relawan-agam");
      const newP: PenugasanView = {
        id: `png-copilot-${Date.now().toString(36)}`,
        relawanId,
        relawanName: relawanId === "usr-relawan-agam" ? "Rizky Pratama" : "Andi Saputra",
        relawanInstitution: "Relawan Lapangan (simulasi)",
        hasWa: true,
        asal: "dipilih_pemda",
        status: "diminta",
        catatanRelawan: null,
        progres: null,
        progresAt: null,
        diputuskanAt: nowIso,
        createdAt: nowIso,
        waCount: 0,
        waLastAt: null,
      };
      mutateSandboxState((cur) => {
        const prevTp = cur.tugasPatches[tugasId] ?? {};
        return {
          ...cur,
          tugasPatches: {
            ...cur.tugasPatches,
            [tugasId]: { ...prevTp, addedPenugasan: [...(prevTp.addedPenugasan ?? []), newP] },
          },
          auditRows: appendSandboxAudit(cur, "PENUGASAN_DIMINTA", "penugasan", newP.id, null, {
            tugas_id: tugasId,
            relawan: newP.relawanName,
          }),
        };
      });
      return jsonRes({ ok: true, id: newP.id, sandbox: true });
    }

    if (method === "PATCH") {
      const status = (body.status as TugasView["status"]) || "selesai";
      mutateSandboxState((cur) => ({
        ...cur,
        tugasPatches: { ...cur.tugasPatches, [tugasId]: { ...(cur.tugasPatches[tugasId] ?? {}), status } },
        auditRows: appendSandboxAudit(cur, "TUGAS_STATUS", "tugas_relawan", tugasId, null, { status }),
      }));
      return jsonRes({ ok: true, sandbox: true });
    }
  }

  // 6. Susun pesan WhatsApp resmi untuk penugasan (/api/penugasan/[id]/wa)
  const waMatch = path.match(/^\/api\/penugasan\/([^/]+)\/wa$/);
  if (waMatch && method === "POST") {
    const penugasanId = decodeURIComponent(waMatch[1]);
    const curState = readSandboxState();
    const info = curState
      ? findTugasTitleAndRelawan(curState, penugasanId)
      : {
          relawanName: "Rizky Pratama",
          tugasJudul: "Pemasangan Papan Imbauan & Distribusi Masker",
          tugasDeskripsi: "Sosialisasi rekomendasi resmi PVMBG dan distribusi masker di posko nagari.",
          kecName: "Sungai Pua",
          kabName: "KABUPATEN AGAM",
          tugasId: COPILOT_SIM_TUGAS_ID,
        };
    const msg = buildOfficialSandboxWaMessage(info);

    mutateSandboxState((cur) => {
      const prev = cur.penugasanPatches[penugasanId] ?? {};
      return {
        ...cur,
        penugasanPatches: {
          ...cur.penugasanPatches,
          [penugasanId]: {
            ...prev,
            waCountDelta: (prev.waCountDelta ?? 0) + 1,
            waLastAt: nowIso,
          },
        },
        lastWaMessage: { relawanName: info.relawanName, msg },
        auditRows: appendSandboxAudit(cur, "PESAN_WA_DIBUAT", "penugasan", penugasanId, null, {
          relawan: info.relawanName,
          ada_nomor: true,
          bebas_usulan_tim: true,
        }),
      };
    });
    return jsonRes({ ok: true, ...msg, sandbox: true });
  }

  // 7. Aksi status penugasan relawan (/api/penugasan/[id])
  const pngMatch = path.match(/^\/api\/penugasan\/([^/]+)$/);
  if (pngMatch && method === "PATCH") {
    const penugasanId = decodeURIComponent(pngMatch[1]);
    const body = await parseJsonBody(init);
    const aksi = String(body.aksi || "terima");
    const catatan = typeof body.catatan === "string" ? body.catatan.trim() : "";

    mutateSandboxState((cur) => {
      const prev = cur.penugasanPatches[penugasanId] ?? {};
      let status = prev.status;
      let auditAction = "PENUGASAN_DITERIMA";

      if (aksi === "terima") {
        status = "diterima";
        auditAction = "PENUGASAN_DITERIMA";
      } else if (aksi === "mulai") {
        status = "berjalan";
        auditAction = "PENUGASAN_MULAI";
      } else if (aksi === "selesai") {
        status = "selesai";
        auditAction = "PENUGASAN_SELESAI";
      } else if (aksi === "progres") {
        status = "berjalan";
        auditAction = "PENUGASAN_PROGRES";
      } else if (aksi === "tolak") {
        status = cur.currentActor.role === "pemda" ? "ditolak_pemda" : "ditolak_relawan";
        auditAction = "PENUGASAN_DITOLAK";
      }

      return {
        ...cur,
        penugasanPatches: {
          ...cur.penugasanPatches,
          [penugasanId]: {
            ...prev,
            status,
            progres: aksi === "progres" || aksi === "selesai" ? catatan || prev.progres || "Posko nagari siap, papan imbauan terpasang." : prev.progres,
            progresAt: nowIso,
            diputuskanAt: nowIso,
          },
        },
        auditRows: appendSandboxAudit(cur, auditAction, "penugasan", penugasanId, null, {
          aksi,
          status,
          catatan: catatan || null,
        }),
      };
    });
    return jsonRes({ ok: true, sandbox: true });
  }

  // 8. Kirim laporan kondisi lapangan dari Relawan (/api/laporan — FormData atau JSON)
  if (path === "/api/laporan" && method === "POST") {
    let summary = "Hujan abu tipis terpantau di jalur utama Sungai Pua; warga sekitar pasar membutuhkan tambahan masker dan papan info resmi PVMBG.";
    let needs: string[] = ["Masker", "Info ke warga", "Teks rekomendasi resmi"];
    let urgency: "rendah" | "sedang" | "tinggi" = "tinggi";
    let hazard = "VOLCANO";
    let kecCode = "1307090";
    let lat = -0.352;
    let lon = 100.415;
    let dariTugas = true;
    let id = COPILOT_SIM_LAPORAN_ID;

    if (init?.body instanceof FormData) {
      const fd = init.body;
      const s = String(fd.get("summary") || "").trim();
      if (s) summary = s;
      const k = String(fd.get("kecCode") || "").trim();
      if (k) kecCode = k;
      const h = String(fd.get("hazard") || "").trim();
      if (h) hazard = h;
      const u = String(fd.get("urgency") || "").trim();
      if (u === "rendah" || u === "sedang" || u === "tinggi") urgency = u;
      const nRaw = String(fd.get("needs") || "");
      try {
        const parsedNeeds = JSON.parse(nRaw);
        if (Array.isArray(parsedNeeds) && parsedNeeds.length > 0) needs = parsedNeeds.map(String);
      } catch {
        /* pakai default */
      }
      const lt = Number(fd.get("lat"));
      const ln = Number(fd.get("lon"));
      if (Number.isFinite(lt) && Number.isFinite(ln)) {
        lat = lt;
        lon = ln;
      }
      dariTugas = Boolean(fd.get("tugasId"));
      id = `lpr-copilot-${Date.now().toString(36)}`;
    } else {
      const body = await parseJsonBody(init);
      if (typeof body.summary === "string" && body.summary.trim()) summary = body.summary.trim();
      if (Array.isArray(body.needs) && body.needs.length > 0) needs = body.needs.map(String);
      if (body.urgency === "rendah" || body.urgency === "sedang" || body.urgency === "tinggi") urgency = body.urgency;
      if (typeof body.hazard === "string") hazard = body.hazard;
      if (typeof body.kecCode === "string") kecCode = body.kecCode;
      if (typeof body.id === "string") id = body.id;
    }

    const rep: SandboxLaporanItem = {
      id,
      reporterId: "usr-relawan-agam",
      reporterName: "Rizky Pratama",
      lembarId: COPILOT_SIM_LEMBAR_ID,
      lembarTitle: "[SIMULASI] G. Marapi — Kenaikan Aktivitas Level III (Siaga)",
      kabCode: kecCode.slice(0, 4) || "1307",
      kabName: "KABUPATEN AGAM",
      kecCode,
      kecName: kecCode === "1307090" ? "Sungai Pua" : "Canduang",
      lat,
      lon,
      hazard,
      summary,
      needs,
      urgency,
      hasPhoto: false,
      dariTugas,
      createdAt: nowIso,
      teknis: { status: "belum", oleh: null, at: null, catatan: null },
      kebutuhan: { status: "belum", oleh: null, at: null, catatan: null },
    };

    mutateSandboxState((cur) => ({
      ...cur,
      virtualLaporan: [rep, ...cur.virtualLaporan.filter((x) => x.id !== id)],
      auditRows: appendSandboxAudit(cur, "LAPORAN_DIKIRIM", "laporan_lapangan", id, null, {
        kecamatan: rep.kecName,
        urgensi: rep.urgency,
        kebutuhan: rep.needs,
      }),
    }));
    return jsonRes({ ok: true, id, sandbox: true });
  }

  // 9. Verifikasi laporan oleh ESDM (teknis) atau Pemda (kebutuhan)
  const verMatch = path.match(/^\/api\/laporan\/([^/]+)\/verifikasi$/);
  if (verMatch && method === "PATCH") {
    const laporanId = decodeURIComponent(verMatch[1]);
    const body = await parseJsonBody(init);
    const status = String(body.status || "terverifikasi");
    const catatan = typeof body.catatan === "string" ? body.catatan.trim() : null;

    mutateSandboxState((cur) => {
      const lane = cur.currentActor.role === "esdm" ? "teknis" : "kebutuhan";
      const laneVal = {
        status,
        oleh: cur.currentActor.email,
        at: nowIso,
        catatan: catatan || (lane === "teknis" ? "Selaras dengan arah sebaran abu VAR G. Marapi." : "Kebutuhan masker diteruskan ke logistik BPBD."),
      };
      const prev = cur.laporanPatches[laporanId] ?? {};
      const nextPatch = lane === "teknis" ? { ...prev, teknis: laneVal } : { ...prev, kebutuhan: laneVal };
      return {
        ...cur,
        laporanPatches: { ...cur.laporanPatches, [laporanId]: nextPatch },
        auditRows: appendSandboxAudit(
          cur,
          lane === "teknis" ? "VERIFIKASI_TEKNIS" : "VERIFIKASI_KEBUTUHAN",
          "laporan_lapangan",
          laporanId,
          { [lane]: "belum" },
          { [lane]: status, catatan: laneVal.catatan }
        ),
      };
    });
    return jsonRes({ ok: true, sandbox: true });
  }

  // 10. Pengaman umum: cegat semua mutasi API lainnya agar 0 perubahan ke DB
  mutateSandboxState((cur) => ({
    ...cur,
    auditRows: appendSandboxAudit(cur, "AKSI_SANDBOX_DICEGAT", "api", path, null, {
      metode: method,
      keterangan: "Diproses di cache simulasi browser saja (0 perubahan DB)",
    }),
  }));
  return jsonRes({ ok: true, sandbox: true });
}

export function installSandboxFetch(): void {
  if (typeof window === "undefined" || installed) return;
  originalFetch = window.fetch.bind(window);
  installed = true;

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const baseFetch = originalFetch!;
    if (!isSandboxActive()) {
      return baseFetch(input, init);
    }

    const url = resolveSameOriginApiUrl(input);
    if (!url) {
      return baseFetch(input, init);
    }

    const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    const path = url.pathname;

    // 1. Endpoint sesi demo/logout: teruskan ke server dengan header X-Siaga-Sandbox: 1 agar tidak menulis audit_logs
    if (path === "/api/auth/demo" || path === "/api/auth/logout" || path === "/api/auth/me") {
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      headers.set("X-Siaga-Sandbox", "1");
      return baseFetch(input, { ...init, headers });
    }

    // 2. Semua mutasi (POST/PATCH/PUT/DELETE) dicegat di browser — TIDAK PERNAH menyentuh database
    if (method !== "GET" && method !== "HEAD") {
      return handleSandboxMutation(url, method, init);
    }

    // 3. Cek zona untuk lembar simulasi di BuatTugasModal
    if (path === "/api/tugas/zona") {
      const lembarId = url.searchParams.get("lembarId") || "";
      const state = readSandboxState();
      if (state?.simulatedEvents.some((e) => e.lembar.id === lembarId)) {
        return jsonRes({
          level: "aman",
          zonaKrb: "KRB I",
          zonaSumber: "magma",
          jarakKm: 6.4,
          radiusKm: 4.5,
          alasan: "Titik aman di luar radius larangan 4,5 km dari kawah (Simulasi Co-Pilot).",
        });
      }
      return baseFetch(input, init);
    }

    // 4. GET /api/lembar/[id] — langsung sajikan bila lembar berasal dari simulasi cache
    const lembarMatch = path.match(/^\/api\/lembar\/([^/]+)$/);
    if (lembarMatch) {
      const lembarId = decodeURIComponent(lembarMatch[1]);
      const state = readSandboxState();
      if (state?.simulatedEvents.some((e) => e.lembar.id === lembarId)) {
        const merged = getSandboxLembarDetail(lembarId, null, state);
        if (merged) return jsonRes(merged);
      }
      const res = await baseFetch(input, init);
      if (!res.ok || !state) return res;
      const raw = (await res.json()) as LembarDetail;
      return jsonRes(getSandboxLembarDetail(lembarId, raw, state));
    }

    // 5. GET operasional yang digabung dengan overlay cache sandbox
    if (path === "/api/peta") {
      const res = await baseFetch(input, init);
      const state = readSandboxState();
      if (!res.ok || !state) return res;
      const raw = (await res.json()) as PetaData;
      return jsonRes(mergePetaData(raw, state));
    }

    if (path === "/api/tugas") {
      const res = await baseFetch(input, init);
      const state = readSandboxState();
      if (!res.ok || !state) return res;
      const raw = (await res.json()) as BoardPayload;
      return jsonRes(mergePenugasanBoard(raw, state));
    }

    if (path === "/api/relawan") {
      const res = await baseFetch(input, init);
      const state = readSandboxState();
      if (!res.ok || !state) return res;
      const raw = (await res.json()) as PortalPayload;
      return jsonRes(mergeRelawanPortal(raw, state));
    }

    if (path === "/api/dasbor") {
      const res = await baseFetch(input, init);
      const state = readSandboxState();
      if (!res.ok || !state) return res;
      const raw = (await res.json()) as DasborPayload;
      return jsonRes(mergeDasborPayload(raw, state));
    }

    if (path === "/api/admin/audit" && url.searchParams.get("format") !== "csv") {
      const res = await baseFetch(input, init);
      const state = readSandboxState();
      if (!res.ok || !state) return res;
      const raw = (await res.json()) as {
        rows: SandboxAuditRow[];
        nextBefore: string | null;
        actions: Array<{ action: string; n: number }>;
        total: number;
      };
      return jsonRes(mergeAdminAudit(raw, state, url.searchParams));
    }

    return baseFetch(input, init);
  };
}

export function uninstallSandboxFetch(): void {
  if (typeof window === "undefined" || !installed || !originalFetch) return;
  window.fetch = originalFetch;
  installed = false;
}
