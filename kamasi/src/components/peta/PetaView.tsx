"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Camera,
  CheckCheck,
  ChevronDown,
  Eye,
  FlaskConical,
  Layers,
  ListFilter,
  Loader2,
  MapPin,
  PanelRightClose,
  PanelRightOpen,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { usePipelineStream } from "@/hooks/usePipelineStream";
import { useCopilot } from "@/components/copilot/CopilotContext";
import { subscribeCopilotUiEvent } from "@/lib/copilot/sandboxStore";
import type { Tier } from "@/lib/siagaops/score";
import { STATUS_COLOR, statusTextFromLevel } from "@/lib/siagaops/status";
import { BrandIcon, HAZARD_BRAND_ICON, SimChip } from "@/components/ui/bits";
import TarsiusLoader from "@/components/ui/TarsiusLoader";
import HazardAttributionFooter from "@/components/common/HazardAttributionFooter";
import { Lambang } from "@/components/admin/Lambang";
import { HAZARD_VISUAL, TIER_VISUAL, fmtDur } from "@/components/ui/tokens";
import QueueList from "@/components/peta/QueueList";
import LembarDrawer from "@/components/peta/LembarDrawer";
import VolcanoDrawer from "@/components/peta/VolcanoDrawer";
import RingkasanModal from "@/components/peta/RingkasanModal";
import type { LembarDetail, PetaData } from "@/components/peta/types";

