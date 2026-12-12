"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, CheckCheck, Eye, FlaskConical, Loader2, Printer, RefreshCw, RotateCcw } from "lucide-react";
import { usePipelineStream } from "@/hooks/usePipelineStream";
import type { Tier } from "@/lib/siagaops/score";
import { STATUS_COLOR, statusTextFromLevel } from "@/lib/siagaops/status";
import { KpiTile, SimChip } from "@/components/ui/bits";
import { HAZARD_VISUAL, TIER_VISUAL, fmtDur } from "@/components/ui/tokens";
import QueueList from "@/components/peta/QueueList";
import LembarDrawer from "@/components/peta/LembarDrawer";
import RingkasanModal from "@/components/peta/RingkasanModal";
import type { LembarDetail, PetaData } from "@/components/peta/types";

const OpsMap = dynamic(() => import("@/components/peta/OpsMapLeaflet"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[420px] items-center justify-center rounded-2xl border border-[#E6E4DF] bg-[#EEF1F4]">
      <Loader2 className="h-6 w-6 animate-spin text-[#A1A1AA]" />
    </div>
  ),
});

type Filter = Tier | "terlambat" | "selesai" | "v" | null;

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

export default function PetaView({ role }: { role: "esdm" | "pemda" }) {
  const [data, setData] = useState<PetaData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>(null);
  const [lembarFilter, setLembarFilter] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, LembarDetail>>({});
  const [ringkasanId, setRingkasanId] = useState<string | null>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const loadingRef = useRef(false);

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
    if (!data) return [];
    return data.items.filter((i) => {
      if (lembarFilter && i.lembarId !== lembarFilter) return false;
      if (filter === "terlambat") return i.overdue;
      if (filter === "selesai") return i.stage === "T3";
      if (filter === "v") return i.v;
      if (filter) return i.tier === filter;
      return true;
    });
  }, [data, filter, lembarFilter]);

  const visiblePoints = useMemo(() => {
    if (!data) return [];
    if (!lembarFilter) return data.points;
    const keys = new Set(data.items.filter((i) => i.lembarId === lembarFilter).map((i) => i.kecCode));
    return data.points.map((p) => (keys.has(p.kecCode) ? p : { ...p, tier: null, stage: null, overdue: false, v: false, itemKey: null }));
  }, [data, lembarFilter]);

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
      await load();
    } finally {
      setDemoBusy(false);
      setDemoOpen(false);
    }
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

  const t = data.totals;
  const toggle = (f: Filter) => setFilter((cur) => (cur === f ? null : f));

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6">
      {/* Lembar aktif */}
      <div className="flex flex-wrap items-center gap-2">
        {data.lembar.length === 0 && <span className="text-sm font-semibold text-[#71717A]">Belum ada rekomendasi aktif</span>}
        {data.lembar.map((l) => {
          const hz = HAZARD_VISUAL[l.hazardType];
          const status = l.hazardType === "VOLCANO" ? statusTextFromLevel(l.statusLevel) : null;
          const color = status ? STATUS_COLOR[status] : hz.color;
          const active = lembarFilter === l.id;
          const mins = (new Date(data.generatedAt).getTime() - new Date(l.t0).getTime()) / 60_000;
          return (
            <div
              key={l.id}
              className="flex items-center overflow-hidden rounded-xl border-2 bg-white transition"
              style={{ borderColor: active ? color : "#E6E4DF" }}
            >
              <button type="button" onClick={() => setLembarFilter(active ? null : l.id)} className="flex items-center gap-2 px-3 py-1.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg text-white" style={{ backgroundColor: color }}>
                  <hz.icon className="h-4 w-4" />
                </span>
                <span className="text-left leading-tight">
                  <span className="block max-w-[220px] truncate text-sm font-bold text-[#141417]">{l.title.replace(/^\[SIMULASI\]\s*/, "")}</span>
                  <span className="block text-xs font-semibold" style={{ color }}>
                    {status ?? l.statusLabel} · {fmtDur(mins)}
                  </span>
                </span>
                {l.isSimulation && <SimChip />}
              </button>
              <button
                type="button"
                onClick={() => void openRingkasan(l.id)}
                title="Ringkasan 1 halaman"
                className="self-stretch border-l border-[#F1EFEA] px-2.5 text-[#71717A] hover:bg-[#FAF9F7] hover:text-[#141417]"
              >
                <Printer className="h-4 w-4" />
              </button>
            </div>
          );
        })}

        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => void load()} className="rounded-xl border border-[#E6E4DF] bg-white p-2 text-[#71717A] hover:text-[#141417]" title="Muat ulang">
            <RefreshCw className="h-4 w-4" />
          </button>
          {role === "esdm" && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setDemoOpen((o) => !o)}
                className="flex items-center gap-1.5 rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-bold text-amber-800"
              >
                {demoBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FlaskConical className="h-4 w-4" />}
                Demo
              </button>
              {demoOpen && (
                <div className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-[#E6E4DF] bg-white p-2 shadow-xl">
                  <div className="px-2 pb-1 pt-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-700">Simulasi kejadian</div>
                  {[
                    { code: "MAR", name: "G. Marapi", level: 3 },
                    { code: "TAL", name: "G. Talang", level: 2 },
                    { code: "KER", name: "G. Kerinci", level: 3 },
                  ].map((v) => (
                    <button
                      key={v.code}
                      type="button"
                      disabled={demoBusy}
                      onClick={() => void simulate(v.code, v.level)}
                      className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-sm font-semibold hover:bg-[#FAF9F7]"
                    >
                      {v.name}
                      <span className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ backgroundColor: STATUS_COLOR[statusTextFromLevel(v.level)] }}>
                        {statusTextFromLevel(v.level)}
                      </span>
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={demoBusy}
                    onClick={() => void resetDemo()}
                    className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-[#F1EFEA] px-2 py-2 text-sm font-semibold text-[#52525B] hover:bg-[#FAF9F7]"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Ulang skenario
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Angka kunci */}
      <div className="mt-3 flex flex-wrap gap-2">
        {(["tinggi", "sedang", "rendah"] as Tier[]).map((tier) => (
          <KpiTile
            key={tier}
            value={t[tier]}
            label={TIER_VISUAL[tier].label}
            color={TIER_VISUAL[tier].color}
            active={filter === tier}
            onClick={() => toggle(tier)}
          />
        ))}
        <KpiTile value={t.terlambat} label="Terlambat" color="#DC2626" icon={AlertTriangle} active={filter === "terlambat"} onClick={() => toggle("terlambat")} />
        <KpiTile value={t.selesai} label="Selesai" color="#0F8A5F" icon={CheckCheck} active={filter === "selesai"} onClick={() => toggle("selesai")} />
        <KpiTile value={t.v} label="Laporan terverifikasi" color="#2563EB" icon={Eye} active={filter === "v"} onClick={() => toggle("v")} />
      </div>

      {/* Peta + antrean */}
      <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_440px]">
        <div className="relative isolate">
          <OpsMap
            points={visiblePoints}
            volcanoes={data.volcanoes}
            selectedKey={selectedKey}
            onSelect={setSelectedKey}
            heightClassName="h-[380px] lg:h-[calc(100vh-250px)] lg:min-h-[520px]"
          />
          <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-3 rounded-xl bg-white/92 px-3 py-2 text-xs font-bold shadow">
            {(["tinggi", "sedang", "rendah"] as Tier[]).map((tier) => (
              <span key={tier} className="flex items-center gap-1">
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: TIER_VISUAL[tier].color }} />
                {TIER_VISUAL[tier].label}
              </span>
            ))}
            <span className="flex items-center gap-1">
              <span className="h-3 w-3 rounded-full border-2 border-[#DC2626] bg-white" /> Terlambat
            </span>
            <span className="flex items-center gap-1">
              <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#2563EB] text-[8px] text-white">V</span> Terverifikasi
            </span>
          </div>
        </div>
        <div className="lg:h-[calc(100vh-250px)] lg:min-h-[520px] lg:overflow-y-auto lg:pr-1">
          <QueueList items={visibleItems} selectedKey={selectedKey} onSelect={setSelectedKey} />
        </div>
      </div>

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

      {ringkasanId && details[ringkasanId] && <RingkasanModal detail={details[ringkasanId]} onClose={() => setRingkasanId(null)} />}
    </div>
  );
}
