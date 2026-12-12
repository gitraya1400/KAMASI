"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Clock, FlaskConical, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { usePipelineStream } from "@/hooks/usePipelineStream";
import WaktuPanel from "@/components/dasbor/WaktuPanel";
import VerifikasiPanel from "@/components/dasbor/VerifikasiPanel";
import BuktiPanel from "@/components/dasbor/BuktiPanel";
import type { DasborPayload } from "@/components/dasbor/types";

export type DasborTab = "waktu" | "verifikasi" | "bukti";
type Tab = DasborTab;

export default function DasborView({ initialTab = "waktu" }: { initialTab?: Tab }) {
  const [data, setData] = useState<DasborPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(initialTab);
  const loadingRef = useRef(false);

  const load = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    try {
      const r = await fetch("/api/dasbor", { cache: "no-store" });
      const j = await r.json();
      if (r.ok) {
        setData(j as DasborPayload);
        setError(null);
      } else setError(j.error || "Gagal memuat.");
    } catch {
      setError("Server tidak dapat dihubungi.");
    } finally {
      loadingRef.current = false;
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

  const selectTab = (t: Tab) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === "waktu") url.searchParams.delete("tab");
    else url.searchParams.set("tab", t);
    window.history.replaceState(null, "", url);
  };

  if (!data) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-[#71717A]">
        {error ? (
          <>
            <AlertTriangle className="h-8 w-8 text-rose-500" />
            <span className="font-semibold">{error}</span>
          </>
        ) : (
          <Loader2 className="h-8 w-8 animate-spin" />
        )}
      </div>
    );
  }

  const pending = data.reports.filter((r) => r[data.lane].status === "belum").length;
  const tabs: Array<{ id: Tab; label: string; icon: typeof Clock; badge?: number }> = [
    { id: "waktu", label: "Waktu tindak lanjut", icon: Clock, badge: data.totals.terlambat || undefined },
    { id: "verifikasi", label: "Verifikasi laporan", icon: ShieldCheck, badge: pending || undefined },
    // Bukti evaluasi (uji mundur, aturan usulan) hanya untuk ESDM
    ...(data.role === "esdm" ? [{ id: "bukti" as const, label: "Bukti", icon: FlaskConical }] : []),
  ];
  const activeTab: Tab = tab === "bukti" && data.role !== "esdm" ? "waktu" : tab;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6">
      <div className="mb-3 flex items-center gap-2">
        <div className="flex rounded-2xl border border-[#E6E4DF] bg-white p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTab(t.id)}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition sm:px-4 ${
                activeTab === t.id ? "bg-[#141417] text-white" : "text-[#52525B] hover:bg-[#FAF9F7]"
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
              {t.badge !== undefined && (
                <span className={`rounded-full px-1.5 text-xs tabular-nums ${activeTab === t.id ? "bg-white/20" : t.id === "waktu" ? "bg-[#FEE2E2] text-[#B91C1C]" : "bg-[#DBEAFE] text-[#1E40AF]"}`}>
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => void load()} className="ml-auto rounded-xl border border-[#E6E4DF] bg-white p-2 text-[#71717A] hover:text-[#141417]" title="Muat ulang">
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {activeTab === "waktu" && <WaktuPanel data={data} />}
      {activeTab === "verifikasi" && <VerifikasiPanel data={data} onChanged={() => void load()} />}
      {activeTab === "bukti" && <BuktiPanel />}
    </div>
  );
}
