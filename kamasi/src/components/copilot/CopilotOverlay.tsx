"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  DatabaseZap,
  ListChecks,
  Loader2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { Maskot } from "@/components/ui/Maskot";
import { ROLE_VISUAL } from "@/components/ui/roles";
import { useCopilot } from "@/components/copilot/CopilotContext";
import { COPILOT_TOUR_STEPS } from "@/lib/copilot/tourSteps";

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** Sorotan non-blocking di atas elemen target data-tour agar pengguna tetap bisa mengklik elemen asli. */
function SpotlightRing({ selector, preferActiveDrawer }: { selector?: string; preferActiveDrawer?: boolean }) {
  const [rect, setRect] = useState<RectBox | null>(null);

  useEffect(() => {
    if (!selector && !preferActiveDrawer) {
      const clearT = setTimeout(() => setRect(null), 0);
      return () => clearTimeout(clearT);
    }

    let scrolledOnce = false;
    const measure = () => {
      const drawerEl = preferActiveDrawer ? document.querySelector<HTMLElement>('[data-tour="active-drawer"]') : null;
      const el = drawerEl ?? (selector ? document.querySelector<HTMLElement>(selector) : null);
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        setRect(null);
        return;
      }
      if (!scrolledOnce && !drawerEl) {
        scrolledOnce = true;
        if (r.top < 72 || r.bottom > window.innerHeight - 160) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
      setRect({
        top: Math.max(4, r.top - (drawerEl ? 0 : 5)),
        left: Math.max(4, r.left - (drawerEl ? 0 : 5)),
        width: Math.min(window.innerWidth - 8, r.width + (drawerEl ? 0 : 10)),
        height: Math.min(window.innerHeight - 8, r.height + (drawerEl ? 0 : 10)),
      });
    };

    const t1 = setTimeout(measure, 180);
    const t2 = setTimeout(measure, 650);
    const interval = setInterval(measure, 800);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearInterval(interval);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [selector, preferActiveDrawer]);

  if (!rect) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed z-[92] rounded-xl border-2 border-[#D45D18] ring-4 ring-[#D45D18]/20 transition-all duration-300 no-print"
      style={{
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      }}
    >
      <span className="absolute -top-6 left-2 inline-flex items-center gap-1 rounded-md bg-[#D45D18] px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
        <Sparkles className="h-3 w-3" />
        Fokus Co-Pilot
      </span>
    </div>
  );
}

export default function CopilotOverlay() {
  const {
    active,
    busy,
    actionBusy,
    stepIndex,
    totalSteps,
    currentStep,
    completedStepIds,
    autoPlay,
    autoCountdownSec,
    minimized,
    auditCount,
    statusMessage,
    stopTour,
    goToStep,
    nextStep,
    prevStep,
    runCurrentStepAction,
    toggleAutoPlay,
    setMinimized,
  } = useCopilot();

  const [dockSide, setDockSide] = useState<"left" | "right">("left");
  const [showRoadmap, setShowRoadmap] = useState(false);

  if (!active) return null;

  const rv = ROLE_VISUAL[currentStep.role];
  const isDone = completedStepIds.includes(currentStep.id);
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;

  return (
    <>
      {/* Spacer 34px agar banner sandbox di atas tidak menutupi Navbar atau konten */}
      <div className="h-[34px] shrink-0 no-print" aria-hidden="true" />

      {/* 1. Banner Indikator Permanen Mode Sandbox (0 Perubahan DB) */}
      <div className="fixed inset-x-0 top-0 z-[100] border-b border-[#0E2440] bg-[#17365D] text-white shadow-sm no-print">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11.5px] sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#F59E0B]" aria-hidden="true" />
            <DatabaseZap className="h-3.5 w-3.5 shrink-0 text-[#93C5FD]" />
            <span className="truncate font-semibold">
              Mode Simulasi Co-Pilot
              <span className="hidden font-normal text-white/80 sm:inline">
                {" "}
                — Semua aksi hanya di cache browser (0 perubahan database asli)
              </span>
            </span>
            {auditCount > 0 && (
              <span className="hidden rounded-full bg-white/15 px-2 py-0.5 text-[10.5px] font-semibold tabular-nums md:inline-block">
                {auditCount} aksi virtual
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={toggleAutoPlay}
              disabled={busy}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                autoPlay
                  ? "bg-[#F59E0B] text-[#17365D] hover:bg-[#FBBF24]"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              {autoPlay ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              <span>
                {autoPlay
                  ? autoCountdownSec && autoCountdownSec > 0
                    ? `Jeda Auto (${autoCountdownSec} dtk)`
                    : "Jeda Auto"
                  : "Auto-Demo"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void stopTour()}
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-md border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#DC3F3F] hover:border-[#DC3F3F]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Keluar &amp; Reset Cache</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Sorotan Spotlight pada Elemen Target */}
      {!minimized && <SpotlightRing selector={currentStep.targetSelector} preferActiveDrawer={isDone} />}

      {/* 3. Widget Co-Pilot Maskot Tarsius Mengambang */}
      {minimized ? (
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className={`fixed bottom-14 z-[95] flex items-center gap-2.5 rounded-2xl border-2 border-[#17365D] bg-white px-3.5 py-2 shadow-xl transition hover:bg-[#EAF3FA] sm:bottom-5 no-print ${
            dockSide === "left" ? "left-3 sm:left-14" : "right-3 sm:right-4"
          }`}
        >
          <Maskot nama={currentStep.role} tinggi={36} />
          <div className="text-left leading-tight">
            <div className="text-[11px] font-bold text-[#17365D]">
              Co-Pilot · Langkah {stepIndex + 1}/{totalSteps}
            </div>
            <div className="max-w-[180px] truncate text-[11px] text-[#64748B]">{currentStep.title}</div>
          </div>
          <span className="rounded-md bg-[#17365D] px-2 py-0.5 text-[10px] font-bold text-white">Buka</span>
        </button>
      ) : (
        <section
          aria-label="Panduan Co-Pilot SIAGA OPS"
          className={`fixed bottom-14 z-[95] flex w-[calc(100vw-24px)] max-w-[430px] flex-col overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl sm:bottom-5 no-print ${
            dockSide === "left" ? "left-3 sm:left-14" : "right-3 sm:right-4"
          }`}
        >
          {/* Header Maskot + Progres Babak */}
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F7F9FC] px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold text-white"
                style={{ backgroundColor: rv.color }}
              >
                {rv.label}
              </span>
              <span className="truncate text-[11px] font-semibold text-[#475569]">
                {currentStep.chapter} · {stepIndex + 1}/{totalSteps}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setShowRoadmap((v) => !v)}
                title="Lihat daftar 10 langkah"
                className={`grid h-7 w-7 place-items-center rounded-lg border text-xs transition ${
                  showRoadmap
                    ? "border-[#17365D] bg-[#17365D] text-white"
                    : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#2563A6] hover:text-[#17365D]"
                }`}
              >
                <ListChecks className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDockSide((s) => (s === "left" ? "right" : "left"))}
                title={dockSide === "left" ? "Pindah ke kanan bawah" : "Pindah ke kiri bawah"}
                className="grid h-7 w-7 place-items-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#2563A6] hover:text-[#17365D]"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setMinimized(true)}
                title="Perkecil panel Co-Pilot"
                className="grid h-7 w-7 place-items-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#2563A6] hover:text-[#17365D]"
              >
                <Minimize2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void stopTour()}
                title="Keluar & bersihkan cache simulasi"
                className="grid h-7 w-7 place-items-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] transition hover:border-[#DC3F3F] hover:bg-rose-50 hover:text-[#DC3F3F]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Bilah Progres 10 Langkah (bisa diklik langsung) */}
          <div className="flex items-center gap-1 bg-white px-3.5 pt-2.5">
            {COPILOT_TOUR_STEPS.map((st, idx) => {
              const activeDot = idx === stepIndex;
              const doneDot = completedStepIds.includes(st.id);
              return (
                <button
                  key={st.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void goToStep(idx)}
                  title={`${idx + 1}. ${st.title} (${st.actorLabel})`}
                  className={`h-1.5 flex-1 rounded-full transition-all ${
                    activeDot
                      ? "bg-[#D45D18]"
                      : doneDot
                        ? "bg-[#0F8A5F]"
                        : "bg-[#E2E8F0] hover:bg-[#94A3B8]"
                  }`}
                />
              );
            })}
          </div>

          {/* Daftar Lompat 10 Langkah (Opsional) */}
          {showRoadmap && (
            <div className="max-h-52 overflow-y-auto border-b border-[#E2E8F0] bg-[#FAFBFD] px-3 py-2">
              <div className="space-y-1">
                {COPILOT_TOUR_STEPS.map((st, idx) => {
                  const stDone = completedStepIds.includes(st.id);
                  const stActive = idx === stepIndex;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setShowRoadmap(false);
                        void goToStep(idx);
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                        stActive
                          ? "bg-[#EAF3FA] font-bold text-[#17365D]"
                          : "text-[#334155] hover:bg-white"
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                          stDone
                            ? "bg-[#0F8A5F] text-white"
                            : stActive
                              ? "bg-[#D45D18] text-white"
                              : "bg-[#E2E8F0] text-[#475569]"
                        }`}
                      >
                        {stDone ? <Check className="h-3 w-3" /> : idx + 1}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{st.title}</span>
                      <span className="shrink-0 text-[10px] font-semibold uppercase text-[#64748B]">{st.role}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Isi Utama: Maskot Tarsius + Dialog */}
          <div className="flex items-start gap-3 px-3.5 py-3">
            <div className="flex shrink-0 flex-col items-center">
              <div
                className="flex h-[94px] w-[78px] items-end justify-center overflow-hidden rounded-xl border p-1"
                style={{ borderColor: rv.color + "35", backgroundColor: rv.soft }}
              >
                <Maskot nama={currentStep.role} tinggi={84} />
              </div>
              <span className="mt-1 max-w-[80px] truncate text-[10px] font-bold text-[#475569]">{rv.label}</span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-[#64748B]">{currentStep.actorLabel}</div>
              <h3 className="mt-0.5 text-sm font-bold leading-snug text-[#17365D]">{currentStep.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#334155]">{currentStep.narration}</p>

              <div className="mt-2 rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-2.5 py-1.5 text-[11px] leading-snug text-[#475569]">
                <span className="font-bold text-[#17365D]">Nilai utama: </span>
                {currentStep.highlight}
              </div>

              {(statusMessage || isDone) && (
                <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-1.5 text-[11px] font-medium text-[#15803D]">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{statusMessage || currentStep.actionDoneLabel}</span>
                </div>
              )}
            </div>
          </div>

          {/* Footer Aksi & Navigasi */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#FAFBFD] px-3.5 py-2.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={busy || isFirst}
                onClick={() => void prevStep()}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#334155] transition hover:border-[#17365D] hover:text-[#17365D] disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Kembali</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {!isDone ? (
                <button
                  type="button"
                  disabled={busy || actionBusy}
                  onClick={() => void runCurrentStepAction()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#D45D18] px-3 text-xs font-bold text-white transition hover:bg-[#B84E12] disabled:opacity-60"
                >
                  {actionBusy || busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>{currentStep.actionLabel}</span>
                </button>
              ) : isLast ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void stopTour()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0F8A5F] px-3 text-xs font-bold text-white transition hover:bg-[#0B6E4B] disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Selesai &amp; Reset Cache</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void nextStep()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#17365D] px-3 text-xs font-bold text-white transition hover:bg-[#1E4575] disabled:opacity-60"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Langkah Berikutnya</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}

              {!isDone && !isLast && (
                <button
                  type="button"
                  disabled={busy || actionBusy}
                  onClick={() => void nextStep()}
                  title="Lewati ke langkah berikutnya"
                  className="inline-flex h-8 items-center rounded-lg border border-[#E2E8F0] bg-white px-2 text-xs font-semibold text-[#64748B] transition hover:border-[#17365D] hover:text-[#17365D] disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
