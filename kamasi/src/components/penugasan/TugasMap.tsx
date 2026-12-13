"use client";

import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import type { ZoneLevel } from "@/lib/ops/zona";
import { ZONE_VISUAL } from "@/components/penugasan/visual";
import {
  applyBasemapTheme,
  createCircleBounds,
  createCircleGeoJson,
  getMapboxConfig,
  getMapboxStyleForMode,
  type BasemapMode,
} from "@/components/map/basemap";
import BasemapToggle from "@/components/map/BasemapToggle";
import { buildVolcanoMarkerEl, volcanoZIndex } from "@/components/map/volcanoIcon";
import type { StatusName } from "@/lib/siagaops/status";

export interface TugasMapProps {
  /** titik tugas; null = belum dipilih */
  point: { lat: number; lon: number } | null;
  /** pusat awal bila titik belum ada (mis. pusat kecamatan) */
  center: { lat: number; lon: number };
  volcano?: { lat: number; lon: number; name: string; status?: StatusName } | null;
  radiusKm?: number | null;
  zone?: ZoneLevel | null;
  /** bila ada, klik peta memindahkan titik */
  onPick?: (lat: number, lon: number) => void;
  heightClassName?: string;
}

const RADIUS_SOURCE = "siaga-prohibited-radius";
const RADIUS_FILL = "siaga-prohibited-radius-fill";
const RADIUS_LINE = "siaga-prohibited-radius-line";

function buildPinEl(color: string): HTMLDivElement {
  const el = document.createElement("div");
  el.style.width = "30px";
  el.style.height = "40px";
  el.style.pointerEvents = "none";
  el.innerHTML = `
    <svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true">
      <path d="M15 1C7.3 1 1 7.2 1 14.9 1 25.3 15 39 15 39s14-13.7 14-24.1C29 7.2 22.7 1 15 1z" fill="${color}" stroke="#fff" stroke-width="2.5"/>
      <circle cx="15" cy="15" r="5.5" fill="#fff"/>
    </svg>`;
  return el;
}

