"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { KecPoint } from "@/lib/ops/queue";
import { NO_TIER_COLOR, PROGRESS_COLOR, TIER_VISUAL } from "@/components/ui/tokens";
import { STATUS_COLOR, type StatusName } from "@/lib/siagaops/status";

export interface MapVolcano {
  code: string;
  name: string;
  lat: number;
  lon: number;
  status: StatusName;
}

export interface OpsMapProps {
  points: KecPoint[];
  volcanoes: MapVolcano[];
  selectedKey: string | null;
  onSelect: (itemKey: string) => void;
  heightClassName?: string;
}

function esc(t: string): string {
  return t.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function kecIcon(p: KecPoint, selected: boolean): L.DivIcon {
  const d = Math.round(Math.min(40, Math.max(18, 16 + 22 * Math.sqrt(p.popTotal / 200_000))));
  const inQueue = p.tier !== null;
  const fill = inQueue ? TIER_VISUAL[p.tier!].color : NO_TIER_COLOR;
  const ring = p.overdue ? "#DC2626" : p.stage === "T3" || p.stage === "T2" ? PROGRESS_COLOR : "#FFFFFF";
  const done = p.stage === "T3";
  const html = `
    <div class="siaga-kec ${p.overdue ? "siaga-pulse" : ""} ${selected ? "siaga-kec-selected" : ""}"
         style="width:${d}px;height:${d}px;background:${fill};border-color:${ring};opacity:${inQueue ? 1 : 0.55}">
      ${done ? '<span class="siaga-kec-check">✓</span>' : ""}
      ${p.v ? '<span class="siaga-kec-v" title="Ada laporan terverifikasi">V</span>' : ""}
    </div>`;
  return L.divIcon({ html, className: "siaga-divicon", iconSize: [d, d], iconAnchor: [d / 2, d / 2] });
}

function volcanoIcon(v: MapVolcano): L.DivIcon {
  const c = STATUS_COLOR[v.status];
  const html = `
    <svg width="30" height="26" viewBox="0 0 30 26" aria-hidden="true">
      <path d="M15 2 L28 24 L2 24 Z" fill="${c}" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>
    </svg>`;
  return L.divIcon({ html, className: "siaga-divicon", iconSize: [30, 26], iconAnchor: [15, 20] });
}

export default function OpsMapLeaflet({ points, volcanoes, selectedKey, onSelect, heightClassName = "h-[560px]" }: OpsMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const fittedRef = useRef(false);
  const onSelectRef = useRef(onSelect);
  const [zoom, setZoom] = useState(9);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { center: [-0.6, 100.4], zoom: 9, zoomControl: true, zoomSnap: 0.5 });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 16,
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    map.on("zoomend", () => setZoom(map.getZoom()));
    // Ukuran kontainer baru final setelah tata letak; tanpa ini fitBounds memakai ukuran lama
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(containerRef.current);
    return () => {
      ro.disconnect();
      fittedRef.current = false;
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;
    group.clearLayers();

    for (const v of volcanoes) {
      L.marker([v.lat, v.lon], { icon: volcanoIcon(v), zIndexOffset: 500 })
        .bindTooltip(`<b>G. ${esc(v.name)}</b> · ${esc(v.status)}`, { direction: "top", offset: [0, -14], className: "siaga-tip" })
        .addTo(group);
    }

    // Titik di luar antrean digambar dulu agar tertimpa titik antrean
    const ordered = [...points].sort((a, b) => Number(a.tier !== null) - Number(b.tier !== null));
    for (const p of ordered) {
      const selected = p.itemKey !== null && p.itemKey === selectedKey;
      const m = L.marker([p.lat, p.lon], { icon: kecIcon(p, selected), zIndexOffset: selected ? 2000 : p.tier ? 1000 : 0 });
      // Saat peta jauh, label tetap hanya untuk Tinggi & titik terpilih agar tidak bertumpuk; lainnya muncul saat disorot
      const permanentLabel = p.tier !== null && (zoom >= 11 || p.tier === "tinggi" || selected);
      m.bindTooltip(esc(p.kecName), {
        permanent: permanentLabel,
        direction: "bottom",
        offset: [0, 10],
        className: "siaga-label",
      });
      if (p.itemKey) {
        const key = p.itemKey;
        m.on("click", () => onSelectRef.current(key));
      }
      m.addTo(group);
    }

    if (!fittedRef.current && points.length > 0) {
      const focus = points.filter((p) => p.tier !== null);
      const pts = (focus.length > 0 ? focus : points).map((p) => [p.lat, p.lon] as [number, number]);
      map.invalidateSize();
      map.fitBounds(L.latLngBounds(pts).pad(0.15), { maxZoom: 11 });
      fittedRef.current = true;
    }
  }, [points, volcanoes, selectedKey, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedKey) return;
    const p = points.find((x) => x.itemKey === selectedKey);
    if (p) map.panTo([p.lat, p.lon], { animate: true });
  }, [selectedKey, points]);

  return <div ref={containerRef} className={`siaga-light-map z-0 w-full rounded-2xl border border-[#E6E4DF] ${heightClassName}`} />;
}
