"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  CheckCheck,
  ChevronDown,
  Eye,
  FlaskConical,
  Layers,
  ListFilter,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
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
import { PolaJaring } from "@/components/ui/PolaJaring";
import { HAZARD_VISUAL, TIER_VISUAL, fmtDur } from "@/components/ui/tokens";
import QueueList from "@/components/peta/QueueList";
import LembarDrawer from "@/components/peta/LembarDrawer";
import RingkasanModal from "@/components/peta/RingkasanModal";
import type { LembarDetail, PetaData } from "@/components/peta/types";

const OpsMap = dynamic(() => import("@/components/peta/OpsMapMapbox"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[420px] items-center justify-center rounded-2xl border border-[#E2E8F0] bg-[#EEF1F4]">
      <Loader2 className="h-6 w-6 animate-spin text-[#64748B]" />
    </div>
  ),
});

type Filter = Tier | "terlambat" | "selesai" | "v" | null;
type SideTab = "antrean" | "kejadian";

const SIMULASI_NASIONAL = [
  { code: "MER", name: "G. Merapi", region: "DIY / Jawa Tengah", level: 4 },
  { code: "SMR", name: "G. Semeru", region: "Jawa Timur", level: 4 },
  { code: "MAR", name: "G. Marapi", region: "Sumatera Barat", level: 3 },
  { code: "LEW", name: "G. Ili Lewotolok", region: "Nusa Tenggara Timur", level: 3 },
  { code: "AWU", name: "G. Awu", region: "Sulawesi Utara", level: 4 },
  { code: "GML", name: "G. Gamalama", region: "Maluku Utara", level: 3 },
] as const;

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