/** Peta tugas Mapbox GL JS: lingkaran merah = radius larangan teks resmi, pin = titik tugas (warna = hasil cek zona). */
export default function TugasMap({
  point,
  center,
  volcano,
  radiusKm,
  zone,
  onPick,
  heightClassName = "h-64",
}: TugasMapProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const onPickRef = useRef(onPick);
  const fitKeyRef = useRef<string>("");
  const volcanoRef = useRef(volcano);
  const radiusKmRef = useRef(radiusKm);
  const [basemapMode, setBasemapMode] = useState<BasemapMode>("standard");
  const basemapModeRef = useRef<BasemapMode>("standard");
  const { token, style } = getMapboxConfig();

  useEffect(() => {
    volcanoRef.current = volcano;
    radiusKmRef.current = radiusKm;
  }, [volcano, radiusKm]);

  const syncRadiusOverlay = (map: mapboxgl.Map) => {
    if (!map.isStyleLoaded()) return;
    const v = volcanoRef.current;
    const rKm = radiusKmRef.current;
    const data =
      v && rKm
        ? { type: "FeatureCollection" as const, features: [createCircleGeoJson(v.lon, v.lat, rKm)] }
        : { type: "FeatureCollection" as const, features: [] };

    const existing = map.getSource(RADIUS_SOURCE) as mapboxgl.GeoJSONSource | undefined;
    if (existing) {
      existing.setData(data);
    } else {
      map.addSource(RADIUS_SOURCE, { type: "geojson", data });
      map.addLayer({
        id: RADIUS_FILL,
        type: "fill",
        source: RADIUS_SOURCE,
        paint: { "fill-color": "#DC2626", "fill-opacity": 0.14 },
      });
      map.addLayer({
        id: RADIUS_LINE,
        type: "line",
        source: RADIUS_SOURCE,
        paint: { "line-color": "#DC2626", "line-width": 2, "line-dasharray": [4, 3] },
      });
    }
  };

  const handleBasemapChange = (nextMode: BasemapMode) => {
    if (nextMode === basemapModeRef.current) return;
    basemapModeRef.current = nextMode;
    setBasemapMode(nextMode);
    const map = mapRef.current;
    if (map) {
      map.setStyle(getMapboxStyleForMode(nextMode, style));
    }
  };

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    if (!boxRef.current || mapRef.current || !token) return;
    mapboxgl.accessToken = token;

    const map = new mapboxgl.Map({
      container: boxRef.current,
      style,
      center: [center.lon, center.lat],
      zoom: 11.5,
      attributionControl: true,
      fadeDuration: 150,
      collectResourceTiming: false,
    });
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-left");
    map.addControl(new mapboxgl.FullscreenControl(), "top-left");
    map.on("style.load", () => {
      applyBasemapTheme(map, basemapModeRef.current);
      syncRadiusOverlay(map);
    });
    map.on("error", () => {
      /* Tangani error fetch tile jaringan sementara tanpa memicu console.error overlay */
    });

    map.on("click", (e) => {
      onPickRef.current?.(Number(e.lngLat.lat.toFixed(5)), Number(e.lngLat.lng.toFixed(5)));
    });

    mapRef.current = map;
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(boxRef.current);

    return () => {
      ro.disconnect();
      for (const m of markersRef.current) m.remove();
      markersRef.current = [];
      fitKeyRef.current = "";
      map.remove();
      mapRef.current = null;
    };
    // Peta dibuat sekali; pusat berikutnya ditangani efek di bawah
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, style]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // 1. Update markers
    for (const m of markersRef.current) m.remove();
    markersRef.current = [];

    if (volcano) {
      const vStatus: StatusName = volcano.status ?? "Siaga";
      const vm = new mapboxgl.Marker({
        element: buildVolcanoMarkerEl(vStatus, { interactive: false, title: `G. ${volcano.name}` }),
        anchor: "bottom",
      })
        .setLngLat([volcano.lon, volcano.lat])
        .addTo(map);
      vm.getElement().style.zIndex = volcanoZIndex(vStatus);
      markersRef.current.push(vm);
    }

    if (point) {
      const color = zone ? ZONE_VISUAL[zone].color : "#141417";
      const pm = new mapboxgl.Marker({ element: buildPinEl(color), anchor: "bottom" })
        .setLngLat([point.lon, point.lat])
        .addTo(map);
      pm.getElement().style.zIndex = "10";
      markersRef.current.push(pm);
    }

    // 2. Update lingkaran merah radius larangan PVMBG
    volcanoRef.current = volcano;
    radiusKmRef.current = radiusKm;
    if (map.isStyleLoaded()) {
      syncRadiusOverlay(map);
    } else {
      map.once("style.load", () => syncRadiusOverlay(map));
    }

    // 3. Bingkai ulang hanya saat pusat atau gunung berganti, bukan tiap klik
    const key = `${center.lat},${center.lon}|${volcano?.lat ?? ""},${radiusKm ?? ""}`;
    if (fitKeyRef.current !== key) {
      fitKeyRef.current = key;
      const bounds = new mapboxgl.LngLatBounds();
      bounds.extend([center.lon, center.lat]);
      if (point) bounds.extend([point.lon, point.lat]);
      if (volcano && radiusKm) {
        const [sw, ne] = createCircleBounds(volcano.lon, volcano.lat, radiusKm);
        bounds.extend(sw);
        bounds.extend(ne);
      }
      map.resize();
      map.fitBounds(bounds, { padding: 36, maxZoom: 13.5, duration: 0 });
    }
  }, [point, center.lat, center.lon, volcano, radiusKm, zone]);

  if (!token) {
    return (
      <div
        className={`flex w-full items-center justify-center bg-[#F7F9FC] p-4 text-center text-xs text-[#475569] ${heightClassName}`}
      >
        Token Mapbox (<code>NEXT_PUBLIC_MAPBOX_TOKEN</code>) belum diatur.
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClassName}`}>
      <div
        ref={boxRef}
        className={`siaga-mapbox-map h-full w-full ${onPick ? "cursor-crosshair" : ""}`}
      />
      <BasemapToggle
        mode={basemapMode}
        onChange={handleBasemapChange}
        className="absolute top-2.5 left-12 z-20"
      />
    </div>
  );
}
