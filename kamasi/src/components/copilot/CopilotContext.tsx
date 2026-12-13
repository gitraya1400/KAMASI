"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useOpsAuth } from "@/components/auth/AuthContext";
import {
  COPILOT_SIM_DISPATCH_ID,
  COPILOT_SIM_LAPORAN_ID,
  COPILOT_SIM_LEMBAR_ID,
  COPILOT_SIM_PENUGASAN_ID,
  COPILOT_SIM_TUGAS_ID,
  createEmptySandboxState,
  dispatchCopilotUiEvent,
  mutateSandboxState,
  readSandboxState,
  subscribeSandboxStore,
  writeSandboxState,
} from "@/lib/copilot/sandboxStore";
import { installSandboxFetch, uninstallSandboxFetch } from "@/lib/copilot/sandboxFetch";
import { COPILOT_TOUR_STEPS, ROLE_ACTOR_META } from "@/lib/copilot/tourSteps";
import { BAB_DEMO, adeganUntukLangkah, durasiAdegan } from "@/lib/copilot/interlude";
import type { CopilotAdegan, CopilotTourStep, SandboxState } from "@/lib/copilot/types";

interface CopilotContextValue {
  active: boolean;
  busy: boolean;
  actionBusy: boolean;
  stepIndex: number;
  totalSteps: number;
  currentStep: CopilotTourStep;
  completedStepIds: string[];
  /** false = auto-demo sedang dijeda */
  autoPlay: boolean;
  adegan: CopilotAdegan;
  /** Kunci unik adegan saat ini (untuk memulai ulang animasi) */
  adeganKey: string;
  /** Lama adegan sebelum lanjut sendiri (ms); null = menunggu pengguna */
  durasiMs: number | null;
  auditCount: number;
  statusMessage: string | null;
  /** Auto-demo selalu berjalan otomatis; tidak ada mode panduan manual */
  startTour: () => Promise<void>;
  stopTour: () => Promise<void>;
  /** Lompat ke adegan berikutnya sekarang (tombol panah/Lanjut) */
  lanjutkan: () => Promise<void>;
  toggleAutoPlay: () => void;
}

const CopilotContext = createContext<CopilotContextValue | null>(null);

// Pasang interceptor segera bila tab di-reload saat mode simulasi sedang aktif
if (typeof window !== "undefined" && readSandboxState()?.active) {
  installSandboxFetch();
}

