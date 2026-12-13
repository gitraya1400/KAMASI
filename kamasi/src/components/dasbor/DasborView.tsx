"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, BarChart3, ClipboardCheck, RefreshCw } from "lucide-react";
import TarsiusLoader from "@/components/ui/TarsiusLoader";
import { usePipelineStream } from "@/hooks/usePipelineStream";
import { subscribeCopilotUiEvent } from "@/lib/copilot/sandboxStore";
import { PolaJaring } from "@/components/ui/PolaJaring";
import { fmtTime } from "@/components/ui/tokens";
import WaktuPanel from "@/components/dasbor/WaktuPanel";
import VerifikasiPanel from "@/components/dasbor/VerifikasiPanel";
import type { DasborPayload } from "@/components/dasbor/types";

export type DasborTab = "waktu" | "verifikasi";
type Tab = DasborTab;

export default function DasborView({ initialTab = "waktu" }: { initialTab?: Tab }) {
  const [data, setData] = useState<DasborPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>(initialTab);
  const loadingRef = useRef(false);

  const load = useCallback(async (manual = false) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    if (manual) setRefreshing(true);
    try {
      const r = await fetch("/api/dasbor", { cache: "no-store" });
      const j = await r.json();
      if (r.ok) {
        setData(j as DasborPayload);
        setError(null);
      } else setError(j.error || "Gagal memuat data dasbor.");
    } catch {
      setError("Server tidak dapat dihubungi.");
    } finally {
      loadingRef.current = false;
      if (manual) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => void load(), 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  usePipelineStream({
    onEvent: (evt) => {
      if (["konfirmasi_updated", "lembar_created", "laporan_updated", "new_alert"].includes(evt.type)) void load();
    },
  });

  useEffect(() => {
    return subscribeCopilotUiEvent((evt) => {
      if (evt.type === "dasbor:refresh") {
        void load();
      } else if (evt.type === "dasbor:set-tab") {
        setTab(evt.tab);
      }
    });
  }, [load]);

  const selectTab = (t: Tab) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === "waktu") url.searchParams.delete("tab");
    else url.searchParams.set("tab", t);
    window.history.replaceState(null, "", url);
  };

  if (!data) {
    return (
      <div className="flex min-h-[calc(100vh-58px)] flex-col items-center justify-center gap-3 bg-[#F7F9FC] text-[#64748B]">
        {error ? (
          <>
            <AlertCircle className="h-7 w-7 text-[#DC3F3F]" />
            <span className="text-sm font-medium text-[#334155]">{error}</span>
          </>
        ) : (
          <TarsiusLoader
            stages={[
              "Menyiapkan dasbor pemantauan wilayah...",
              "Menghitung progres waktu respons daerah...",
              "Memuat antrean verifikasi laporan lapangan...",
            ]}
          />
        )}
      </div>
    );
  }

  const pending = data.reports.filter((r) => r[data.lane].status === "belum").length;
  const tabs: Array<{ id: Tab; label: string; icon: typeof BarChart3; count?: number; urgent?: boolean }> = [
    { id: "waktu", label: "Progres Wilayah", icon: BarChart3, count: data.totals.terlambat || undefined, urgent: true },
    { id: "verifikasi", label: "Verifikasi Laporan", icon: ClipboardCheck, count: pending || undefined },
  ];
  const activeTab: Tab = tab;

  const scopeMeta =
    data.scopeLevel === "nasional" || data.role === "esdm"
      ? { level: "Pemantauan Nasional", org: "ESDM" }
      : data.scopeLevel === "provinsi"
        ? { level: "Pemantauan Provinsi", org: data.userName || "BPBD Provinsi" }
        : { level: "Pemantauan Kab/Kota", org: data.userName || "Pemerintah Daerah" };

  const subtitle =
    data.scopeLevel === "provinsi"
      ? "Pantau progres tindak lanjut seluruh kabupaten/kota di provinsi Anda, perhatikan wilayah yang dieskalasi, dan bantu verifikasi kebutuhan lapangan."
      : "Pantau status tindak lanjut rekomendasi bencana di tiap daerah dan periksa laporan kondisi lapangan dari relawan.";

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6">
      {/* Header Institusional Tenang dengan PolaJaring Halus */}
      <header className="relative overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] px-6 pt-6">
        <PolaJaring warna="#2563A6" skala={0.9} className="opacity-[0.08]" />
        <div className="relative z-10">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-[#17365D] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  {scopeMeta.level}
                </span>
                <span className="rounded-md bg-[#EAF3FA] px-2.5 py-0.5 text-[11px] font-semibold text-[#17365D]">
                  {scopeMeta.org}
                </span>
                <span className="rounded-md bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]" title="Data contoh untuk demonstrasi">
                  Data Simulasi
                </span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[#17365D] sm:text-[28px]">
                Dashboard Pemantauan &amp; Verifikasi
              </h1>
              <p className="max-w-2xl text-sm font-normal leading-relaxed text-[#64748B]">
                {subtitle}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <span className="text-xs font-normal tabular-nums text-[#64748B]">
                Diperbarui {fmtTime(data.generatedAt)} WIB
              </span>
              <button
                type="button"
                onClick={() => void load(true)}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#17365D] transition hover:border-[#17365D] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                Muat ulang
              </button>
            </div>
          </div>

          {/* Navigasi Tab Garis Bawah */}
          <nav className="-mx-6 flex items-center gap-1 overflow-x-auto border-t border-[#E2E8F0] bg-white px-6" aria-label="Menu dasbor">
            {tabs.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-tour={`dasbor-tab-${t.id}`}
                  onClick={() => selectTab(t.id)}
                  className={`relative flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm transition ${
                    active
                      ? "border-[#17365D] font-semibold text-[#17365D]"
                      : "border-transparent font-medium text-[#64748B] hover:text-[#17365D]"
                  }`}
                >
                  <t.icon className="h-4 w-4 shrink-0" />
                  <span>{t.label}</span>
                  {t.count !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${
                        t.urgent ? "bg-[#FEE2E2] text-[#DC3F3F]" : "bg-[#EAF3FA] text-[#17365D]"
                      }`}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-[#DC3F3F]/30 bg-[#FEF2F2] px-4 py-3 text-sm font-normal text-[#DC3F3F]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {activeTab === "waktu" && <WaktuPanel data={data} />}
      {activeTab === "verifikasi" && <VerifikasiPanel data={data} onChanged={() => void load()} />}
    </div>
  );
}
