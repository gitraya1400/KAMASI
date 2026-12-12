"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { ZoneLevel } from "@/lib/ops/zona";
import { ZONE_VISUAL } from "@/components/penugasan/visual";

export interface TugasMapProps {
  /** titik tugas; null = belum dipilih */
  point: { lat: number; lon: number } | null;
  /** pusat awal bila titik belum ada (mis. pusat kecamatan) */
  center: { lat: number; lon: number };
  volcano?: { lat: number; lon: number; name: string } | null;
  radiusKm?: number | null;
  zone?: ZoneLevel | null;
  /** bila ada, klik peta memindahkan titik */
  onPick?: (lat: number, lon: number) => void;
  heightClassName?: string;
}

function pinIcon(color: string): L.DivIcon {
  const html = `
    <svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true">
      <path d="M15 1C7.3 1 1 7.2 1 14.9 1 25.3 15 39 15 39s14-13.7 14-24.1C29 7.2 22.7 1 15 1z" fill="${color}" stroke="#fff" stroke-width="2.5"/>
      <circle cx="15" cy="15" r="5.5" fill="#fff"/>
    </svg>`;
  return L.divIcon({ html, className: "siaga-divicon", iconSize: [30, 40], iconAnchor: [15, 38] });
}

const VOLCANO_ICON = L.divIcon({
  html: `<svg width="28" height="24" viewBox="0 0 30 26" aria-hidden="true"><path d="M15 2 L28 24 L2 24 Z" fill="#D45D18" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/></svg>`,
  className: "siaga-divicon",
  iconSize: [28, 24],
  iconAnchor: [14, 18],
});

/** Peta kecil tugas: lingkaran merah = radius larangan dari teks resmi, pin = titik tugas (warna = hasil cek zona). */
export default function TugasMap({ point, center, volcano, radiusKm, zone, onPick, heightClassName = "h-64" }: TugasMapProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const onPickRef = useRef(onPick);
  const fitKeyRef = useRef<string>("");

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    if (!boxRef.current || mapRef.current) return;
    const map = L.map(boxRef.current, { center: [center.lat, center.lon], zoom: 12, zoomSnap: 0.5, attributionControl: true });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "&copy; OpenStreetMap", maxZoom: 17 }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    map.on("click", (e: L.LeafletMouseEvent) => onPickRef.current?.(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5))));
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(boxRef.current);
    return () => {
      ro.disconnect();
      fitKeyRef.current = "";
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
    // Peta dibuat sekali; pusat berikutnya ditangani efek di bawah
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const g = layerRef.current;
    if (!map || !g) return;
    g.clearLayers();

    if (volcano) {
      if (radiusKm) {
        L.circle([volcano.lat, volcano.lon], {
          radius: radiusKm * 1000,
          color: "#DC2626",
          weight: 2,
          dashArray: "6 4",
          fillColor: "#DC2626",
          fillOpacity: 0.14,
          interactive: false,
        }).addTo(g);
      }
      L.marker([volcano.lat, volcano.lon], { icon: VOLCANO_ICON, interactive: false, zIndexOffset: 500 }).addTo(g);
    }
    if (point) {
      const color = zone ? ZONE_VISUAL[zone].color : "#141417";
      L.marker([point.lat, point.lon], { icon: pinIcon(color), zIndexOffset: 1000, interactive: false }).addTo(g);
    }

    // Bingkai ulang hanya saat pusat atau gunung berganti, bukan tiap klik
    const key = `${center.lat},${center.lon}|${volcano?.lat ?? ""},${radiusKm ?? ""}`;
    if (fitKeyRef.current !== key) {
      fitKeyRef.current = key;
      const pts: L.LatLngExpression[] = [[center.lat, center.lon]];
      if (point) pts.push([point.lat, point.lon]);
      let bounds = L.latLngBounds(pts);
      if (volcano && radiusKm) bounds = bounds.extend(L.latLng(volcano.lat, volcano.lon).toBounds(radiusKm * 2000));
      map.invalidateSize();
      map.fitBounds(bounds.pad(0.25), { maxZoom: 14 });
    }
  }, [point, center.lat, center.lon, volcano, radiusKm, zone]);

  return <div ref={boxRef} className={`${heightClassName} w-full ${onPick ? "cursor-crosshair" : ""}`} />;
}
