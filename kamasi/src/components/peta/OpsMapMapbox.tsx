"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { ChevronDown, ChevronUp, Crosshair, Globe2, Info, Maximize2, Minimize2 } from "lucide-react";
import type { KecPoint, Stage } from "@/lib/ops/queue";
import { NO_TIER_COLOR, PROGRESS_COLOR, STAGES, STAGE_INDEX, TIER_VISUAL } from "@/components/ui/tokens";
import { STATUS_COLOR, type StatusName } from "@/lib/siagaops/status";
import type { Tier } from "@/lib/siagaops/score";
import {
  applyBasemapTheme,
  getMapboxConfig,
  getMapboxStyleForMode,
  type BasemapMode,
} from "@/components/map/basemap";
import BasemapToggle from "@/components/map/BasemapToggle";
import { buildVolcanoMarkerEl, volcanoZIndex } from "@/components/map/volcanoIcon";
import { shortKabName } from "@/components/ui/roles";

export interface MapVolcano {
  code: string;
  name: string;
  lat: number;
  lon: number;
  status: StatusName;
  /** Tanggal status berlaku menurut MAGMA */
  status_since?: string | null;
}

/** "11 Des 2026" dari tanggal status MAGMA; teks asli dipakai bila formatnya tidak dikenali */
function fmtSejak(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00+07:00` : raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
}

export interface OpsMapProps {
  points: KecPoint[];
  volcanoes: MapVolcano[];
  selectedKey: string | null;
  onSelect: (itemKey: string) => void;
  /** Dipanggil saat petugas klik ikon gunung api di peta untuk membuka pantauan CCTV & VAR */
  onSelectVolcano?: (volcanoCode: string) => void;
  /** Bila filter/pencarian aktif, hanya titik dengan itemKey di himpunan ini yang disorot penuh */
  matchedKeys?: Set<string> | null;
  /** ID lembar yang sedang difilter (atau null untuk semua lembar) agar kamera otomatis fokus ke wilayah terkait */
  focusKey?: string | null;
  /** Tampilkan tombol cepat kembali ke tampilan penuh Nusantara */
  showNationalReset?: boolean;
  /** Lebar panel mengambang di sisi kanan (px) agar kamera tidak tertutup panel */
  rightInsetPx?: number;
  /** Status layar penuh dari parent */
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  heightClassName?: string;
  /** Atribusi sumber dan waktu data, ditampilkan di bawah legenda */
  atribusi?: ReactNode;
}

const INDONESIA_CENTER: [number, number] = [117.5, -2.5];
const INDONESIA_BOUNDS: [[number, number], [number, number]] = [
  [94.8, -11.3],
  [141.2, 6.2],
];

function esc(t: string): string {
  return t.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function stageText(stage: Stage | null): string {
  if (!stage) return "Tidak dalam antrean";
  const s = STAGES[STAGE_INDEX[stage]];
  return `${s.label} (${s.id})`;
}

function buildKecEl(
  p: KecPoint,
  selected: boolean,
  showPermanentLabel: boolean,
  dimmed: boolean
): HTMLDivElement {
  const d = Math.round(Math.min(36, Math.max(18, 16 + 20 * Math.sqrt(p.popTotal / 200_000))));
  const inQueue = p.tier !== null;
  const fill = inQueue ? TIER_VISUAL[p.tier!].color : NO_TIER_COLOR;
  const ring = p.overdue ? "#DC2626" : p.stage === "T3" || p.stage === "T2" ? PROGRESS_COLOR : "#FFFFFF";
  const done = p.stage === "T3";

  // JANGAN set `position` pada root element Marker agar `position: absolute` bawaan Mapbox GL tetap utuh
  const root = document.createElement("div");
  root.style.width = `${d}px`;
  root.style.height = `${d}px`;

  const inner = document.createElement("div");
  inner.style.position = "relative";
  inner.style.width = "100%";
  inner.style.height = "100%";

  const dot = document.createElement("div");
  dot.className = `siaga-kec ${p.overdue && !dimmed ? "siaga-pulse" : ""} ${selected ? "siaga-kec-selected" : ""}`;
  dot.style.width = `${d}px`;
  dot.style.height = `${d}px`;
  dot.style.background = fill;
  dot.style.borderColor = ring;
  dot.style.opacity = dimmed ? "0.22" : inQueue ? "1" : "0.52";
  if (dimmed) dot.style.transform = "scale(0.86)";
  dot.innerHTML = `${done ? '<span class="siaga-kec-check">✓</span>' : ""}${
    p.v && !dimmed ? '<span class="siaga-kec-v" title="Ada laporan terverifikasi">V</span>' : ""
  }`;
  inner.appendChild(dot);

  if (showPermanentLabel && !dimmed) {
    const label = document.createElement("span");
    label.className = "siaga-mb-label";
    label.textContent = p.kecName;
    inner.appendChild(label);
  }

  root.appendChild(inner);
  return root;
}

function buildKecPopupHtml(p: KecPoint): string {
  const kab = shortKabName(p.kabName);
  if (!p.tier) {
    return `
      <div style="min-width:150px">
        <div style="font-weight:700;color:#17365D;font-size:12.5px">${esc(p.kecName)}</div>
        <div style="font-size:11px;color:#64748B">${esc(kab)}</div>
        <div style="margin-top:4px;font-size:10.5px;color:#64748B">Di luar antrean aktif</div>
      </div>
    `;
  }
  const tv = TIER_VISUAL[p.tier];
  const flags: string[] = [];
  if (p.overdue) {
    flags.push(`<span style="background:#FEE2E2;color:#B91C1C;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px">Terlambat</span>`);
  }
  if (p.v) {
    flags.push(`<span style="background:#DBEAFE;color:#1E40AF;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px">Laporan (V)</span>`);
  }

  return `
    <div style="min-width:178px">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <span style="font-weight:800;color:#0F172A;font-size:13px">${esc(p.kecName)}</span>
        <span style="background:${tv.color};color:#fff;font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px">Prioritas ${esc(tv.label)}</span>
      </div>
      <div style="font-size:11px;color:#64748B;margin-top:1px">${esc(kab)}</div>
      <div style="margin-top:6px;padding-top:6px;border-top:1px solid #F1F5F9;display:flex;flex-wrap:wrap;align-items:center;gap:4px">
        <span style="font-size:11px;font-weight:600;color:#334155">Tahap: ${esc(stageText(p.stage))}</span>
        ${flags.join("")}
      </div>
      <div style="margin-top:4px;font-size:10.5px;color:#2563A6;font-weight:600">Klik untuk buka detail & aksi</div>
    </div>
  `;
}

export default function OpsMapMapbox({
  points,
  volcanoes,
  selectedKey,
  onSelect,
  onSelectVolcano,
  matchedKeys = null,
  focusKey = null,
  showNationalReset = true,
  rightInsetPx = 0,
  isFullscreen = false,
  onToggleFullscreen,
  heightClassName = "h-[560px]",
  atribusi,
}: OpsMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const hoverPopupRef = useRef<mapboxgl.Popup | null>(null);
  const fittedRef = useRef(false);
  const lastFocusKeyRef = useRef<string | null | undefined>(undefined);
  const onSelectRef = useRef(onSelect);
  const onSelectVolcanoRef = useRef(onSelectVolcano);
  const rightInsetRef = useRef(rightInsetPx);
  const [zoom, setZoom] = useState(4.3);
  const [tileNotice, setTileNotice] = useState<string | null>(null);
  const [basemapMode, setBasemapMode] = useState<BasemapMode>("standard");
  const [legendOpen, setLegendOpen] = useState(false);
  const [showNormalVolcanoes, setShowNormalVolcanoes] = useState(true);
  const basemapModeRef = useRef<BasemapMode>("standard");
  const { token, style } = getMapboxConfig();

  const getBoundsPadding = useCallback((base: number) => {
    const isDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
    return {
      top: base + 14,
      bottom: base + 18,
      left: base,
      right: isDesktop ? rightInsetRef.current + base : base,
    };
  }, []);

  const normalVolcanoCount = useMemo(
    () => volcanoes.filter((v) => v.status === "Normal").length,
    [volcanoes]
  );

  const visibleVolcanoes = useMemo(
    () => (showNormalVolcanoes ? volcanoes : volcanoes.filter((v) => v.status !== "Normal")),
    [volcanoes, showNormalVolcanoes]
  );

  const handleBasemapChange = (nextMode: BasemapMode) => {
    if (nextMode === basemapModeRef.current) return;
    basemapModeRef.current = nextMode;
    setBasemapMode(nextMode);
    const map = mapRef.current;
    if (map) {
      map.setStyle(getMapboxStyleForMode(nextMode, style));
    }
  };

  const resetToIndonesia = () => {
    const map = mapRef.current;
    if (!map) return;
    map.fitBounds(INDONESIA_BOUNDS, { padding: getBoundsPadding(28), duration: 650 });
  };

  const fitActivePoints = useCallback(() => {
    const map = mapRef.current;
    if (!map || points.length === 0) return;
    const matched = matchedKeys
      ? points.filter((p) => p.itemKey !== null && matchedKeys.has(p.itemKey))
      : [];
    const focus = matched.length > 0 ? matched : points.filter((p) => p.tier !== null);
    const pts = focus.length > 0 ? focus : points;
    const bounds = new mapboxgl.LngLatBounds();
    for (const p of pts) bounds.extend([p.lon, p.lat]);
    map.resize();
    map.fitBounds(bounds, {
      padding: getBoundsPadding(60),
      maxZoom: 10.8,
      duration: 600,
    });
  }, [points, matchedKeys, getBoundsPadding]);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    onSelectVolcanoRef.current = onSelectVolcano;
  }, [onSelectVolcano]);

  useEffect(() => {
    rightInsetRef.current = rightInsetPx;
  }, [rightInsetPx]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current || !token) return;
    mapboxgl.accessToken = token;

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style,
      center: INDONESIA_CENTER,
      zoom: 4.3,
      attributionControl: true,
      fadeDuration: 150,
      collectResourceTiming: false,
    });

    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-left");

    map.on("style.load", () => {
      applyBasemapTheme(map, basemapModeRef.current);
    });

    map.on("error", (ev) => {
      const msg = String((ev as { error?: { message?: string } })?.error?.message || "");
      const status = (ev as { error?: { status?: number } })?.error?.status;
      if (status === 401 || status === 403) {
        setTileNotice("Token atau izin style Mapbox ditolak (HTTP " + status + ").");
      } else if (/failed to fetch|abort|network/i.test(msg)) {
        setTileNotice("Sebagian tile peta sempat lambat dimuat - geser atau zoom ulang bila perlu.");
      }
    });
    map.on("idle", () => setTileNotice(null));
    hoverPopupRef.current = new mapboxgl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 20,
      className: "siaga-mb-popup",
    });

    map.on("zoomend", () => setZoom(map.getZoom()));
    mapRef.current = map;

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      for (const m of markersRef.current) m.remove();
      markersRef.current = [];
      hoverPopupRef.current?.remove();
      hoverPopupRef.current = null;
      fittedRef.current = false;
      lastFocusKeyRef.current = undefined;
      map.remove();
      mapRef.current = null;
    };
  }, [token, style]);

  useEffect(() => {
    const map = mapRef.current;
    const popup = hoverPopupRef.current;
    if (!map) return;

    for (const m of markersRef.current) m.remove();
    markersRef.current = [];

    // 1. Marker gunung api (Normal lebih kalem agar gunung aktif & titik prioritas menonjol)
    for (const v of visibleVolcanoes) {
      const el = buildVolcanoMarkerEl(v.status, {
        interactive: true,
        title: `G. ${v.name} - ${v.status}`,
      });
      if (v.status === "Normal") {
        el.style.opacity = "0.72";
      }
      const badgeColor = STATUS_COLOR[v.status];
      const sejak = fmtSejak(v.status_since);
      el.addEventListener("mouseenter", () => {
        popup
          ?.setLngLat([v.lon, v.lat])
          .setHTML(
            `<div style="min-width:140px">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <b style="color:#0F172A">G. ${esc(v.name)}</b>
                <span style="background:${badgeColor};color:#fff;font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px">${esc(v.status)}</span>
              </div>
              <div style="margin-top:3px;font-size:10.5px;color:#64748B">${sejak ? `Sejak ${esc(sejak)} | ` : ""}MAGMA Indonesia, PVMBG</div>
              <div style="margin-top:2px;font-size:10.5px;color:#2563A6;font-weight:600">Klik untuk pantau CCTV & VAR</div>
            </div>`
          )
          .addTo(map);
      });
      el.addEventListener("mouseleave", () => popup?.remove());
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        popup?.remove();
        const isDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
        map.easeTo({
          center: [v.lon, v.lat],
          zoom: Math.max(map.getZoom(), 9.2),
          padding: { top: 0, bottom: 0, left: 0, right: isDesktop ? Math.max(rightInsetRef.current, 420) : 0 },
          duration: 600,
        });
        onSelectVolcanoRef.current?.(v.code);
      });

      const marker = new mapboxgl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([v.lon, v.lat])
        .addTo(map);
      marker.getElement().style.zIndex = volcanoZIndex(v.status);
      markersRef.current.push(marker);
    }

    // 2. Titik kecamatan (urut: non-antrean -> diredupkan -> aktif -> terpilih)
    const isMatched = (p: KecPoint) => {
      if (!matchedKeys) return p.tier !== null;
      return p.itemKey !== null && matchedKeys.has(p.itemKey);
    };
    const ordered = [...points].sort((a, b) => Number(isMatched(a)) - Number(isMatched(b)));

    for (const p of ordered) {
      const selected = p.itemKey !== null && p.itemKey === selectedKey;
      const dimmed = !selected && matchedKeys !== null && (!p.itemKey || !matchedKeys.has(p.itemKey));
      const permanentLabel =
        p.tier !== null && !dimmed && (selected || zoom >= 9.6 || (zoom >= 7.8 && p.tier === "tinggi"));
      const el = buildKecEl(p, selected, permanentLabel, dimmed);

      el.addEventListener("mouseenter", () => {
        popup?.setLngLat([p.lon, p.lat]).setHTML(buildKecPopupHtml(p)).addTo(map);
      });
      el.addEventListener("mouseleave", () => popup?.remove());

      if (p.itemKey) {
        const key = p.itemKey;
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          popup?.remove();
          onSelectRef.current(key);
        });
      }

      const marker = new mapboxgl.Marker({ element: el, anchor: "center" })
        .setLngLat([p.lon, p.lat])
        .addTo(map);
      marker.getElement().style.zIndex = selected ? "28" : !dimmed && p.tier ? "18" : "2";
      markersRef.current.push(marker);
    }

    // 3. Bingkai awal atau saat filter kejadian berubah
    const shouldRefit = !fittedRef.current || lastFocusKeyRef.current !== focusKey;
    if (shouldRefit && points.length > 0) {
      const focus = points.filter((p) => p.tier !== null);
      const pts = focus.length > 0 ? focus : points;
      const bounds = new mapboxgl.LngLatBounds();
      for (const p of pts) bounds.extend([p.lon, p.lat]);
      map.resize();
      const firstLoad = !fittedRef.current;
      map.fitBounds(bounds, {
        padding: getBoundsPadding(focusKey ? 68 : 48),
        maxZoom: focusKey ? 10.8 : 10.5,
        duration: firstLoad ? 0 : 650,
      });
      fittedRef.current = true;
      lastFocusKeyRef.current = focusKey;
      if (firstLoad) setZoom(map.getZoom());
    }
  }, [points, visibleVolcanoes, selectedKey, matchedKeys, zoom, focusKey, getBoundsPadding]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedKey) return;
    const p = points.find((x) => x.itemKey === selectedKey);
    if (p) {
      const isDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
      map.easeTo({
        center: [p.lon, p.lat],
        zoom: Math.max(map.getZoom(), 9.5),
        padding: { top: 0, bottom: 0, left: 0, right: isDesktop ? Math.max(rightInsetRef.current, 420) : 0 },
        duration: 500,
      });
    }
  }, [selectedKey, points]);

  if (!token) {
    return (
      <div
        className={`flex w-full items-center justify-center rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F7F9FC] p-6 text-center text-sm text-[#475569] ${heightClassName}`}
      >
        Token Mapbox (<code>NEXT_PUBLIC_MAPBOX_TOKEN</code>) belum diisi di <code>.env.local</code>.
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClassName}`}>
      <div
        ref={containerRef}
        className="siaga-mapbox-map z-0 h-full w-full overflow-hidden rounded-[inherit]"
      />

      {/* Kontrol kiri atas: Jenis peta + Fokus wilayah + Nasional + Layar penuh (tidak tumpang tindih panel kanan) */}
      <div className="absolute top-3 left-13 z-20 flex max-w-[calc(100%-96px)] flex-wrap items-center gap-1.5">
        <BasemapToggle mode={basemapMode} onChange={handleBasemapChange} />
        <button
          type="button"
          onClick={fitActivePoints}
          title="Pusatkan peta ke wilayah terdampak"
          className="inline-flex h-[34px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white/95 px-2.5 text-xs font-semibold text-[#17365D] shadow-sm backdrop-blur-xs transition hover:border-[#2563A6] hover:bg-[#EAF3FA]"
        >
          <Crosshair className="h-3.5 w-3.5 text-[#2563A6]" />
          <span className="hidden sm:inline">Fokus aktif</span>
        </button>
        {showNationalReset && (
          <button
            type="button"
            onClick={resetToIndonesia}
            title="Tampilkan seluruh Indonesia"
            className="inline-flex h-[34px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white/95 px-2.5 text-xs font-semibold text-[#17365D] shadow-sm backdrop-blur-xs transition hover:border-[#2563A6] hover:bg-[#EAF3FA]"
          >
            <Globe2 className="h-3.5 w-3.5 text-[#2563A6]" />
            <span className="hidden sm:inline">Indonesia</span>
          </button>
        )}
        {onToggleFullscreen && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? "Keluar layar penuh (Esc)" : "Perbesar peta layar penuh"}
            className="inline-flex h-[34px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white/95 px-2.5 text-xs font-semibold text-[#17365D] shadow-sm backdrop-blur-xs transition hover:border-[#2563A6] hover:bg-[#EAF3FA]"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5 text-[#2563A6]" /> : <Maximize2 className="h-3.5 w-3.5 text-[#2563A6]" />}
            <span className="hidden md:inline">{isFullscreen ? "Keluar" : "Layar penuh"}</span>
          </button>
        )}
      </div>

      {tileNotice && (
        <div className="pointer-events-none absolute top-14 left-13 z-20 rounded-lg border border-amber-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-amber-800 shadow-xs">
          {tileNotice}
        </div>
      )}

      {/* Kiri bawah: Legenda ringkas & popover detail (tidak menutupi peta) */}
      <div className="absolute bottom-3 left-3 z-20 flex flex-col items-start gap-2">
        {legendOpen && (
          <div className="w-[272px] rounded-xl border border-[#E2E8F0] bg-white/98 p-3.5 text-xs shadow-lg backdrop-blur-xs">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Lingkaran: Prioritas Wilayah
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {(["tinggi", "sedang", "rendah"] as Tier[]).map((tier) => (
                  <span key={tier} className="flex items-center gap-1.5 font-semibold text-[#334155]">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: TIER_VISUAL[tier].color }} />
                    {TIER_VISUAL[tier].label}
                  </span>
                ))}
              </div>
              <div className="mt-2 space-y-1.5 border-t border-[#F1F5F9] pt-2 text-[11px] text-[#475569]">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 shrink-0 rounded-full border-2 border-[#DC2626] bg-white" />
                  <span>Cincin merah: lewat batas waktu (terlambat)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[#0F8A5F] text-[9px] font-bold text-white">
                    ✓
                  </span>
                  <span>Centang hijau: tindak lanjut selesai (T3)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-[9px] font-bold text-white">
                    V
                  </span>
                  <span>Lencana V: ada laporan terverifikasi</span>
                </div>
              </div>
            </div>

            <div className="mt-3 border-t border-[#E2E8F0] pt-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Segitiga: Status Gunung Api
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {(["Awas", "Siaga", "Waspada", "Normal"] as const).map((st) => (
                  <span key={st} className="flex items-center gap-1.5 font-semibold text-[#334155]">
                    <svg width="12" height="11" viewBox="0 0 12 11" aria-hidden="true">
                      <path d="M1 10 L5 2 L6 3 L7 2 L11 10 Z" fill={STATUS_COLOR[st]} />
                    </svg>
                    {st}
                  </span>
                ))}
              </div>
            </div>

            {normalVolcanoCount > 0 && (
              <div className="mt-3 border-t border-[#E2E8F0] pt-2.5">
                <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-[#334155] select-none">
                  <input
                    type="checkbox"
                    checked={showNormalVolcanoes}
                    onChange={(e) => setShowNormalVolcanoes(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#17365D]"
                  />
                  <span>Tampilkan gunung Normal ({normalVolcanoCount})</span>
                </label>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-[#334155] shadow-sm backdrop-blur-xs">
          <div className="hidden items-center gap-2.5 sm:flex">
            {(["tinggi", "sedang", "rendah"] as Tier[]).map((tier) => (
              <span key={tier} className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: TIER_VISUAL[tier].color }} />
                {TIER_VISUAL[tier].label}
              </span>
            ))}
          </div>
          <span className="hidden h-3.5 w-px bg-[#E2E8F0] sm:inline-block" />
          <button
            type="button"
            onClick={() => setLegendOpen((o) => !o)}
            className="inline-flex items-center gap-1 font-bold text-[#17365D] transition hover:text-[#2563A6]"
          >
            <Info className="h-3.5 w-3.5 text-[#2563A6]" />
            <span>Legenda</span>
            {legendOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
        {atribusi}
      </div>
    </div>
  );
}
