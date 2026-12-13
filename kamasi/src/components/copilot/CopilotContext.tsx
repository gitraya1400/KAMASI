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
import type { CopilotTourStep, SandboxState } from "@/lib/copilot/types";

interface CopilotContextValue {
  active: boolean;
  busy: boolean;
  actionBusy: boolean;
  stepIndex: number;
  totalSteps: number;
  currentStep: CopilotTourStep;
  completedStepIds: string[];
  autoPlay: boolean;
  autoCountdownSec: number | null;
  minimized: boolean;
  auditCount: number;
  statusMessage: string | null;
  startTour: (options?: { autoPlay?: boolean }) => Promise<void>;
  stopTour: () => Promise<void>;
  goToStep: (index: number) => Promise<void>;
  nextStep: () => Promise<void>;
  prevStep: () => Promise<void>;
  runCurrentStepAction: () => Promise<void>;
  toggleAutoPlay: () => void;
  setMinimized: (v: boolean) => void;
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
  const [autoCountdownSec, setAutoCountdownSec] = useState<number | null>(null);

  const userRef = useRef(user);
  const pathnameRef = useRef(pathname);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stepTransitionLockRef = useRef(false);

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

  const navigateToStep = useCallback(
    async (index: number) => {
      const clamped = Math.max(0, Math.min(COPILOT_TOUR_STEPS.length - 1, index));
      const step = COPILOT_TOUR_STEPS[clamped];
      if (!step) return;

      stepTransitionLockRef.current = true;
      setBusy(true);
      setStatusMessage(null);
      try {
        // Tutup modal/drawer dari langkah sebelumnya agar layar bersih
        dispatchCopilotUiEvent({ type: "peta:close-drawers" });
        dispatchCopilotUiEvent({ type: "penugasan:close-modals" });

        mutateSandboxState((cur) => ({ ...cur, stepIndex: clamped }));
        await switchDemoAccount(step.demoUserId);

        const targetUrl = step.route;
        const currentFull =
          typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : pathnameRef.current;

        if (currentFull !== targetUrl) {
          router.push(targetUrl);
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
        setBusy(false);
        stepTransitionLockRef.current = false;
      }
    },
    [router, switchDemoAccount]
  );

  const startTour = useCallback(
    async (options?: { autoPlay?: boolean }) => {
      if (busy) return;
      const originPath =
        typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : pathnameRef.current || "/masuk";
      const initial = createEmptySandboxState({
        userId: userRef.current?.id ?? null,
        role: userRef.current?.role ?? null,
        path: originPath,
      });
      initial.autoPlay = Boolean(options?.autoPlay);
      writeSandboxState(initial);
      installSandboxFetch();
      await navigateToStep(0);
    },
    [busy, navigateToStep]
  );

  const stopTour = useCallback(async () => {
    if (autoTimerRef.current) {
      clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    const cur = readSandboxState();
    const origin = cur?.origin ?? { userId: null, role: null, path: "/masuk" };

    setBusy(true);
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
      setBusy(false);
      setStatusMessage(null);
    }
  }, [refreshAuth, router]);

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
    if (!cur || actionBusy || busy) return;
    const step = COPILOT_TOUR_STEPS[cur.stepIndex];
    if (!step) return;

    setActionBusy(true);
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
      setActionBusy(false);
    }
  }, [actionBusy, busy, ensureLaporanSubmitted, ensureMarapiSimulated, ensureTugasCreated, markStepDone]);

  const goToStep = useCallback(
    async (index: number) => {
      if (busy) return;
      await navigateToStep(index);
    },
    [busy, navigateToStep]
  );

  const nextStep = useCallback(async () => {
    const cur = readSandboxState();
    if (!cur || busy) return;
    if (cur.stepIndex < COPILOT_TOUR_STEPS.length - 1) {
      await navigateToStep(cur.stepIndex + 1);
    }
  }, [busy, navigateToStep]);

  const prevStep = useCallback(async () => {
    const cur = readSandboxState();
    if (!cur || busy) return;
    if (cur.stepIndex > 0) {
      await navigateToStep(cur.stepIndex - 1);
    }
  }, [busy, navigateToStep]);

  const toggleAutoPlay = useCallback(() => {
    mutateSandboxState((cur) => ({ ...cur, autoPlay: !cur.autoPlay }));
  }, []);

  const setMinimized = useCallback((v: boolean) => {
    mutateSandboxState((cur) => ({ ...cur, minimized: v }));
  }, []);

  // Mesin Auto-Demo dengan tempo nyaman: 4 detik untuk baca sebelum aksi, 10 detik untuk melihat hasil tiap langkah
  const active = Boolean(state?.active);
  const autoPlay = Boolean(state?.autoPlay);
  const stepIndex = state?.stepIndex ?? 0;
  const completedStepIds = useMemo(() => state?.completedStepIds ?? [], [state?.completedStepIds]);
  const currentStep = COPILOT_TOUR_STEPS[stepIndex] ?? COPILOT_TOUR_STEPS[0];
  const currentStepDone = completedStepIds.includes(currentStep.id);

  useEffect(() => {
    if (autoTimerRef.current) {
      clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    if (!active || !autoPlay || busy || actionBusy || stepTransitionLockRef.current) {
      const clearT = setTimeout(() => setAutoCountdownSec(null), 0);
      return () => clearTimeout(clearT);
    }

    const delayMs = !currentStepDone ? 4000 : stepIndex < COPILOT_TOUR_STEPS.length - 1 ? 10000 : 1800;
    const targetTime = Date.now() + delayMs;
    const initTick = setTimeout(() => setAutoCountdownSec(Math.ceil(delayMs / 1000)), 0);
    const tick = setInterval(() => {
      const rem = Math.max(0, Math.ceil((targetTime - Date.now()) / 1000));
      setAutoCountdownSec(rem);
    }, 500);

    if (!currentStepDone) {
      autoTimerRef.current = setTimeout(() => {
        void runCurrentStepAction();
      }, delayMs);
    } else if (stepIndex < COPILOT_TOUR_STEPS.length - 1) {
      autoTimerRef.current = setTimeout(() => {
        void nextStep();
      }, delayMs);
    } else {
      autoTimerRef.current = setTimeout(() => {
        mutateSandboxState((cur) => ({ ...cur, autoPlay: false }));
      }, delayMs);
    }

    return () => {
      clearTimeout(initTick);
      clearInterval(tick);
      if (autoTimerRef.current) {
        clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
    };
  }, [active, autoPlay, busy, actionBusy, currentStepDone, stepIndex, runCurrentStepAction, nextStep]);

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
      autoCountdownSec,
      minimized: Boolean(state?.minimized),
      auditCount: state?.auditRows.length ?? 0,
      statusMessage,
      startTour,
      stopTour,
      goToStep,
      nextStep,
      prevStep,
      runCurrentStepAction,
      toggleAutoPlay,
      setMinimized,
    }),
    [
      active,
      busy,
      actionBusy,
      stepIndex,
      currentStep,
      completedStepIds,
      autoPlay,
      autoCountdownSec,
      state?.minimized,
      state?.auditRows.length,
      statusMessage,
      startTour,
      stopTour,
      goToStep,
      nextStep,
      prevStep,
      runCurrentStepAction,
      toggleAutoPlay,
      setMinimized,
    ]
  );

  return <CopilotContext.Provider value={value}>{children}</CopilotContext.Provider>;
}

export function useCopilot(): CopilotContextValue {
  const ctx = useContext(CopilotContext);
  if (!ctx) throw new Error("useCopilot harus digunakan di dalam CopilotProvider.");
  return ctx;
}
