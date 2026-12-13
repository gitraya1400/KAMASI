"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  CheckCheck,
  Clock,
  Eye,
  FlaskConical,
  Layers,
  Loader2,
  MapPin,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { usePipelineStream } from "@/hooks/usePipelineStream";
import type { Tier } from "@/lib/siagaops/score";
import { STATUS_COLOR, statusTextFromLevel } from "@/lib/siagaops/status";
import { SimChip } from "@/components/ui/bits";
import { HAZARD_VISUAL, TIER_VISUAL, fmtDur, fmtTime } from "@/components/ui/tokens";
import { ROLE_VISUAL, shortKabName } from "@/components/ui/roles";
import QueueList from "@/components/peta/QueueList";
import LembarDrawer from "@/components/peta/LembarDrawer";
import RingkasanModal from "@/components/peta/RingkasanModal";
import type { LembarDetail, PetaData } from "@/components/peta/types";

const OpsMap = dynamic(() => import("@/components/peta/OpsMapMapbox"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[420px] items-center justify-center bg-[#EAF1F7] text-[#64748B]">
      <Loader2 className="h-6 w-6 animate-spin" />
    </div>
  ),
});

type Filter = Tier | "terlambat" | "selesai" | "v" | null;

const FILTER_LABELS: Record<Exclude<Filter, null>, string> = {
  tinggi: "Prioritas Tinggi",
  sedang: "Prioritas Sedang",
  rendah: "Prioritas Rendah",
  terlambat: "Lewat batas waktu",
  selesai: "Selesai (T3)",
  v: "Laporan terverifikasi (V)",
};

async function fetchBoard(): Promise<PetaData | { error: string }> {
  try {
    const r = await fetch("/api/peta", { cache: "no-store" });
    const j = await r.json();
    return r.ok ? (j as PetaData) : { error: j.error || "Gagal memuat." };
  } catch {
    return { error: "Server tidak dapat dihubungi." };
  }
}

async function fetchDetail(lembarId: string): Promise<LembarDetail | null> {
  try {
    const r = await fetch(`/api/lembar/${lembarId}`, { cache: "no-store" });
    return r.ok ? ((await r.json()) as LembarDetail) : null;
  } catch {
    return null;
  }
}