const OpsMap = dynamic(() => import("@/components/peta/OpsMapMapbox"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[420px] items-center justify-center bg-[#EEF3F8]">
      <TarsiusLoader compact label="Memuat peta interaktif Mapbox..." />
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
  const copilot = useCopilot();
  const [data, setData] = useState<PetaData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedVolcanoCode, setSelectedVolcanoCode] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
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
  const loadingRef = useRef(false);
  const dataRef = useRef<PetaData | null>(null);
  const selectedLembarIdRef = useRef<string | null>(null);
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
        else if (selectedKey) setSelectedKey(null);
        else if (selectedVolcanoCode) setSelectedVolcanoCode(null);
        else if (mapFullscreen && !ringkasanId) setMapFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mapFullscreen, selectedKey, selectedVolcanoCode, ringkasanId, eventMenuOpen, demoOpen]);

  const load = useCallback(() => {
    if (loadingRef.current) return Promise.resolve<PetaData | null>(dataRef.current);
    loadingRef.current = true;
    return fetchBoard()
      .then((res) => {
        if ("error" in res) {
          setError(res.error);
          return null;
        }
        dataRef.current = res;
        setData(res);
        setError(null);
        return res;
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

  // Pastikan hanya 1 drawer terbuka pada satu waktu (tidak pernah tumpang tindih)
  const openKecamatan = useCallback((key: string) => {
    setSelectedVolcanoCode(null);
    setSelectedKey(key);
  }, []);

  const openVolcano = useCallback((code: string) => {
    setSelectedKey(null);
    setEventMenuOpen(false);
    setDemoOpen(false);
    setSelectedVolcanoCode(code);
  }, []);

  const selected = useMemo(() => data?.items.find((i) => i.key === selectedKey) ?? null, [data, selectedKey]);
  const selectedVolcano = useMemo(
    () => (selectedVolcanoCode ? data?.volcanoes.find((v) => v.code === selectedVolcanoCode) ?? null : null),
    [data, selectedVolcanoCode]
  );
  const activeLembar = useMemo(
    () => (lembarFilter ? data?.lembar.find((l) => l.id === lembarFilter) ?? null : null),
    [data, lembarFilter]
  );

  // Statistik per lembar (untuk Combobox, tab Kejadian, dan link dari VolcanoDrawer)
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

  const scopedItems = useMemo(() => {
    if (!data) return [];
    return lembarFilter ? data.items.filter((i) => i.lembarId === lembarFilter) : data.items;
  }, [data, lembarFilter]);

  const counts = useMemo(
    () => ({
      semua: scopedItems.length,
      tinggi: scopedItems.filter((i) => i.tier === "tinggi").length,
      terlambat: scopedItems.filter((i) => i.overdue).length,
      selesai: scopedItems.filter((i) => i.stage === "T3").length,
      v: scopedItems.filter((i) => i.v).length,
    }),
    [scopedItems]
  );

  const selectedLembarId = selected?.lembarId ?? null;
  useEffect(() => {
    selectedLembarIdRef.current = selectedLembarId;
  }, [selectedLembarId]);

  useEffect(() => {
    return subscribeCopilotUiEvent((evt) => {
      if (evt.type === "peta:refresh") {
        setDetails({});
        void load();
        if (selectedLembarIdRef.current) void loadDetail(selectedLembarIdRef.current);
      } else if (evt.type === "peta:set-tab") {
        setPanelOpen(true);
        setSideTab(evt.tab);
      } else if (evt.type === "peta:open-volcano") {
        openVolcano(evt.volcanoCode);
      } else if (evt.type === "peta:open-first-item") {
        void load().then((fresh) => {
          const pool = fresh?.items ?? dataRef.current?.items ?? [];
          const match =
            pool.find((i) => (!evt.lembarId || i.lembarId === evt.lembarId) && (!evt.kabCode || i.kabCode === evt.kabCode)) ??
            pool.find((i) => !evt.kabCode || i.kabCode === evt.kabCode) ??
            pool[0];
          if (match) openKecamatan(match.key);
        });
      } else if (evt.type === "peta:close-drawers") {
        setSelectedKey(null);
        setSelectedVolcanoCode(null);
        setRingkasanId(null);
      }
    });
  }, [load, loadDetail, openKecamatan, openVolcano]);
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

  const hasAnyFilter = Boolean(lembarFilter || filter || searchQuery.trim());

  const matchedKeys = useMemo(() => {
    if (!hasAnyFilter) return null;
    return new Set(visibleItems.map((i) => i.key));
  }, [hasAnyFilter, visibleItems]);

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
      setSelectedVolcanoCode(null);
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
      <div className="flex h-[calc(100vh-58px)] flex-col items-center justify-center gap-3 bg-[#EEF3F8] text-[#64748B]">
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
          <TarsiusLoader
            stages={[
              "Menyiapkan peta operasional KOMPAK...",
              "Memuat status 69 gunung api dan antrean wilayah...",
              "Menghubungkan data MAGMA Indonesia...",
            ]}
          />
        )}
      </div>
    );
  }

  const toggleFilter = (f: Filter) => setFilter((cur) => (cur === f ? null : f));

  const activeLembarColor = activeLembar
    ? activeLembar.hazardType === "VOLCANO"
      ? STATUS_COLOR[statusTextFromLevel(activeLembar.statusLevel)]
      : HAZARD_VISUAL[activeLembar.hazardType].color
    : "#EA580C";

  // Lembar aktif untuk gunung yang sedang dibuka di VolcanoDrawer (jika ada)
  const volcanoActiveLembar = selectedVolcano
    ? data.lembar.find((l) => l.hazardType === "VOLCANO" && l.volcanoCode === selectedVolcano.code) ?? null
    : null;

  return (
    <div
      className={
        mapFullscreen
          ? "fixed inset-0 z-[50] h-screen w-screen overflow-hidden bg-[#EAF1F7]"
          : `${copilot.active ? "h-[calc(100vh-102px)]" : "h-[calc(100vh-58px)]"} relative min-h-[560px] w-full overflow-hidden bg-[#EAF1F7]`
      }
    >
      {/* 1. Peta Full-Bleed Memenuhi Seluruh Layar */}
      <OpsMap
        points={data.points}
        volcanoes={data.volcanoes}
        selectedKey={selectedKey}
        onSelect={openKecamatan}
        onSelectVolcano={openVolcano}
        matchedKeys={matchedKeys}
        focusKey={lembarFilter}
        showNationalReset={role === "esdm"}
        rightInsetPx={panelOpen ? 412 : 0}
        isFullscreen={mapFullscreen}
        onToggleFullscreen={() => void toggleMapFullscreen()}
        heightClassName="h-full w-full"
        atribusi={
          data.sumber ? (
            <HazardAttributionFooter
              fetchedAt={data.sumber.fetchedAt}
              mode={data.sumber.mode}
              stale={data.sumber.stale}
            />
          ) : null
        }
      />

      {/* 2. Tombol Buka Panel Mengambang (saat panel kanan ditutup) */}
      {!panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="absolute top-3 right-3 z-[30] inline-flex h-10 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white/95 px-3.5 text-xs font-bold text-[#17365D] shadow-lg backdrop-blur-md transition hover:border-[#2563A6] hover:bg-[#EAF3FA]"
        >
          <PanelRightOpen className="h-4 w-4 text-[#2563A6]" />
          <span>Antrean ({visibleItems.length})</span>
        </button>
      )}

      {/* 3. Container Mengambang Kanan di Atas Peta (Filter Sederhana di Atas Panel + Antrean & Kejadian) */}
      {panelOpen && (
        <aside
          data-tour="peta-queue-panel"
          className="absolute top-3 right-3 bottom-3 z-[30] flex w-[calc(100%-24px)] max-w-[396px] flex-col overflow-hidden rounded-2xl border border-[#CBD5E1]/90 bg-white/96 shadow-xl backdrop-blur-md"
        >
          {/* Header Filter Sederhana di Atas Container */}
          <div className="space-y-2 border-b border-[#EEF2F6] bg-white px-3 pt-3 pb-2.5">
            {/* Baris 1: Combobox Kejadian + Aksi Ringkas (Segarkan, Simulasi, Lipat Panel) */}
            <div className="flex items-center gap-1.5">
              <div ref={eventMenuRef} className="relative min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => {
                    setDemoOpen(false);
                    setEventMenuOpen((o) => !o);
                  }}
                  aria-expanded={eventMenuOpen}
                  className={`flex h-9 w-full items-center justify-between gap-2 rounded-xl border px-2.5 text-xs font-bold transition ${
                    lembarFilter
                      ? "border-[#2563A6]/45 bg-[#EAF3FA] text-[#17365D]"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#17365D] hover:border-[#CBD5E1] hover:bg-white"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: activeLembarColor }}
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {activeLembar
                        ? cleanTitle(activeLembar.title)
                        : `Semua kejadian (${data.lembar.length})`}
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-[#64748B] transition ${eventMenuOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {eventMenuOpen && (
                  <div className="absolute inset-x-0 top-full z-50 mt-1.5 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
                    <div className="max-h-72 overflow-y-auto p-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setLembarFilter(null);
                          setEventMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-bold transition ${
                          !lembarFilter ? "bg-[#17365D] text-white" : "text-[#334155] hover:bg-[#F7F9FC]"
                        }`}
                      >
                        <span>Semua kejadian aktif</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                            !lembarFilter ? "bg-white/20 text-white" : "bg-[#F1F5F9] text-[#475569]"
                          }`}
                        >
                          {data.items.length} kec
                        </span>
                      </button>

                      <div className="my-1 border-t border-[#F1F5F9]" />

                      {data.lembar.map((l) => {
                        const hz = HAZARD_VISUAL[l.hazardType];
                        const st = l.hazardType === "VOLCANO" ? statusTextFromLevel(l.statusLevel) : null;
                        const c = st ? STATUS_COLOR[st] : hz.color;
                        const active = lembarFilter === l.id;
                        const stats = lembarStats.get(l.id);

                        return (
                          <div
                            key={l.id}
                            className={`flex items-center gap-1 rounded-lg p-0.5 transition ${
                              active ? "bg-[#EAF3FA]" : "hover:bg-[#F7F9FC]"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setLembarFilter(active ? null : l.id);
                                setEventMenuOpen(false);
                              }}
                              className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left"
                            >
                              <span
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border bg-white"
                                style={{ borderColor: c + "55" }}
                              >
                                <BrandIcon name={HAZARD_BRAND_ICON[l.hazardType] ?? "gunungApi"} size={20} />
                              </span>
                              <span className="min-w-0 flex-1 leading-tight">
                                <span className="block truncate text-xs font-bold text-[#17365D]">
                                  {cleanTitle(l.title)}
                                </span>
                                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10.5px] text-[#64748B]">
                                  <span className="font-semibold" style={{ color: c }}>
                                    {st ?? l.statusLabel}
                                  </span>
                                  <span>{stats?.total ?? 0} kec</span>
                                  {stats && stats.terlambat > 0 && (
                                    <span className="font-semibold text-[#DC3F3F]">{stats.terlambat} lewat</span>
                                  )}
                                </span>
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEventMenuOpen(false);
                                void openRingkasan(l.id);
                              }}
                              title="Cetak ringkasan 1 halaman"
                              className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-[#64748B] hover:bg-white hover:text-[#17365D]"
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

              {activeLembar && (
                <button
                  type="button"
                  onClick={() => void openRingkasan(activeLembar.id)}
                  title="Cetak ringkasan kejadian terpilih"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#2563A6] hover:bg-[#EAF3FA] hover:text-[#17365D]"
                >
                  <Printer className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => void load()}
                title="Muat ulang data"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] transition hover:border-[#2563A6] hover:bg-[#EAF3FA] hover:text-[#17365D]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>

              {role === "esdm" && (
                <div ref={demoMenuRef} className="relative">
                  <button
                    type="button"
                    data-tour="peta-simulasi"
                    onClick={() => {
                      setEventMenuOpen(false);
                      setDemoOpen((o) => !o);
                    }}
                    title="Simulasi kejadian nasional"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#2563A6]/35 bg-[#EAF3FA] text-[#17365D] transition hover:bg-[#DCECF8]"
                  >
                    {demoBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563A6]" />
                    ) : (
                      <FlaskConical className="h-3.5 w-3.5 text-[#2563A6]" />
                    )}
                  </button>
                  {demoOpen && (
                    <div className="absolute right-0 z-50 mt-1.5 w-64 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl">
                      <div className="px-2 pb-1 pt-1 text-[10.5px] font-bold tracking-wider text-[#64748B] uppercase">
                        Simulasi kejadian nasional
                      </div>
                      {SIMULASI_NASIONAL.map((v) => (
                        <button
                          key={v.code}
                          type="button"
                          disabled={demoBusy}
                          onClick={() => void simulate(v.code, v.level)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-semibold text-[#17365D] transition hover:bg-[#F7F9FC]"
                        >
                          <span className="min-w-0">
                            <span className="block truncate">{v.name}</span>
                            <span className="block text-[10px] font-medium text-[#64748B]">{v.region}</span>
                          </span>
                          <span
                            className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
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
                        className="mt-1 flex w-full items-center gap-1.5 rounded-lg border-t border-[#F1F5F9] px-2 py-1.5 text-[11px] font-semibold text-[#475569] transition hover:bg-[#F7F9FC] hover:text-[#17365D]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Ulang skenario awal
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                title="Sembunyikan panel agar peta lebih luas"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#17365D]"
              >
                <PanelRightClose className="h-4 w-4" />
              </button>
            </div>

            {/* Baris 2: Filter Disederhanakan (5 Pil Ringkas di Atas Container) */}
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setFilter(null)}
                className={`inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition ${
                  filter === null
                    ? "bg-[#17365D] text-white"
                    : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-white"
                }`}
              >
                <span>Semua</span>
                <span className="font-bold tabular-nums opacity-85">{counts.semua}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleFilter("tinggi")}
                className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition"
                style={
                  filter === "tinggi"
                    ? { backgroundColor: TIER_VISUAL.tinggi.color, borderColor: TIER_VISUAL.tinggi.color, color: "#FFFFFF" }
                    : { backgroundColor: "#F8FAFC", borderColor: "#E2E8F0", color: "#334155" }
                }
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: filter === "tinggi" ? "#FFFFFF" : TIER_VISUAL.tinggi.color }}
                />
                <span>Tinggi</span>
                <span className="font-bold tabular-nums">{counts.tinggi}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleFilter("terlambat")}
                className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition ${
                  filter === "terlambat"
                    ? "border-[#DC3F3F] bg-[#DC3F3F] text-white"
                    : counts.terlambat > 0
                      ? "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] hover:border-[#F87171]"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
                }`}
              >
                <AlertTriangle className="h-3 w-3" />
                <span>Lewat</span>
                <span className="font-bold tabular-nums">{counts.terlambat}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleFilter("v")}
                className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition ${
                  filter === "v"
                    ? "border-[#2563A6] bg-[#2563A6] text-white"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#2563A6]/40"
                }`}
              >
                <Eye className={`h-3 w-3 ${filter === "v" ? "text-white" : "text-[#2563A6]"}`} />
                <span>V</span>
                <span className="font-bold tabular-nums">{counts.v}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleFilter("selesai")}
                className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition ${
                  filter === "selesai"
                    ? "border-[#0F8A5F] bg-[#0F8A5F] text-white"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#0F8A5F]/40"
                }`}
              >
                <CheckCheck className={`h-3 w-3 ${filter === "selesai" ? "text-white" : "text-[#0F8A5F]"}`} />
                <span>Selesai</span>
                <span className="font-bold tabular-nums">{counts.selesai}</span>
              </button>
            </div>

            {/* Baris 3: Tab Antrean | Kejadian */}
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F1F5F9] p-1">
              <button
                type="button"
                onClick={() => setSideTab("antrean")}
                className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
                  sideTab === "antrean"
                    ? "bg-[#17365D] text-white shadow-xs"
                    : "text-[#475569] hover:text-[#17365D]"
                }`}
              >
                <ListFilter className="h-3.5 w-3.5" />
                <span>Antrean</span>
                <span
                  className={`rounded-full px-1.5 text-[10.5px] tabular-nums ${
                    sideTab === "antrean" ? "bg-white/20 text-white" : "bg-white text-[#475569]"
                  }`}
                >
                  {visibleItems.length}
                </span>
              </button>
              <button
                type="button"
                data-tour="peta-tab-kejadian"
                onClick={() => setSideTab("kejadian")}
                className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
                  sideTab === "kejadian"
                    ? "bg-[#17365D] text-white shadow-xs"
                    : "text-[#475569] hover:text-[#17365D]"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Kejadian</span>
                <span
                  className={`rounded-full px-1.5 text-[10.5px] tabular-nums ${
                    sideTab === "kejadian" ? "bg-white/20 text-white" : "bg-white text-[#475569]"
                  }`}
                >
                  {data.lembar.length}
                </span>
              </button>
            </div>

            {/* Pencarian Cepat (di tab Antrean) */}
            {sideTab === "antrean" && (
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kecamatan, kab/kota, gunung…"
                  className="h-9 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pr-8 pl-8 text-xs font-medium text-[#17365D] placeholder:text-[#94A3B8] outline-none transition focus:border-[#2563A6] focus:bg-white focus:ring-2 focus:ring-[#2563A6]/15"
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

          {/* Isi Daftar Scrollable */}
          <div className="min-h-0 flex-1 overflow-y-auto bg-[#FAFBFD]">
            {sideTab === "antrean" ? (
              <QueueList
                items={visibleItems}
                selectedKey={selectedKey}
                onSelect={openKecamatan}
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
                  const firstArea = l.areas[0] ?? null;

                  return (
                    <div
                      key={l.id}
                      className={`overflow-hidden rounded-xl border transition ${
                        active
                          ? "border-[#17365D] bg-[#F8FBFF] ring-2 ring-[#17365D]/12"
                          : "border-[#E2E8F0] bg-white hover:border-[#94A3B8]"
                      }`}
                    >
                      <div className="flex items-start gap-2.5 p-3">
                        <span
                          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border bg-white"
                          style={{ borderColor: c + "55" }}
                        >
                          <BrandIcon name={HAZARD_BRAND_ICON[l.hazardType] ?? "gunungApi"} size={26} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate text-sm font-bold text-[#17365D]">{cleanTitle(l.title)}</span>
                              {l.isSimulation && <SimChip />}
                            </div>
                            {firstArea && (
                              <Lambang kode={firstArea.kab_code} nama={firstArea.kab_name} size={20} />
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold" style={{ color: c }}>
                              {st ?? l.statusLabel}
                            </span>
                            <span className="text-[#64748B]">{fmtDur(mins)} lalu</span>
                          </div>

                          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                            <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[#334155]">
                              {stats.total} kec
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
                          className="inline-flex flex-1 items-center justify-center gap-1 py-2 text-[11px] font-bold text-[#17365D] transition hover:bg-[#EAF3FA]"
                        >
                          <MapPin className="h-3.5 w-3.5 text-[#2563A6]" />
                          {active ? "Semua" : "Fokus"}
                        </button>
                        {l.hazardType === "VOLCANO" && l.volcanoCode && (
                          <>
                            <span className="h-4 w-px bg-[#E2E8F0]" />
                            <button
                              type="button"
                              onClick={() => openVolcano(l.volcanoCode!)}
                              className="inline-flex items-center gap-1 px-3 py-2 text-[11px] font-bold text-[#2563A6] transition hover:bg-[#EAF3FA]"
                            >
                              <Camera className="h-3.5 w-3.5" />
                              CCTV
                            </button>
                          </>
                        )}
                        <span className="h-4 w-px bg-[#E2E8F0]" />
                        <button
                          type="button"
                          onClick={() => void openRingkasan(l.id)}
                          className="inline-flex items-center gap-1 px-3 py-2 text-[11px] font-semibold text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#17365D]"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Cetak
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer Ringkas Panel */}
          <div className="flex items-center justify-between gap-2 border-t border-[#EEF2F6] bg-white px-3 py-2 text-[10.5px] font-medium text-[#64748B]">
            <span className="truncate">
              {sideTab === "antrean"
                ? role === "pemda" && scopeNames.length > 0
                  ? `Wilayah: ${scopeNames.length} kab/kota`
                  : "Klik gunung di peta untuk pantau CCTV (MAGMA PVMBG)"
                : `${data.volcanoes.length} gunung api dipantau MAGMA PVMBG`}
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
      )}

      {/* 4. Slide-Over Drawer Detail Kecamatan (tidak tumpang tindih dengan VolcanoDrawer) */}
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

      {/* 5. Slide-Over Drawer Gunung Api + Live CCTV (saat klik ikon gunung api atau tombol CCTV) */}
      {selectedVolcano && !selected && (
        <>
          <div className="fixed inset-0 z-[55] bg-black/20 no-print" onClick={() => setSelectedVolcanoCode(null)} />
          <VolcanoDrawer
            key={selectedVolcano.code}
            volcano={selectedVolcano}
            activeLembar={
              volcanoActiveLembar
                ? { id: volcanoActiveLembar.id, kecCount: lembarStats.get(volcanoActiveLembar.id)?.total ?? 0 }
                : null
            }
            onFocusLembar={(id) => {
              setLembarFilter(id);
              setSideTab("antrean");
              setPanelOpen(true);
            }}
            onClose={() => setSelectedVolcanoCode(null)}
          />
        </>
      )}

      {ringkasanId && details[ringkasanId] && (
        <RingkasanModal detail={details[ringkasanId]} onClose={() => setRingkasanId(null)} />
      )}
    </div>
  );
}
