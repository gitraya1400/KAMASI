"use client";

import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import type { GeohazardMapProps } from "@/components/map/types";
import {
  applyBasemapTheme,
  getMapboxConfig,
  getMapboxStyleForMode,
  type BasemapMode,
} from "@/components/map/basemap";
import BasemapToggle from "@/components/map/BasemapToggle";
import { buildVolcanoMarkerEl, volcanoZIndex } from "@/components/map/volcanoIcon";
import { statusTextFromLevel } from "@/lib/siagaops/status";

function volcanoColor(level: number): string {
  switch (level) {
    case 4:
      return "#dc2626";
    case 3:
      return "#ea580c";
    case 2:
      return "#d45d18";
    default:
      return "#16a34a";
  }
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const WMS_SOURCE_ID = "siaga-magma-wms";
const WMS_LAYER_ID = "siaga-magma-wms-layer";

export default function MapboxMapAdapter({
  center = [-2.5, 117.5],
  zoom = 4.5,
  heightClassName = "h-[540px]",
  volcanoes,
  quakes = [],
  groundMovements = [],
  selectedCoord = null,
  showVolcanoes = true,
  showQuakes = true,
  showGroundMovements = true,
  showWmsLayer = false,
  wmsLayers = "",
  onCoordinatePick,
}: GeohazardMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const pickMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const onPickRef = useRef(onCoordinatePick);
  const initialCenterRef = useRef(center);
  const initialZoomRef = useRef(zoom);
  const [centerLat, centerLng] = center;
  const [basemapMode, setBasemapMode] = useState<BasemapMode>("standard");
  const basemapModeRef = useRef<BasemapMode>("standard");
  const { token, style } = getMapboxConfig();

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
    onPickRef.current = onCoordinatePick;
  }, [onCoordinatePick]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current || !token) return;
    mapboxgl.accessToken = token;

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style,
      center: [initialCenterRef.current[1], initialCenterRef.current[0]],
      zoom: initialZoomRef.current,
      attributionControl: true,
      fadeDuration: 150,
      collectResourceTiming: false,
    });
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-left");
    map.addControl(new mapboxgl.FullscreenControl(), "top-left");
    map.on("style.load", () => {
      applyBasemapTheme(map, basemapModeRef.current);
    });
    map.on("error", () => {
      /* Tangani error fetch tile jaringan sementara tanpa memicu console.error overlay */
    });

    map.on("click", (ev) => {
      onPickRef.current?.(Number(ev.lngLat.lat.toFixed(5)), Number(ev.lngLat.lng.toFixed(5)));
    });

    mapRef.current = map;
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      for (const m of markersRef.current) m.remove();
      markersRef.current = [];
      pickMarkerRef.current?.remove();
      pickMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [token, style]);

  useEffect(() => {
    mapRef.current?.easeTo({ center: [centerLng, centerLat], zoom, duration: 400 });
  }, [centerLat, centerLng, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const syncWms = () => {
      if (!map.isStyleLoaded()) return;
      if (map.getLayer(WMS_LAYER_ID)) map.removeLayer(WMS_LAYER_ID);
      if (map.getSource(WMS_SOURCE_ID)) map.removeSource(WMS_SOURCE_ID);
      if (showWmsLayer && wmsLayers) {
        map.addSource(WMS_SOURCE_ID, {
          type: "raster",
          tiles: [
            `/api/proxy/wms?service=WMS&request=GetMap&version=1.1.1&layers=${encodeURIComponent(
              wmsLayers
            )}&styles=&format=image/png&transparent=true&srs=EPSG:3857&width=256&height=256&bbox={bbox-epsg-3857}`,
          ],
          tileSize: 256,
        });
        map.addLayer({
          id: WMS_LAYER_ID,
          type: "raster",
          source: WMS_SOURCE_ID,
          paint: { "raster-opacity": 0.65 },
        });
      }
    };

    if (map.isStyleLoaded()) syncWms();
    else map.once("load", syncWms);
  }, [showWmsLayer, wmsLayers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const m of markersRef.current) m.remove();
    markersRef.current = [];

    if (showVolcanoes) {
      for (const v of volcanoes) {
        const color = volcanoColor(v.statusLevel);
        const statusName = statusTextFromLevel(v.statusLevel);
        const el = buildVolcanoMarkerEl(statusName, {
          interactive: true,
          title: `G. ${v.name} — ${statusName}`,
        });

        const rek = v.rekomendasi
          ? `<p style="margin-top:6px;font-size:11px;color:#3f3f46;line-height:1.45">${escapeHtml(
              v.rekomendasi.slice(0, 220)
            )}${v.rekomendasi.length > 220 ? "..." : ""}</p>`
          : "";

        const popup = new mapboxgl.Popup({ offset: 18 }).setHTML(`
          <div style="min-width:220px;font-family:sans-serif">
            <div style="font-weight:700;font-size:13px;color:#141417">G. ${escapeHtml(v.name)} (${escapeHtml(v.code)})</div>
            <div style="font-size:11px;color:#64646e">${escapeHtml(v.kab || "")} ${escapeHtml(v.prov || "")}</div>
            <div style="margin-top:5px;display:inline-block;padding:2px 8px;border-radius:6px;background:${color};color:#fff;font-size:11px;font-weight:600">
              ${escapeHtml(v.statusText)}
            </div>
            <div style="font-size:10px;color:#71717a;margin-top:4px">Berlaku sejak: ${escapeHtml(v.statusSince || "-")}</div>
            ${rek}
            <div style="margin-top:7px;font-size:10px;color:#71717a;border-top:1px solid #eceae4;padding-top:5px">
              Sumber: MAGMA Indonesia, PVMBG
            </div>
          </div>
        `);

        const marker = new mapboxgl.Marker({ element: el, anchor: "bottom" })
          .setLngLat([v.lon, v.lat])
          .setPopup(popup)
          .addTo(map);
        marker.getElement().style.zIndex = volcanoZIndex(statusName);
        markersRef.current.push(marker);
      }
    }

    if (showQuakes) {
      for (const q of quakes) {
        if (q.lat === null || q.lon === null) continue;
        const color = q.berpotensiTsunami ? "#dc2626" : "#d97706";
        const el = document.createElement("div");
        el.style.width = "12px";
        el.style.height = "12px";
        el.style.borderRadius = "9999px";
        el.style.background = color;
        el.style.border = "1.5px solid #ffffff";
        el.style.cursor = "pointer";
        const popup = new mapboxgl.Popup({ offset: 10 }).setHTML(`
          <div style="min-width:200px;font-family:sans-serif">
            <div style="font-weight:700;font-size:12px;color:#c85312">Kajian Gempa (MAGMA)</div>
            <div style="font-size:11px;margin-top:3px;color:#141417">${escapeHtml(q.judul)}</div>
            <div style="font-size:11px;color:#52525b;margin-top:4px">M ${q.magnitude ?? "-"} • Kedalaman ${q.kedalamanKm ?? "-"} km</div>
            <div style="font-size:10px;color:#71717a;margin-top:4px">Peringatan tsunami resmi hanya dari BMKG.</div>
          </div>
        `);
        markersRef.current.push(
          new mapboxgl.Marker({ element: el }).setLngLat([q.lon, q.lat]).setPopup(popup).addTo(map)
        );
      }
    }

    if (showGroundMovements) {
      for (const gm of groundMovements) {
        if (gm.lat === null || gm.lon === null) continue;
        const el = document.createElement("div");
        el.style.width = "12px";
        el.style.height = "12px";
        el.style.borderRadius = "9999px";
        el.style.background = "#b45309";
        el.style.border = "1.5px solid #ffffff";
        el.style.cursor = "pointer";
        const popup = new mapboxgl.Popup({ offset: 10 }).setHTML(`
          <div style="min-width:200px;font-family:sans-serif">
            <div style="font-weight:700;font-size:12px;color:#b45309">Gerakan Tanah (MAGMA)</div>
            <div style="font-size:11px;margin-top:3px;color:#141417">${escapeHtml(gm.judul)}</div>
            <div style="font-size:10px;color:#71717a;margin-top:4px">${escapeHtml(gm.localDatetime || "-")}</div>
          </div>
        `);
        markersRef.current.push(
          new mapboxgl.Marker({ element: el }).setLngLat([gm.lon, gm.lat]).setPopup(popup).addTo(map)
        );
      }
    }
  }, [volcanoes, quakes, groundMovements, showVolcanoes, showQuakes, showGroundMovements]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    pickMarkerRef.current?.remove();
    pickMarkerRef.current = null;
    if (!selectedCoord) return;

    const el = document.createElement("div");
    el.style.width = "18px";
    el.style.height = "18px";
    el.style.borderRadius = "9999px";
    el.style.background = "rgba(232,108,36,0.35)";
    el.style.border = "2.5px solid #c85312";
    pickMarkerRef.current = new mapboxgl.Marker({ element: el })
      .setLngLat([selectedCoord.lng, selectedCoord.lat])
      .addTo(map);
  }, [selectedCoord]);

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
        className="siaga-mapbox-map z-0 h-full w-full overflow-hidden rounded-2xl border border-[#E2E8F0]"
      />
      <BasemapToggle
        mode={basemapMode}
        onChange={handleBasemapChange}
        className="absolute top-3 right-3 z-20"
      />
    </div>
  );
}