export default function PetaView({
  role,
  scopeNames = [],
}: {
  role: "esdm" | "pemda";
  scopeNames?: string[];
}) {
  const [data, setData] = useState<PetaData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>(null);
  const [search, setSearch] = useState("");
  const [lembarFilter, setLembarFilter] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, LembarDetail>>({});
  const [ringkasanId, setRingkasanId] = useState<string | null>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [mapFullscreen, setMapFullscreen] = useState(false);
  const loadingRef = useRef(false);
  const demoMenuRef = useRef<HTMLDivElement | null>(null);

  const toggleMapFullscreen = useCallback(async () => {
    if (!mapFullscreen) {
      setMapFullscreen(true);
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        /* Tetap pakai layar penuh viewport bila browser membatasi Fullscreen API */
      }
    } else {
      setMapFullscreen(false);
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {
        /* abaikan */
      }
    }
  }, [mapFullscreen]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setMapFullscreen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (demoOpen) setDemoOpen(false);
        else if (mapFullscreen && !selectedKey && !ringkasanId) setMapFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mapFullscreen, selectedKey, ringkasanId, demoOpen]);

  useEffect(() => {
    if (!demoOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (demoMenuRef.current && !demoMenuRef.current.contains(e.target as Node)) {
        setDemoOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [demoOpen]);

  const load = useCallback((showSpinner = false) => {
    if (loadingRef.current) return Promise.resolve();
    loadingRef.current = true;
    if (showSpinner) setRefreshing(true);
    return fetchBoard()
      .then((res) => {
        if ("error" in res) setError(res.error);
        else {
          setData(res);
          setError(null);
        }
      })
      .finally(() => {
        loadingRef.current = false;
        setRefreshing(false);
      });
  }, []);

  const loadDetail = useCallback((lembarId: string) => {
    return fetchDetail(lembarId).then((d) => {
      if (d) setDetails((prev) => ({ ...prev, [lembarId]: d }));
      return d;
    });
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
      if (["konfirmasi_updated", "lembar_created", "laporan_updated", "new_alert"].includes(evt.type)) {
        void load();
        if (evt.type === "lembar_created") setDetails({});
      }
    },
  });

  // Pastikan lembarFilter masih valid bila daftar lembar berubah (mis. setelah reset simulasi)
  const effectiveLembarFilter = useMemo(() => {
    if (!lembarFilter || !data) return null;
    return data.lembar.some((l) => l.id === lembarFilter) ? lembarFilter : null;
  }, [data, lembarFilter]);

  const selected = useMemo(() => data?.items.find((i) => i.key === selectedKey) ?? null, [data, selectedKey]);

  const selectedLembarId = selected?.lembarId ?? null;
  const hasSelectedDetail = selectedLembarId ? Boolean(details[selectedLembarId]) : true;
  useEffect(() => {
    if (!selectedLembarId || hasSelectedDetail) return;
    let active = true;
    fetchDetail(selectedLembarId).then((d) => {
      if (active && d) setDetails((prev) => ({ ...prev, [selectedLembarId]: d }));
    });
    return () => {
      active = false;
    };
  }, [selectedLembarId, hasSelectedDetail]);

  // Item dalam kejadian aktif yang sedang dipilih
  const eventItems = useMemo(() => {
    if (!data) return [];
    if (!effectiveLembarFilter) return data.items;
    return data.items.filter((i) => i.lembarId === effectiveLembarFilter);
  }, [data, effectiveLembarFilter]);

  // Ringkasan angka selalu sinkron dengan kejadian yang sedang dipilih
  const summary = useMemo(() => {
    let tinggi = 0;
    let sedang = 0;
    let rendah = 0;
    let terlambat = 0;
    let selesai = 0;
    let v = 0;
    for (const i of eventItems) {
      if (i.tier === "tinggi") tinggi += 1;
      else if (i.tier === "sedang") sedang += 1;
      else rendah += 1;
      if (i.overdue) terlambat += 1;
      if (i.stage === "T3") selesai += 1;
      if (i.v) v += 1;
    }
    return { total: eventItems.length, tinggi, sedang, rendah, terlambat, selesai, v };
  }, [eventItems]);

  const trimmedSearch = search.trim().toLowerCase();

  const visibleItems = useMemo(() => {
    return eventItems.filter((i) => {
      if (filter === "terlambat" && !i.overdue) return false;
      if (filter === "selesai" && i.stage !== "T3") return false;
      if (filter === "v" && !i.v) return false;
      if ((filter === "tinggi" || filter === "sedang" || filter === "rendah") && i.tier !== filter) return false;
      if (trimmedSearch) {
        const hay = `${i.kecName} ${i.kabName} ${i.lembarTitle}`.toLowerCase();
        if (!hay.includes(trimmedSearch)) return false;
      }
      return true;
    });
  }, [eventItems, filter, trimmedSearch]);

  const hasItemFilter = Boolean(filter || trimmedSearch);

  // Sinkronkan titik peta dengan kejadian aktif + filter/pencarian
  const visiblePoints = useMemo(() => {
    if (!data) return [];
    if (!effectiveLembarFilter) return data.points;
    const keys = new Set(eventItems.map((i) => i.kecCode));
    return data.points.map((p) =>
      keys.has(p.kecCode) ? p : { ...p, tier: null, stage: null, overdue: false, v: false, itemKey: null }
    );
  }, [data, effectiveLembarFilter, eventItems]);

  const matchedKeys = useMemo(() => {
    if (!hasItemFilter) return null;
    return new Set(visibleItems.map((i) => i.key));
  }, [hasItemFilter, visibleItems]);

  const openRingkasan = async (lembarId: string) => {
    const d = await loadDetail(lembarId);
    if (d) setRingkasanId(lembarId);
  };

  const simulate = async (volcanoCode: string, statusLevel: number) => {
    setDemoBusy(true);
    try {
      await fetch("/api/pipeline/simulate-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ volcanoCode, statusLevel }),
      });
      setDetails({});
      setLembarFilter(null);
      setFilter(null);
      await load();
    } finally {
      setDemoBusy(false);
      setDemoOpen(false);
    }
  };

  const resetDemo = async () => {
    setDemoBusy(true);
    try {
      await fetch("/api/admin/demo-reset", { method: "POST" });
      setDetails({});
      setSelectedKey(null);
      setLembarFilter(null);
      setFilter(null);
      setSearch("");
      await load();
    } finally {
      setDemoBusy(false);
      setDemoOpen(false);
    }
  };

  if (!data) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-[#64748B]">
        {error ? (
          <>
            <AlertTriangle className="h-8 w-8 text-rose-500" />
            <span className="font-semibold text-[#334155]">{error}</span>
          </>
        ) : (
          <>
            <Loader2 className="h-7 w-7 animate-spin text-[#2563A6]" />
            <span className="text-sm font-medium">Memuat peta operasional...</span>
          </>
        )}
      </div>
    );
  }

  const rv = ROLE_VISUAL[role];
  const scopeText =
    role === "esdm"
      ? "Seluruh Indonesia"
      : scopeNames.length > 0
        ? scopeNames.map(shortKabName).join(" · ")
        : "Wilayah kerja Anda";

  const activeLembar =
    effectiveLembarFilter
      ? data.lembar.find((l) => l.id === effectiveLembarFilter) ?? null
      : data.lembar.length === 1
        ? data.lembar[0]
        : null;

  const toggleFilter = (f: Filter) => setFilter((cur) => (cur === f ? null : f));
  const resetFilters = () => {
    setFilter(null);
    setSearch("");
  };

  const quickChips: Array<{ id: Filter; label: string; count: number; dot?: string }> = [
    { id: null, label: "Semua", count: summary.total },
    { id: "tinggi", label: "Tinggi", count: summary.tinggi, dot: TIER_VISUAL.tinggi.color },
    { id: "sedang", label: "Sedang", count: summary.sedang, dot: TIER_VISUAL.sedang.color },
    { id: "rendah", label: "Rendah", count: summary.rendah, dot: TIER_VISUAL.rendah.color },
    { id: "terlambat", label: "Terlambat", count: summary.terlambat, dot: "#DC2626" },
    { id: "selesai", label: "Selesai", count: summary.selesai, dot: "#0F8A5F" },
    { id: "v", label: "Laporan (V)", count: summary.v, dot: "#2563EB" },
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-3.5 px-4 py-4 sm:px-6">
      {/* 1. Header halaman: jelas peran, cakupan, dan fungsi halaman */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-[#17365D] sm:text-2xl">
              Peta Operasional
            </h1>
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold"
              style={{ borderColor: rv.color + "40", backgroundColor: rv.soft, color: rv.ink }}
            >
              <rv.icon className="h-3.5 w-3.5" style={{ color: rv.color }} />
              {rv.label} · {scopeText}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#64748B] sm:text-sm">
            {role === "esdm"
              ? "Pantau sebaran rekomendasi aktif dan kecepatan konfirmasi Pemda di seluruh wilayah."
              : "Klik kecamatan terdampak di peta atau antrean kanan untuk mencatat konfirmasi tindak lanjut (T1–T3)."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 text-xs text-[#64748B] md:inline-flex">
            <Clock className="h-3.5 w-3.5" />
            Diperbarui {fmtTime(data.generatedAt)} WIB
          </span>
          <button
            type="button"
            onClick={() => void load(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#334155] transition hover:border-[#2563A6] hover:bg-[#EAF3FA] hover:text-[#17365D]"
            title="Muat ulang data terbaru"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Muat ulang</span>
          </button>

          {role === "esdm" && (
            <div ref={demoMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setDemoOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-100"
              >
                {demoBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FlaskConical className="h-3.5 w-3.5" />}
                <span>Simulasi</span>
              </button>
              {demoOpen && (
                <div className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-xl">
                  <div className="px-2.5 pb-1.5 pt-1 text-[11px] font-bold uppercase tracking-wider text-amber-700">
                    Simulasi kejadian nasional
                  </div>
                  {[
                    { code: "MER", name: "G. Merapi", region: "DIY / Jateng", level: 4 },
                    { code: "SMR", name: "G. Semeru", region: "Jawa Timur", level: 4 },
                    { code: "MAR", name: "G. Marapi", region: "Sumatera Barat", level: 3 },
                    { code: "LEW", name: "G. Ili Lewotolok", region: "NTT", level: 3 },
                    { code: "AWU", name: "G. Awu", region: "Sulawesi Utara", level: 4 },
                    { code: "GML", name: "G. Gamalama", region: "Maluku Utara", level: 3 },
                  ].map((v) => (
                    <button
                      key={v.code}
                      type="button"
                      disabled={demoBusy}
                      onClick={() => void simulate(v.code, v.level)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-[#0F172A] transition hover:bg-[#F7F9FC]"
                    >
                      <span className="min-w-0">
                        <span className="block truncate">{v.name}</span>
                        <span className="block text-[11px] font-normal text-[#64748B]">{v.region}</span>
                      </span>
                      <span
                        className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold text-white"
                        style={{ backgroundColor: STATUS_COLOR[statusTextFromLevel(v.level)] }}
                      >
                        {statusTextFromLevel(v.level)}
                      </span>
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={demoBusy}
                    onClick={() => void resetDemo()}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-[#F1F5F9] px-2.5 py-2 text-xs font-semibold text-[#475569] transition hover:bg-[#F7F9FC]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Ulang ke skenario awal
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* 2. Panel Ringkasan & Pilih Kejadian Aktif (1 kartu terstruktur, tidak tercecer) */}
      <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
        {/* Baris A: Pemilih Kejadian Aktif */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] bg-[#FAFBFD] px-4 py-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#64748B]">
            <Layers className="h-3.5 w-3.5 text-[#2563A6]" />
            Kejadian aktif
          </span>

          {data.lembar.length === 0 ? (
            <span className="text-xs font-medium text-[#64748B]">Belum ada rekomendasi aktif di cakupan ini</span>
          ) : (
            <div className="flex flex-1 flex-wrap items-center gap-1.5">
              {data.lembar.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setLembarFilter(null);
                    setSelectedKey(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                    effectiveLembarFilter === null
                      ? "border-[#17365D] bg-[#17365D] text-white"
                      : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#94A3B8]"
                  }`}
                >
                  <span>Semua kejadian</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      effectiveLembarFilter === null ? "bg-white/20 text-white" : "bg-[#F1F5F9] text-[#475569]"
                    }`}
                  >
                    {data.lembar.length}
                  </span>
                </button>
              )}

              {data.lembar.map((l) => {
                const hz = HAZARD_VISUAL[l.hazardType] ?? HAZARD_VISUAL.VOLCANO;
                const status = l.hazardType === "VOLCANO" ? statusTextFromLevel(l.statusLevel) : null;
                const color = status ? STATUS_COLOR[status] : hz.color;
                const active = effectiveLembarFilter === l.id || (data.lembar.length === 1 && effectiveLembarFilter === null);
                const mins = (new Date(data.generatedAt).getTime() - new Date(l.t0).getTime()) / 60_000;
                const cleanTitle = l.title.replace(/^\[SIMULASI\]\s*/, "");

                return (
                  <div
                    key={l.id}
                    className={`inline-flex items-center overflow-hidden rounded-lg border bg-white transition ${
                      active ? "ring-2 ring-offset-0" : "border-[#E2E8F0] hover:border-[#94A3B8]"
                    }`}
                    style={
                      active
                        ? { borderColor: color, boxShadow: `0 0 0 2px ${color}24` }
                        : undefined
                    }
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (data.lembar.length > 1) {
                          setLembarFilter(effectiveLembarFilter === l.id ? null : l.id);
                          setSelectedKey(null);
                        }
                      }}
                      className="flex items-center gap-2 px-2.5 py-1.5 text-left"
                    >
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-white"
                        style={{ backgroundColor: color }}
                      >
                        <hz.icon className="h-3 w-3" />
                      </span>
                      <span className="max-w-[180px] truncate text-xs font-bold text-[#0F172A]">{cleanTitle}</span>
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: color }}
                      >
                        {status ?? l.statusLabel}
                      </span>
                      <span className="hidden text-[11px] font-medium tabular-nums text-[#64748B] sm:inline">
                        {fmtDur(mins)}
                      </span>
                      {l.isSimulation && <SimChip />}
                    </button>
                    {data.lembar.length > 1 && effectiveLembarFilter === null && (
                      <button
                        type="button"
                        onClick={() => void openRingkasan(l.id)}
                        title={`Cetak ringkasan 1 halaman: ${cleanTitle}`}
                        className="self-stretch border-l border-[#F1F5F9] px-2 text-[#64748B] transition hover:bg-[#F7F9FC] hover:text-[#17365D]"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeLembar && (
            <button
              type="button"
              onClick={() => void openRingkasan(activeLembar.id)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#17365D] transition hover:border-[#2563A6] hover:bg-[#EAF3FA]"
            >
              <Printer className="h-3.5 w-3.5 text-[#2563A6]" />
              <span>Ringkasan 1 halaman</span>
            </button>
          )}
        </div>

        {/* Baris B: 4 Ringkasan Cepat (klik untuk filter antrean & peta sekaligus) */}
        <div className="grid grid-cols-2 divide-x divide-y divide-[#F1F5F9] lg:grid-cols-4 lg:divide-y-0">
          <button
            type="button"
            onClick={() => setFilter(null)}
            className={`flex items-center gap-3 px-4 py-3 text-left transition hover:bg-[#F7F9FC] ${
              filter === null ? "bg-[#F8FBFF]" : "bg-white"
            }`}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF3FA] text-[#17365D]">
              <MapPin className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl font-bold tabular-nums text-[#17365D]">{summary.total}</span>
                <span className="truncate text-xs font-semibold text-[#334155]">Wilayah terdampak</span>
              </div>
              <div className="mt-0.5 truncate text-[11px] text-[#64748B]">
                {summary.tinggi} Tinggi · {summary.sedang} Sedang · {summary.rendah} Rendah
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => toggleFilter("terlambat")}
            className={`flex items-center gap-3 px-4 py-3 text-left transition hover:bg-[#FEF2F2]/60 ${
              filter === "terlambat" ? "bg-[#FEF2F2] ring-2 ring-inset ring-[#DC2626]/30" : "bg-white"
            }`}
          >
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: summary.terlambat > 0 ? "#FEE2E2" : "#F1F5F9",
                color: summary.terlambat > 0 ? "#DC2626" : "#64748B",
              }}
            >
              <AlertTriangle className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span
                  className="text-xl font-bold tabular-nums"
                  style={{ color: summary.terlambat > 0 ? "#DC2626" : "#334155" }}
                >
                  {summary.terlambat}
                </span>
                <span className="truncate text-xs font-semibold text-[#334155]">Lewat batas waktu</span>
              </div>
              <div className="mt-0.5 truncate text-[11px] text-[#64748B]">
                {summary.terlambat > 0 ? "Klik untuk fokus wilayah terlambat" : "Tidak ada yang terlambat"}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => toggleFilter("selesai")}
            className={`flex items-center gap-3 px-4 py-3 text-left transition hover:bg-[#E8F6EF]/50 ${
              filter === "selesai" ? "bg-[#E8F6EF]/70 ring-2 ring-inset ring-[#0F8A5F]/30" : "bg-white"
            }`}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F6EF] text-[#0F8A5F]">
              <CheckCheck className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl font-bold tabular-nums text-[#0F8A5F]">{summary.selesai}</span>
                <span className="truncate text-xs font-semibold text-[#334155]">Selesai (T3)</span>
              </div>
              <div className="mt-0.5 truncate text-[11px] text-[#64748B]">
                dari {summary.total} wilayah aktif
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => toggleFilter("v")}
            className={`flex items-center gap-3 px-4 py-3 text-left transition hover:bg-[#EFF6FF] ${
              filter === "v" ? "bg-[#EFF6FF] ring-2 ring-inset ring-[#2563EB]/30" : "bg-white"
            }`}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#2563EB]">
              <Eye className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl font-bold tabular-nums text-[#2563EB]">{summary.v}</span>
                <span className="truncate text-xs font-semibold text-[#334155]">Laporan terverifikasi</span>
              </div>
              <div className="mt-0.5 truncate text-[11px] text-[#64748B]">
                Wilayah berpenanda lapangan (V)
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* 3. Area Kerja Utama: Peta (kiri) + Panel Antrean Terstruktur (kanan) */}
      <div className="grid gap-4 lg:grid-cols-[1fr_410px]">
        {/* Kartu Peta */}
        <div
          className={
            mapFullscreen
              ? "fixed inset-0 z-[50] bg-[#EAF1F7]"
              : "relative isolate overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white"
          }
        >
          <OpsMap
            points={visiblePoints}
            volcanoes={data.volcanoes}
            selectedKey={selectedKey}
            onSelect={setSelectedKey}
            matchedKeys={matchedKeys}
            focusKey={effectiveLembarFilter}
            showNationalReset={role === "esdm"}
            isFullscreen={mapFullscreen}
            onToggleFullscreen={() => void toggleMapFullscreen()}
            heightClassName={
              mapFullscreen
                ? "h-screen w-screen rounded-none"
                : "h-[420px] rounded-2xl lg:h-[calc(100vh-300px)] lg:min-h-[540px]"
            }
          />

          {/* Indikator filter aktif di peta agar user paham kenapa titik lain diredupkan */}
          {hasItemFilter && (
            <div className="absolute top-14 right-3 z-20 hidden items-center gap-2 rounded-xl border border-[#CBE0F5] bg-white/95 px-3 py-1.5 text-xs shadow-sm backdrop-blur-xs sm:flex">
              <span className="font-semibold text-[#17365D]">
                {filter ? FILTER_LABELS[filter] : "Pencarian"}: {visibleItems.length} wilayah disorot
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-0.5 rounded-md bg-[#EAF3FA] px-1.5 py-0.5 text-[11px] font-bold text-[#2563A6] hover:bg-[#DBEAFE]"
              >
                <X className="h-3 w-3" />
                Reset
              </button>
            </div>
          )}
        </div>

        {/* Panel Antrean Prioritas (kanan) */}
        <aside className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white lg:h-[calc(100vh-300px)] lg:min-h-[540px]">
          <div className="space-y-2.5 border-b border-[#E2E8F0] bg-white p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-[#17365D]">Antrean Prioritas</h2>
                  <span className="rounded-full bg-[#EAF3FA] px-2 py-0.5 text-xs font-bold tabular-nums text-[#17365D]">
                    {hasItemFilter ? `${visibleItems.length}/${summary.total}` : summary.total}
                  </span>
                </div>
                <p className="text-[11px] text-[#64748B]">
                  Urutan prioritas tertinggi & paling lama menunggu
                </p>
              </div>
              {hasItemFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2 py-1 text-[11px] font-semibold text-[#2563A6] transition hover:bg-[#EAF3FA]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              )}
            </div>

            {/* Pencarian cepat kecamatan / kabupaten */}
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kecamatan atau kabupaten..."
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] py-2 pr-8 pl-8.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] outline-none transition focus:border-[#2563A6] focus:bg-white"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Hapus pencarian"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-[#94A3B8] hover:text-[#334155]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Filter ringkas 1 grup (sinkron dengan ringkasan atas & peta) */}
            <div className="flex flex-wrap gap-1.5">
              {quickChips.map((c) => {
                const active = filter === c.id;
                return (
                  <button
                    key={c.id ?? "all"}
                    type="button"
                    onClick={() => setFilter(c.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                      active
                        ? "border-[#17365D] bg-[#17365D] text-white"
                        : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#94A3B8] hover:text-[#17365D]"
                    }`}
                  >
                    {c.dot && (
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: active ? "#FFFFFF" : c.dot }}
                      />
                    )}
                    <span>{c.label}</span>
                    <span
                      className={`tabular-nums ${
                        active ? "text-white/80" : "text-[#94A3B8]"
                      }`}
                    >
                      {c.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto bg-[#F7F9FC]">
            <QueueList
              items={visibleItems}
              selectedKey={selectedKey}
              onSelect={setSelectedKey}
              showEventLabel={!effectiveLembarFilter && data.lembar.length > 1}
              hasActiveFilter={hasItemFilter}
              onResetFilter={resetFilters}
            />
          </div>
        </aside>
      </div>

      {/* Panel Detail Wilayah (Slide-over) */}
      {selected && (
        <>
          <div className="fixed inset-0 z-[55] bg-[#0F172A]/25 backdrop-blur-[1px] no-print" onClick={() => setSelectedKey(null)} />
          <LembarDrawer
            key={selected.key}
            item={selected}
            detail={details[selected.lembarId] ?? null}
            canAct={data.canAct}
            params={data.params}
            onClose={() => setSelectedKey(null)}
            onChanged={() => {
              void load();
              void loadDetail(selected.lembarId);
            }}
            onRingkasan={() => void openRingkasan(selected.lembarId)}
          />
        </>
      )}

      {ringkasanId && details[ringkasanId] && (
        <RingkasanModal detail={details[ringkasanId]} onClose={() => setRingkasanId(null)} />
      )}
    </div>
  );
}