function cleanTitle(t: string): string {
  return t.replace(/^\[SIMULASI\]\s*/, "");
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
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>(null);
  const [lembarFilter, setLembarFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [sideTab, setSideTab] = useState<SideTab>("antrean");
  const [eventMenuOpen, setEventMenuOpen] = useState(false);
  const [details, setDetails] = useState<Record<string, LembarDetail>>({});
  const [ringkasanId, setRingkasanId] = useState<string | null>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [mapFullscreen, setMapFullscreen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(true);
  const loadingRef = useRef(false);
  const eventMenuRef = useRef<HTMLDivElement | null>(null);
  const demoMenuRef = useRef<HTMLDivElement | null>(null);

  // Tutup dropdown saat klik di luar
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (eventMenuRef.current && !eventMenuRef.current.contains(target)) setEventMenuOpen(false);
      if (demoMenuRef.current && !demoMenuRef.current.contains(target)) setDemoOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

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
        if (eventMenuOpen) setEventMenuOpen(false);
        else if (demoOpen) setDemoOpen(false);
        else if (mapFullscreen && !selectedKey && !ringkasanId) setMapFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mapFullscreen, selectedKey, ringkasanId, eventMenuOpen, demoOpen]);

  const load = useCallback(() => {
    if (loadingRef.current) return Promise.resolve();
    loadingRef.current = true;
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

  const selected = useMemo(() => data?.items.find((i) => i.key === selectedKey) ?? null, [data, selectedKey]);
  const activeLembar = useMemo(
    () => (lembarFilter ? data?.lembar.find((l) => l.id === lembarFilter) ?? null : null),
    [data, lembarFilter]
  );

  // Hitung statistik per lembar (untuk Combobox & tab Kejadian Aktif)
  const lembarStats = useMemo(() => {
    const map = new Map<string, { total: number; tinggi: number; terlambat: number; selesai: number; v: number }>();
    if (!data) return map;
    for (const it of data.items) {
      const cur = map.get(it.lembarId) ?? { total: 0, tinggi: 0, terlambat: 0, selesai: 0, v: 0 };
      cur.total += 1;
      if (it.tier === "tinggi") cur.tinggi += 1;
      if (it.overdue) cur.terlambat += 1;
      if (it.stage === "T3") cur.selesai += 1;
      if (it.v) cur.v += 1;
      map.set(it.lembarId, cur);
    }
    return map;
  }, [data]);

  // Item dalam cakupan kejadian terpilih (untuk angka KPI filter yang kontekstual)
  const scopedItems = useMemo(() => {
    if (!data) return [];
    return lembarFilter ? data.items.filter((i) => i.lembarId === lembarFilter) : data.items;
  }, [data, lembarFilter]);

  const counts = useMemo(
    () => ({
      semua: scopedItems.length,
      tinggi: scopedItems.filter((i) => i.tier === "tinggi").length,
      sedang: scopedItems.filter((i) => i.tier === "sedang").length,
      rendah: scopedItems.filter((i) => i.tier === "rendah").length,
      terlambat: scopedItems.filter((i) => i.overdue).length,
      selesai: scopedItems.filter((i) => i.stage === "T3").length,
      v: scopedItems.filter((i) => i.v).length,
    }),
    [scopedItems]
  );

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

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedItems.filter((i) => {
      if (filter === "terlambat" && !i.overdue) return false;
      if (filter === "selesai" && i.stage !== "T3") return false;
      if (filter === "v" && !i.v) return false;
      if ((filter === "tinggi" || filter === "sedang" || filter === "rendah") && i.tier !== filter) return false;
      if (q) {
        const hay = `${i.kecName} ${i.kabName} ${i.lembarTitle} ${i.statusLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedItems, filter, searchQuery]);

  const visiblePoints = useMemo(() => {
    if (!data) return [];
    if (!lembarFilter && !filter && !searchQuery.trim()) return data.points;
    const keys = new Set(visibleItems.map((i) => i.kecCode));
    return data.points.map((p) =>
      keys.has(p.kecCode) ? p : { ...p, tier: null, stage: null, overdue: false, v: false, itemKey: null }
    );
  }, [data, lembarFilter, filter, searchQuery, visibleItems]);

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
      setSearchQuery("");
      await load();
    } finally {
      setDemoBusy(false);
      setDemoOpen(false);
    }
  };

  const resetAllFilters = () => {
    setLembarFilter(null);
    setFilter(null);
    setSearchQuery("");
  };

  if (!data) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-[#64748B]">
        {error ? (
          <>
            <span className="grid size-14 place-items-center rounded-full bg-[#DC3F3F]/10 text-[#DC3F3F]">
              <AlertTriangle className="size-7" />
            </span>
            <span className="text-[15px] font-semibold text-[#17365D]">{error}</span>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex h-10 items-center rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-semibold text-[#17365D] transition hover:bg-[#F7F9FC]"
            >
              Coba lagi
            </button>
          </>
        ) : (
          <Loader2 className="h-8 w-8 animate-spin text-[#2563A6]" />
        )}
      </div>
    );
  }

  const toggleFilter = (f: Filter) => setFilter((cur) => (cur === f ? null : f));
  const hasAnyFilter = Boolean(lembarFilter || filter || searchQuery.trim());

  const activeLembarColor = activeLembar
    ? activeLembar.hazardType === "VOLCANO"
      ? STATUS_COLOR[statusTextFromLevel(activeLembar.statusLevel)]
      : HAZARD_VISUAL[activeLembar.hazardType].color
    : "#EA580C";

  return (
    <div className="relative isolate">
      {/* Latar PolaJaring halus selaras dengan halaman Admin (DESIGN.md) */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-48"
        style={{
          maskImage: "linear-gradient(to bottom, black, transparent)",
          WebkitMaskImage: "linear-gradient(to bottom, black, transparent)",
        }}
      >
        <PolaJaring warna="#ADD3E2" skala={0.8} className="opacity-35" />
      </div>

      <div className="mx-auto max-w-[1440px] px-4 py-3.5 sm:px-6">
        {/* 1. Unified Command Bar (gaya Admin: 1 baris tenang menggantikan 8 kartu lembar + 6 KPI besar) */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white px-3 py-2 shadow-xs">
          {/* Combobox Pilih Kejadian Aktif */}
          <div ref={eventMenuRef} className="relative">
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => setEventMenuOpen((o) => !o)}
                aria-expanded={eventMenuOpen}
                className={`inline-flex h-10 max-w-[290px] items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition ${
                  lembarFilter
                    ? "border-[#2563A6]/45 bg-[#EAF3FA] text-[#17365D]"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#17365D] hover:border-[#CBD5E1] hover:bg-white"
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: activeLembarColor }}
                  aria-hidden="true"
                />
                <span className="truncate">
                  {activeLembar
                    ? cleanTitle(activeLembar.title)
                    : `Semua kejadian aktif (${data.lembar.length})`}
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#64748B] transition ${eventMenuOpen ? "rotate-180" : ""}`}
                />
              </button>

              {activeLembar && (
                <>
                  <button
                    type="button"
                    onClick={() => void openRingkasan(activeLembar.id)}
                    title="Cetak ringkasan 1 halaman"
                    className="ml-1 inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#334155] transition hover:border-[#2563A6] hover:bg-[#EAF3FA] hover:text-[#17365D]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span className="hidden xl:inline">Ringkasan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLembarFilter(null)}
                    title="Tampilkan semua kejadian"
                    className="ml-1 grid h-10 w-9 place-items-center rounded-xl text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#17365D]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>

            {eventMenuOpen && (
              <div className="absolute left-0 z-50 mt-2 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-2.5">
                  <span className="text-[11px] font-bold tracking-wider text-[#64748B] uppercase">
                    Kejadian Aktif ({data.lembar.length})
                  </span>
                  {lembarFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setLembarFilter(null);
                        setEventMenuOpen(false);
                      }}
                      className="text-xs font-semibold text-[#2563A6] hover:underline"
                    >
                      Tampilkan semua
                    </button>
                  )}
                </div>

                <div className="max-h-80 overflow-y-auto p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setLembarFilter(null);
                      setEventMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-semibold transition ${
                      !lembarFilter ? "bg-[#17365D] text-white" : "text-[#334155] hover:bg-[#F7F9FC]"
                    }`}
                  >
                    <span>Semua kejadian nasional</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                        !lembarFilter ? "bg-white/20 text-white" : "bg-[#F1F5F9] text-[#475569]"
                      }`}
                    >
                      {data.items.length} wilayah
                    </span>
                  </button>

                  <div className="my-1 border-t border-[#F1F5F9]" />

                  {data.lembar.map((l) => {
                    const hz = HAZARD_VISUAL[l.hazardType];
                    const st = l.hazardType === "VOLCANO" ? statusTextFromLevel(l.statusLevel) : null;
                    const c = st ? STATUS_COLOR[st] : hz.color;
                    const active = lembarFilter === l.id;
                    const stats = lembarStats.get(l.id);
                    const mins = (new Date(data.generatedAt).getTime() - new Date(l.t0).getTime()) / 60_000;

                    return (
                      <div
                        key={l.id}
                        className={`flex items-center gap-1 rounded-xl p-1 transition ${
                          active ? "bg-[#EAF3FA]" : "hover:bg-[#F7F9FC]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setLembarFilter(active ? null : l.id);
                            setEventMenuOpen(false);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-1.5 text-left"
                        >
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
                            style={{ backgroundColor: c }}
                          >
                            <hz.icon className="h-3.5 w-3.5" />
                          </span>
                          <span className="min-w-0 flex-1 leading-tight">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-bold text-[#17365D]">{cleanTitle(l.title)}</span>
                              {l.isSimulation && <SimChip />}
                            </span>
                            <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#64748B]">
                              <span className="font-semibold" style={{ color: c }}>
                                {st ?? l.statusLabel}
                              </span>
                              <span>·</span>
                              <span>{stats?.total ?? 0} kec</span>
                              {stats && stats.terlambat > 0 && (
                                <span className="font-semibold text-[#DC3F3F]">· {stats.terlambat} lewat</span>
                              )}
                              <span>· {fmtDur(mins)}</span>
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEventMenuOpen(false);
                            void openRingkasan(l.id);
                          }}
                          title="Ringkasan 1 halaman"
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#64748B] transition hover:bg-white hover:text-[#17365D]"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <span className="hidden h-6 w-px bg-[#E2E8F0] md:inline-block" aria-hidden="true" />

          {/* Unified Compact Filter + KPI Strip */}
          <div className="flex flex-1 flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilter(null)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                filter === null
                  ? "bg-[#17365D] text-white"
                  : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-white hover:text-[#17365D]"
              }`}
            >
              <span>Semua</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[11px] font-bold tabular-nums ${
                  filter === null ? "bg-white/20 text-white" : "bg-[#E2E8F0]/70 text-[#475569]"
                }`}
              >
                {counts.semua}
              </span>
            </button>

            {(["tinggi", "sedang", "rendah"] as Tier[]).map((tier) => {
              const tv = TIER_VISUAL[tier];
              const on = filter === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => toggleFilter(tier)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition"
                  style={
                    on
                      ? { backgroundColor: tv.color, borderColor: tv.color, color: "#FFFFFF" }
                      : { backgroundColor: "#F8FAFC", borderColor: "#E2E8F0", color: "#334155" }
                  }
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: on ? "#FFFFFF" : tv.color }}
                  />
                  <span>{tv.label}</span>
                  <span
                    className="font-bold tabular-nums"
                    style={{ color: on ? "#FFFFFF" : tv.color }}
                  >
                    {counts[tier]}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => toggleFilter("terlambat")}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition ${
                filter === "terlambat"
                  ? "border-[#DC3F3F] bg-[#DC3F3F] text-white"
                  : counts.terlambat > 0
                    ? "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] hover:border-[#F87171]"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:bg-white"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Terlambat</span>
              <span className="font-bold tabular-nums">{counts.terlambat}</span>
            </button>

            <button
              type="button"
              onClick={() => toggleFilter("v")}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition ${
                filter === "v"
                  ? "border-[#2563A6] bg-[#2563A6] text-white"
                  : "border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#2563A6]/40 hover:bg-[#EAF3FA]"
              }`}
            >
              <Eye className={`h-3.5 w-3.5 ${filter === "v" ? "text-white" : "text-[#2563A6]"}`} />
              <span className="hidden sm:inline">Laporan V</span>
              <span className="sm:hidden">V</span>
              <span className={`font-bold tabular-nums ${filter === "v" ? "text-white" : "text-[#2563A6]"}`}>
                {counts.v}
              </span>
            </button>

            <button
              type="button"
              onClick={() => toggleFilter("selesai")}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition ${
                filter === "selesai"
                  ? "border-[#0F8A5F] bg-[#0F8A5F] text-white"
                  : "border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#0F8A5F]/40 hover:bg-[#E8F6EF]"
              }`}
            >
              <CheckCheck className={`h-3.5 w-3.5 ${filter === "selesai" ? "text-white" : "text-[#0F8A5F]"}`} />
              <span>Selesai</span>
              <span className={`font-bold tabular-nums ${filter === "selesai" ? "text-white" : "text-[#0F8A5F]"}`}>
                {counts.selesai}
              </span>
            </button>
          </div>

          {/* Aksi kanan tenang (Segarkan + Simulasi formal) */}
          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void load()}
              title="Muat ulang data"
              className="grid h-9 w-9 place-items-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] transition hover:border-[#2563A6] hover:bg-[#EAF3FA] hover:text-[#17365D]"
            >
              <RefreshCw className="h-4 w-4" />
            </button>

            {role === "esdm" && (
              <div ref={demoMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setDemoOpen((o) => !o)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#2563A6]/35 bg-[#EAF3FA] px-3 text-xs font-bold text-[#17365D] transition hover:bg-[#DCECF8]"
                >
                  {demoBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FlaskConical className="h-3.5 w-3.5 text-[#2563A6]" />}
                  <span>Simulasi</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
                </button>
                {demoOpen && (
                  <div className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-xl">
                    <div className="px-2.5 pb-1.5 pt-1 text-[11px] font-bold tracking-wider text-[#64748B] uppercase">
                      Simulasi kejadian nasional
                    </div>
                    {SIMULASI_NASIONAL.map((v) => (
                      <button
                        key={v.code}
                        type="button"
                        disabled={demoBusy}
                        onClick={() => void simulate(v.code, v.level)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm font-semibold text-[#17365D] transition hover:bg-[#F7F9FC]"
                      >
                        <span className="min-w-0">
                          <span className="block truncate">{v.name}</span>
                          <span className="block text-[11px] font-medium text-[#64748B]">{v.region}</span>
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
                      className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-[#F1F5F9] px-2.5 py-2 text-xs font-semibold text-[#475569] transition hover:bg-[#F7F9FC] hover:text-[#17365D]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Ulang skenario awal
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 2. Hero Workspace: Peta Lega (68%) + Panel Operasional Terstruktur gaya Admin (32%) */}
        <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_420px]">
          {/* Kanvas Peta */}
          <div
            className={
              mapFullscreen
                ? "fixed inset-0 z-[50] bg-[#EAF1F7]"
                : "relative isolate rounded-2xl shadow-xs"
            }
          >
            <OpsMap
              points={visiblePoints}
              volcanoes={data.volcanoes}
              selectedKey={selectedKey}
              onSelect={setSelectedKey}
              focusKey={lembarFilter}
              showNationalReset={role === "esdm"}
              heightClassName={
                mapFullscreen
                  ? "h-screen w-screen rounded-none"
                  : "h-[420px] rounded-2xl lg:h-[calc(100vh-154px)] lg:min-h-[560px]"
              }
            />

            {/* Banner fokus kontekstual saat 1 kejadian dipilih */}
            {activeLembar && (
              <div className="absolute top-3 left-1/2 z-[400] hidden -translate-x-1/2 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#17365D] shadow-sm backdrop-blur-xs xl:flex">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: activeLembarColor }} />
                <span className="max-w-[220px] truncate">{cleanTitle(activeLembar.title)}</span>
                <span className="text-[#64748B]">· {counts.semua} kec</span>
                <button
                  type="button"
                  onClick={() => setLembarFilter(null)}
                  className="ml-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-[#2563A6] hover:bg-[#EAF3FA]"
                >
                  Semua
                </button>
              </div>
            )}

            {/* Tombol Layar Penuh */}
            <button
              type="button"
              onClick={() => void toggleMapFullscreen()}
              title={mapFullscreen ? "Keluar layar penuh (Esc)" : "Perbesar peta layar penuh"}
              className="absolute top-3 right-3 z-[400] inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white/95 px-3 py-2 text-xs font-bold text-[#17365D] shadow-sm backdrop-blur-xs transition hover:border-[#2563A6] hover:bg-[#EAF3FA]"
            >
              {mapFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              <span className="hidden sm:inline">{mapFullscreen ? "Keluar layar penuh" : "Layar penuh"}</span>
            </button>

            {/* Legenda Kompak & Bisa Dilipat */}
            <div className="absolute bottom-3 left-3 z-[400] max-w-[calc(100%-140px)]">
              {legendOpen ? (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl border border-[#E2E8F0] bg-white/94 px-3 py-1.5 text-[11px] font-semibold text-[#334155] shadow-sm backdrop-blur-xs">
                  <span className="text-[10px] font-bold tracking-wider text-[#64748B] uppercase">Wilayah</span>
                  {(["tinggi", "sedang", "rendah"] as Tier[]).map((tier) => (
                    <span key={tier} className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: TIER_VISUAL[tier].color }} />
                      {TIER_VISUAL[tier].label}
                    </span>
                  ))}
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full border-2 border-[#DC2626] bg-white" /> Lewat
                  </span>
                  <span className="hidden h-3 w-px bg-[#CBD5E1] sm:inline-block" />
                  <span className="text-[10px] font-bold tracking-wider text-[#64748B] uppercase">Gunung</span>
                  {(["Awas", "Siaga", "Waspada", "Normal"] as const).map((st) => (
                    <span key={st} className="inline-flex items-center gap-1">
                      <svg width="10" height="9" viewBox="0 0 12 11" aria-hidden="true">
                        <path d="M1 10 L5 2 L6 3 L7 2 L11 10 Z" fill={STATUS_COLOR[st]} />
                      </svg>
                      {st}
                    </span>
                  ))}
                  <button
                    type="button"
                    onClick={() => setLegendOpen(false)}
                    title="Sembunyikan legenda"
                    className="ml-1 rounded p-0.5 text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#334155]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setLegendOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white/95 px-2.5 py-1.5 text-[11px] font-bold text-[#17365D] shadow-sm hover:border-[#2563A6]"
                >
                  <Layers className="h-3.5 w-3.5 text-[#2563A6]" />
                  Legenda
                </button>
              )}
            </div>
          </div>

          {/* Panel Samping Kanan bergaya Admin: 2 Tab (Antrean Wilayah | Kejadian Aktif) + Cari Instan */}
          <aside className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs lg:h-[calc(100vh-154px)] lg:min-h-[560px]">
            {/* Tab Switcher */}
            <div className="border-b border-[#EEF2F6] p-2.5">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F1F5F9] p-1">
                <button
                  type="button"
                  onClick={() => setSideTab("antrean")}
                  className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
                    sideTab === "antrean"
                      ? "bg-[#17365D] text-white shadow-xs"
                      : "text-[#475569] hover:text-[#17365D]"
                  }`}
                >
                  <ListFilter className="h-3.5 w-3.5" />
                  <span>Antrean</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[11px] tabular-nums ${
                      sideTab === "antrean" ? "bg-white/20 text-white" : "bg-white text-[#475569]"
                    }`}
                  >
                    {visibleItems.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab("kejadian")}
                  className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
                    sideTab === "kejadian"
                      ? "bg-[#17365D] text-white shadow-xs"
                      : "text-[#475569] hover:text-[#17365D]"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Kejadian</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[11px] tabular-nums ${
                      sideTab === "kejadian" ? "bg-white/20 text-white" : "bg-white text-[#475569]"
                    }`}
                  >
                    {data.lembar.length}
                  </span>
                </button>
              </div>

              {/* Kotak Pencarian Instan (hanya di tab Antrean) */}
              {sideTab === "antrean" && (
                <div className="relative mt-2.5">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari kecamatan, kab/kota, atau gunung…"
                    className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pr-8 pl-9 text-xs font-medium text-[#17365D] placeholder:text-[#94A3B8] outline-none transition focus:border-[#2563A6] focus:bg-white focus:ring-2 focus:ring-[#2563A6]/15"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Hapus pencarian"
                      className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-[#94A3B8] hover:bg-[#E2E8F0]/60 hover:text-[#334155]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Isi Panel Samping */}
            <div className="min-h-0 flex-1 overflow-y-auto">
              {sideTab === "antrean" ? (
                <QueueList
                  items={visibleItems}
                  selectedKey={selectedKey}
                  onSelect={setSelectedKey}
                  showEventLabel={!lembarFilter && data.lembar.length > 1}
                  hasActiveFilter={hasAnyFilter}
                  onResetFilter={resetAllFilters}
                />
              ) : (
                <div className="space-y-2 p-3">
                  {data.lembar.length === 0 && (
                    <div className="py-12 text-center text-sm text-[#64748B]">Belum ada rekomendasi aktif.</div>
                  )}
                  {data.lembar.map((l) => {
                    const hz = HAZARD_VISUAL[l.hazardType];
                    const st = l.hazardType === "VOLCANO" ? statusTextFromLevel(l.statusLevel) : null;
                    const c = st ? STATUS_COLOR[st] : hz.color;
                    const active = lembarFilter === l.id;
                    const stats = lembarStats.get(l.id) ?? { total: 0, tinggi: 0, terlambat: 0, selesai: 0, v: 0 };
                    const mins = (new Date(data.generatedAt).getTime() - new Date(l.t0).getTime()) / 60_000;

                    return (
                      <div
                        key={l.id}
                        className={`overflow-hidden rounded-xl border transition ${
                          active
                            ? "border-[#17365D] bg-[#F8FBFF] ring-2 ring-[#17365D]/12"
                            : "border-[#E2E8F0] bg-white hover:border-[#94A3B8]"
                        }`}
                      >
                        <div className="flex items-start gap-3 p-3">
                          <span
                            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                            style={{ backgroundColor: c }}
                          >
                            <hz.icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-bold text-[#17365D]">{cleanTitle(l.title)}</span>
                              {l.isSimulation && <SimChip />}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-bold" style={{ color: c }}>
                                {st ?? l.statusLabel}
                              </span>
                              <span className="text-[#94A3B8]">·</span>
                              <span className="text-[#64748B]">Terbit {fmtDur(mins)} lalu</span>
                            </div>

                            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                              <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[#334155]">
                                {stats.total} kecamatan
                              </span>
                              {stats.tinggi > 0 && (
                                <span className="rounded-md bg-[#FEE2E2] px-2 py-0.5 text-[#991B1B]">
                                  {stats.tinggi} tinggi
                                </span>
                              )}
                              {stats.terlambat > 0 && (
                                <span className="rounded-md bg-[#FEF2F2] px-2 py-0.5 text-[#B91C1C]">
                                  {stats.terlambat} lewat
                                </span>
                              )}
                              {stats.selesai > 0 && (
                                <span className="rounded-md bg-[#E8F6EF] px-2 py-0.5 text-[#0F8A5F]">
                                  {stats.selesai} selesai
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center border-t border-[#F1F5F9] bg-[#FAFBFD]">
                          <button
                            type="button"
                            onClick={() => {
                              setLembarFilter(active ? null : l.id);
                              if (!active) setSideTab("antrean");
                            }}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 py-2 text-xs font-bold text-[#17365D] transition hover:bg-[#EAF3FA]"
                          >
                            <MapPin className="h-3.5 w-3.5 text-[#2563A6]" />
                            {active ? "Tampilkan semua wilayah" : "Fokus peta & antrean"}
                          </button>
                          <span className="h-5 w-px bg-[#E2E8F0]" />
                          <button
                            type="button"
                            onClick={() => void openRingkasan(l.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#17365D]"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Ringkasan
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer petunjuk tenang */}
            <div className="flex items-center justify-between gap-2 border-t border-[#EEF2F6] bg-[#F8FAFC] px-3.5 py-2 text-[11px] font-medium text-[#64748B]">
              <span className="truncate">
                {sideTab === "antrean"
                  ? role === "pemda" && scopeNames.length > 0
                    ? `Wilayah kerja: ${scopeNames.length} kab/kota`
                    : "Urut prioritas R → keterlambatan L"
                  : `${data.volcanoes.length} gunung api dipantau MAGMA`}
              </span>
              {hasAnyFilter && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="shrink-0 font-bold text-[#2563A6] hover:underline"
                >
                  Reset
                </button>
              )}
            </div>
          </aside>
        </div>

        {/* Slide-over Detail Sheet (LembarDrawer) */}
        {selected && (
          <>
            <div className="fixed inset-0 z-[55] bg-black/20 no-print" onClick={() => setSelectedKey(null)} />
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
    </div>
  );
}