function waitMs(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export function CopilotProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, refreshAuth } = useOpsAuth();

  const [state, setState] = useState<SandboxState | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const userRef = useRef(user);
  const pathnameRef = useRef(pathname);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busyRef = useRef(false);
  const actionBusyRef = useRef(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  // Sinkronkan state dari sessionStorage sesudah mount (aman SSR)
  useEffect(() => {
    const sync = () => {
      const s = readSandboxState();
      setState(s ? { ...s } : null);
      if (s?.active) installSandboxFetch();
    };
    sync();
    return subscribeSandboxStore(sync);
  }, []);

  const switchDemoAccount = useCallback(
    async (demoUserId: string) => {
      const actor = ROLE_ACTOR_META[demoUserId];
      if (actor) {
        mutateSandboxState((cur) => ({ ...cur, currentActor: actor }));
      }
      if (userRef.current?.id === demoUserId) return;

      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Siaga-Sandbox": "1",
        },
        body: JSON.stringify({ userId: demoUserId }),
      });
      if (res.ok) {
        await refreshAuth();
      }
    },
    [refreshAuth]
  );

  const setBusyFlag = useCallback((v: boolean) => {
    busyRef.current = v;
    setBusy(v);
  }, []);

  const setActionBusyFlag = useCallback((v: boolean) => {
    actionBusyRef.current = v;
    setActionBusy(v);
  }, []);

  const navigateToStep = useCallback(
    async (index: number, adegan: CopilotAdegan) => {
      const clamped = Math.max(0, Math.min(COPILOT_TOUR_STEPS.length - 1, index));
      const step = COPILOT_TOUR_STEPS[clamped];
      if (!step) return;

      setBusyFlag(true);
      setStatusMessage(null);
      try {
        // Tutup modal/drawer dari langkah sebelumnya agar layar bersih
        dispatchCopilotUiEvent({ type: "peta:close-drawers" });
        dispatchCopilotUiEvent({ type: "penugasan:close-modals" });

        // Adegan diganti lebih dulu agar lapisan interlude langsung menutup layar selama halaman berganti
        mutateSandboxState((cur) => ({ ...cur, stepIndex: clamped, adegan }));
        await switchDemoAccount(step.demoUserId);

        const targetUrl = step.route;
        const currentFull =
          typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : pathnameRef.current;

        if (currentFull !== targetUrl) {
          router.push(targetUrl);
          // Tunggu sampai halaman tujuan benar-benar terbuka agar adegan tidak berjalan di atas halaman lama
          const targetPath = targetUrl.split("?")[0];
          const mulai = Date.now();
          while (window.location.pathname !== targetPath && Date.now() - mulai < 12000) {
            await waitMs(120);
          }
          await waitMs(450);
        }

        // Atur tab bawaan sesuai langkah agar elemen target langsung terlihat
        if (step.id === "step-1-esdm-alert") {
          dispatchCopilotUiEvent({ type: "peta:set-tab", tab: "antrean" });
          dispatchCopilotUiEvent({ type: "peta:refresh" });
        } else if (step.id === "step-2-esdm-cctv") {
          dispatchCopilotUiEvent({ type: "peta:set-tab", tab: "kejadian" });
        } else if (step.id === "step-3-pemda-konfirmasi") {
          dispatchCopilotUiEvent({ type: "peta:set-tab", tab: "antrean" });
          dispatchCopilotUiEvent({ type: "peta:refresh" });
        } else if (step.id === "step-4-pemda-tugas" || step.id === "step-5-pemda-wa") {
          dispatchCopilotUiEvent({ type: "penugasan:refresh" });
        } else if (step.id === "step-6-relawan-aksi") {
          dispatchCopilotUiEvent({ type: "relawan:set-tab", tab: "tugas" });
          dispatchCopilotUiEvent({ type: "relawan:refresh" });
        } else if (step.id === "step-7-relawan-lapor") {
          dispatchCopilotUiEvent({ type: "relawan:set-tab", tab: "lapor" });
        } else if (step.id === "step-8-esdm-verifikasi") {
          dispatchCopilotUiEvent({ type: "dasbor:set-tab", tab: "verifikasi" });
          dispatchCopilotUiEvent({ type: "dasbor:refresh" });
        } else if (step.id === "step-9-esdm-dasbor") {
          dispatchCopilotUiEvent({ type: "dasbor:set-tab", tab: "waktu" });
          dispatchCopilotUiEvent({ type: "dasbor:refresh" });
        } else if (step.id === "step-10-admin-audit") {
          dispatchCopilotUiEvent({ type: "admin:refresh" });
        }
      } finally {
        setBusyFlag(false);
      }
    },
    [router, setBusyFlag, switchDemoAccount]
  );

  const startTour = useCallback(async () => {
    if (busyRef.current) return;
    const originPath =
      typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : pathnameRef.current || "/masuk";
    const initial = createEmptySandboxState({
      userId: userRef.current?.id ?? null,
      role: userRef.current?.role ?? null,
      path: originPath,
    });
    initial.autoPlay = true;
    writeSandboxState(initial);
    installSandboxFetch();
    await navigateToStep(0, adeganUntukLangkah(0));
  }, [navigateToStep]);

  const stopTour = useCallback(async () => {
    if (autoTimerRef.current) {
      clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    const cur = readSandboxState();
    const origin = cur?.origin ?? { userId: null, role: null, path: "/masuk" };

    setBusyFlag(true);
    try {
      dispatchCopilotUiEvent({ type: "peta:close-drawers" });
      dispatchCopilotUiEvent({ type: "penugasan:close-modals" });

      // Hapus cache simulasi & copot interceptor
      writeSandboxState(null);
      uninstallSandboxFetch();

      // Kembalikan sesi asli pengguna (tanpa tulis audit_logs)
      if (origin.userId) {
        await fetch("/api/auth/demo", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Siaga-Sandbox": "1" },
          body: JSON.stringify({ userId: origin.userId }),
        }).catch(() => {});
        await refreshAuth();
        router.replace(origin.path && origin.path !== "/masuk" ? origin.path : "/peta");
      } else {
        await fetch("/api/auth/logout", {
          method: "POST",
          headers: { "X-Siaga-Sandbox": "1" },
        }).catch(() => {});
        await refreshAuth();
        router.replace("/masuk");
      }
      router.refresh();
    } finally {
      setBusyFlag(false);
      setStatusMessage(null);
    }
  }, [refreshAuth, router, setBusyFlag]);

  const markStepDone = useCallback((stepId: string, msg: string) => {
    mutateSandboxState((cur) => ({
      ...cur,
      completedStepIds: cur.completedStepIds.includes(stepId) ? cur.completedStepIds : [...cur.completedStepIds, stepId],
    }));
    setStatusMessage(msg);
  }, []);

  /** Memastikan prasyarat cache tersedia jika pengguna melompat langsung ke langkah tengah */
  const ensureMarapiSimulated = useCallback(async () => {
    const cur = readSandboxState();
    if (!cur?.simulatedEvents.some((e) => e.lembar.id === COPILOT_SIM_LEMBAR_ID)) {
      await fetch("/api/pipeline/simulate-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ volcanoCode: "MAR", statusLevel: 3 }),
      });
    }
  }, []);

  const ensureTugasCreated = useCallback(async () => {
    await ensureMarapiSimulated();
    const cur = readSandboxState();
    if (!cur?.virtualTugas.some((t) => t.id === COPILOT_SIM_TUGAS_ID)) {
      await fetch("/api/tugas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sandboxId: COPILOT_SIM_TUGAS_ID,
          sandboxPenugasanId: COPILOT_SIM_PENUGASAN_ID,
          lembarId: COPILOT_SIM_LEMBAR_ID,
          kabCode: "1307",
          kabName: "KABUPATEN AGAM",
          kecCode: "1307090",
          kecName: "Sungai Pua",
          lat: -0.352,
          lon: 100.415,
          judul: "Pemasangan Papan Imbauan & Distribusi Masker — Sungai Pua",
          kategori: "Penyampaian informasi ke warga",
          deskripsi:
            "Memasang ringkasan rekomendasi resmi PVMBG di posko nagari Sungai Pua (KRB I — di luar radius 4,5 km) dan menyiapkan distribusi masker warga.",
          kebutuhan: 3,
          autoAssignRelawan: true,
        }),
      });
    }
  }, [ensureMarapiSimulated]);

  const ensureLaporanSubmitted = useCallback(async () => {
    await ensureTugasCreated();
    const cur = readSandboxState();
    if (!cur?.virtualLaporan.some((r) => r.id === COPILOT_SIM_LAPORAN_ID)) {
      await fetch("/api/laporan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: COPILOT_SIM_LAPORAN_ID,
          kecCode: "1307090",
          hazard: "VOLCANO",
          urgency: "tinggi",
          needs: ["Masker", "Info ke warga", "Teks rekomendasi resmi"],
          summary:
            "Hujan abu tipis terpantau di jalur utama Sungai Pua; warga sekitar pasar membutuhkan tambahan masker dan papan ringkasan rekomendasi resmi PVMBG.",
        }),
      });
    }
  }, [ensureTugasCreated]);

  const runCurrentStepAction = useCallback(async () => {
    const cur = readSandboxState();
    if (!cur || actionBusyRef.current || busyRef.current) return;
    const step = COPILOT_TOUR_STEPS[cur.stepIndex];
    if (!step) return;

    setActionBusyFlag(true);
    try {
      switch (step.id) {
        case "step-1-esdm-alert": {
          await ensureMarapiSimulated();
          dispatchCopilotUiEvent({ type: "peta:set-tab", tab: "antrean" });
          dispatchCopilotUiEvent({ type: "peta:refresh" });
          markStepDone(step.id, "Simulasi G. Marapi (Level III Siaga) aktif di cache — 3 kecamatan masuk antrean!");
          break;
        }

        case "step-2-esdm-cctv": {
          dispatchCopilotUiEvent({ type: "peta:set-tab", tab: "kejadian" });
          await waitMs(180);
          dispatchCopilotUiEvent({ type: "peta:open-volcano", volcanoCode: "AWU" });
          markStepDone(step.id, "Panel Gunung Api & 3 kamera CCTV resmi MAGMA (G. Awu) dibuka.");
          break;
        }

        case "step-3-pemda-konfirmasi": {
          await ensureMarapiSimulated();
          dispatchCopilotUiEvent({ type: "peta:refresh" });
          await waitMs(220);
          dispatchCopilotUiEvent({ type: "peta:open-first-item", kabCode: "1307", lembarId: COPILOT_SIM_LEMBAR_ID });
          await waitMs(350);
          await fetch(`/api/konfirmasi/${COPILOT_SIM_DISPATCH_ID}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ aksi: "terima", paham: true }),
          });
          await waitMs(250);
          await fetch(`/api/konfirmasi/${COPILOT_SIM_DISPATCH_ID}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              aksi: "tindak",
              penanggungJawab: "Kalaksa BPBD Kab. Agam",
              catatan: "Posko Nagari Sungai Pua diaktifkan; surat edaran radius 4,5 km PVMBG disebarkan ke wali nagari.",
            }),
          });
          dispatchCopilotUiEvent({ type: "peta:refresh" });
          markStepDone(
            step.id,
            "Penerimaan rekomendasi & catatan tindak lanjut awal Sungai Pua tercatat di cache (progres hijau)."
          );
          break;
        }

        case "step-4-pemda-tugas": {
          await ensureTugasCreated();
          dispatchCopilotUiEvent({ type: "penugasan:refresh" });
          markStepDone(step.id, "Tugas KRB I Sungai Pua terbuat & relawan Rizky Pratama langsung ditugaskan.");
          break;
        }

        case "step-5-pemda-wa": {
          await ensureTugasCreated();
          const res = await fetch(`/api/penugasan/${COPILOT_SIM_PENUGASAN_ID}/wa`, { method: "POST" });
          const j = (await res.json()) as { isi?: string; tautan?: string; adaNomor?: boolean };
          dispatchCopilotUiEvent({ type: "penugasan:refresh" });
          if (j.isi && j.tautan) {
            dispatchCopilotUiEvent({
              type: "penugasan:open-wa",
              relawanName: "Rizky Pratama",
              msg: { isi: j.isi, tautan: j.tautan, adaNomor: Boolean(j.adaNomor) },
            });
          }
          markStepDone(step.id, "Pratinjau pesan WhatsApp resmi untuk Rizky Pratama tampil (tidak terkirim sungguhan).");
          break;
        }

        case "step-6-relawan-aksi": {
          await ensureTugasCreated();
          await fetch(`/api/penugasan/${COPILOT_SIM_PENUGASAN_ID}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ aksi: "terima" }),
          });
          await waitMs(220);
          await fetch(`/api/penugasan/${COPILOT_SIM_PENUGASAN_ID}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              aksi: "mulai",
              catatan: "Tim relawan tiba di Posko Nagari Sungai Pua (luar radius 4,5 km), memasang papan imbauan resmi.",
            }),
          });
          dispatchCopilotUiEvent({ type: "relawan:set-tab", tab: "tugas" });
          dispatchCopilotUiEvent({ type: "relawan:refresh" });
          markStepDone(step.id, "Rizky Pratama menerima & memulai tugas lapangan di Sungai Pua.");
          break;
        }

        case "step-7-relawan-lapor": {
          await ensureLaporanSubmitted();
          dispatchCopilotUiEvent({ type: "relawan:refresh" });
          await waitMs(200);
          dispatchCopilotUiEvent({ type: "relawan:set-tab", tab: "laporan" });
          markStepDone(step.id, "Laporan lapangan terkirim & muncul di Riwayat Laporan (menunggu ESDM & Pemda).");
          break;
        }

        case "step-8-esdm-verifikasi": {
          await ensureLaporanSubmitted();
          await fetch(`/api/laporan/${COPILOT_SIM_LAPORAN_ID}/verifikasi`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              status: "terverifikasi",
              catatan: "Sesuai sebaran abu tipis arah barat laut pada laporan aktivitas VAR G. Marapi.",
            }),
          });
          dispatchCopilotUiEvent({ type: "dasbor:set-tab", tab: "verifikasi" });
          dispatchCopilotUiEvent({ type: "dasbor:refresh" });
          markStepDone(step.id, "ESDM menyetujui verifikasi teknis — indikator V aktif untuk Sungai Pua!");
          break;
        }

        case "step-9-esdm-dasbor": {
          await ensureMarapiSimulated();
          dispatchCopilotUiEvent({ type: "dasbor:set-tab", tab: "waktu" });
          dispatchCopilotUiEvent({ type: "dasbor:refresh" });
          markStepDone(
            step.id,
            "Dasbor Progres Wilayah menampilkan pembaruan capaian penerimaan & tindak lanjut dalam batas waktu respons."
          );
          break;
        }

        case "step-10-admin-audit": {
          dispatchCopilotUiEvent({ type: "admin:refresh" });
          markStepDone(step.id, "Seluruh alur 4 peran tampil lengkap di Jejak Audit cache — database asli 100% bersih!");
          break;
        }
      }
    } finally {
      setActionBusyFlag(false);
    }
  }, [ensureLaporanSubmitted, ensureMarapiSimulated, ensureTugasCreated, markStepDone, setActionBusyFlag]);

  /** Maju satu adegan: fase interlude berikutnya, jalankan aksi langkah, pindah langkah, atau penutup */
  const lanjutkan = useCallback(async () => {
    const cur = readSandboxState();
    if (!cur || busyRef.current || actionBusyRef.current) return;
    const adegan: CopilotAdegan = cur.adegan ?? { jenis: "langkah" };

    if (adegan.jenis === "penutup") return;

    if (adegan.jenis === "interlude") {
      const bab = BAB_DEMO[adegan.bab];
      const berikut: CopilotAdegan =
        bab && adegan.fase + 1 < bab.fase.length
          ? { jenis: "interlude", bab: adegan.bab, fase: adegan.fase + 1 }
          : { jenis: "langkah" };
      mutateSandboxState((s) => ({ ...s, adegan: berikut }));
      return;
    }

    const step = COPILOT_TOUR_STEPS[cur.stepIndex];
    if (!step) return;
    if (!cur.completedStepIds.includes(step.id)) {
      await runCurrentStepAction();
      return;
    }
    if (cur.stepIndex >= COPILOT_TOUR_STEPS.length - 1) {
      dispatchCopilotUiEvent({ type: "peta:close-drawers" });
      dispatchCopilotUiEvent({ type: "penugasan:close-modals" });
      mutateSandboxState((s) => ({ ...s, adegan: { jenis: "penutup" } }));
      return;
    }
    const next = cur.stepIndex + 1;
    await navigateToStep(next, adeganUntukLangkah(next));
  }, [navigateToStep, runCurrentStepAction]);

  const toggleAutoPlay = useCallback(() => {
    mutateSandboxState((cur) => ({ ...cur, autoPlay: !cur.autoPlay }));
  }, []);

  const active = Boolean(state?.active);
  const autoPlay = Boolean(state?.autoPlay);
  const stepIndex = state?.stepIndex ?? 0;
  const completedStepIds = useMemo(() => state?.completedStepIds ?? [], [state?.completedStepIds]);
  const currentStep = COPILOT_TOUR_STEPS[stepIndex] ?? COPILOT_TOUR_STEPS[0];
  const currentStepDone = completedStepIds.includes(currentStep.id);
  const adegan = useMemo<CopilotAdegan>(() => state?.adegan ?? { jenis: "langkah" }, [state?.adegan]);
  const adeganKey =
    adegan.jenis === "interlude"
      ? `i-${adegan.bab}-${adegan.fase}`
      : adegan.jenis === "langkah"
        ? `l-${stepIndex}-${currentStepDone ? "selesai" : "awal"}`
        : "penutup";
  const durasiMs = durasiAdegan(adegan, stepIndex, currentStepDone);

  // Mesin auto-demo: tiap adegan berjalan selama durasinya lalu lanjut sendiri (berhenti saat dijeda)
  useEffect(() => {
    if (autoTimerRef.current) {
      clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    if (!active || !autoPlay || busy || actionBusy || durasiMs === null) return;

    autoTimerRef.current = setTimeout(() => {
      autoTimerRef.current = null;
      void lanjutkan();
    }, durasiMs);

    return () => {
      if (autoTimerRef.current) {
        clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
    };
  }, [active, autoPlay, busy, actionBusy, adeganKey, durasiMs, lanjutkan]);

  const value = useMemo<CopilotContextValue>(
    () => ({
      active,
      busy,
      actionBusy,
      stepIndex,
      totalSteps: COPILOT_TOUR_STEPS.length,
      currentStep,
      completedStepIds,
      autoPlay,
      adegan,
      adeganKey,
      durasiMs,
      auditCount: state?.auditRows.length ?? 0,
      statusMessage,
      startTour,
      stopTour,
      lanjutkan,
      toggleAutoPlay,
    }),
    [
      active,
      busy,
      actionBusy,
      stepIndex,
      currentStep,
      completedStepIds,
      autoPlay,
      adegan,
      adeganKey,
      durasiMs,
      state?.auditRows.length,
      statusMessage,
      startTour,
      stopTour,
      lanjutkan,
      toggleAutoPlay,
    ]
  );

  return <CopilotContext.Provider value={value}>{children}</CopilotContext.Provider>;
}

export function useCopilot(): CopilotContextValue {
  const ctx = useContext(CopilotContext);
  if (!ctx) throw new Error("useCopilot harus digunakan di dalam CopilotProvider.");
  return ctx;
}
