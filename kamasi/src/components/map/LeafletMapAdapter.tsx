"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { GeohazardMapProps } from "@/components/map/types";

function volcanoColor(level: number): string {
  switch (level) {
    case 4:
      return "#dc2626"; // Level IV Awas
    case 3:
      return "#ea580c"; // Level III Siaga
    case 2:
      return "#d45d18"; // Level II Waspada (Volcanic Ember)
    default:
      return "#16a34a"; // Level I Normal
  }
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export default function LeafletMapAdapter({
  center = [-0.68, 100.55],
  zoom = 8,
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
  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const wmsLayerRef = useRef<L.TileLayer.WMS | null>(null);
  const pickedLayerRef = useRef<L.LayerGroup | null>(null);
  const onPickRef = useRef(onCoordinatePick);
  const initialCenterRef = useRef(center);
  const initialZoomRef = useRef(zoom);
  const [centerLat, centerLng] = center;

  useEffect(() => {
    onPickRef.current = onCoordinatePick;
  }, [onCoordinatePick]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: initialCenterRef.current,
      zoom: initialZoomRef.current,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    markerLayerRef.current = L.layerGroup().addTo(map);
    pickedLayerRef.current = L.layerGroup().addTo(map);

    map.on("click", (ev: L.LeafletMouseEvent) => {
      if (onPickRef.current) {
        onPickRef.current(Number(ev.latlng.lat.toFixed(5)), Number(ev.latlng.lng.toFixed(5)));
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
      pickedLayerRef.current = null;
      wmsLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.setView([centerLat, centerLng], zoom, { animate: true });
    }
  }, [centerLat, centerLng, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (wmsLayerRef.current) {
      map.removeLayer(wmsLayerRef.current);
      wmsLayerRef.current = null;
    }

    if (showWmsLayer && wmsLayers) {
      const wms = L.tileLayer.wms("/api/proxy/wms", {
        layers: wmsLayers,
        format: "image/png",
        transparent: true,
        version: "1.1.1",
        tiled: true,
        opacity: 0.65,
      } as L.WMSOptions & { tiled: boolean });
      wms.addTo(map);
      wmsLayerRef.current = wms;
    }
  }, [showWmsLayer, wmsLayers]);

  useEffect(() => {
    const group = markerLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (showVolcanoes) {
      for (const v of volcanoes) {
        const isSumbar = ["MAR", "TAL", "TAN", "KER"].includes(v.code);
        const color = volcanoColor(v.statusLevel);

        if (isSumbar) {
          L.circleMarker([v.lat, v.lon], {
            radius: 17,
            color: color,
            weight: 1.5,
            opacity: 0.45,
            fillColor: color,
            fillOpacity: 0.2,
            interactive: false,
          }).addTo(group);
        }

        const marker = L.circleMarker([v.lat, v.lon], {
          radius: isSumbar ? 8 : 5,
          color: "#ffffff",
          weight: isSumbar ? 2.5 : 1.5,
          fillColor: color,
          fillOpacity: 0.96,
        });

        if (isSumbar) {
          marker.bindTooltip(escapeHtml(v.name), {
            permanent: true,
            direction: "right",
            offset: [10, 0],
            className:
              "!bg-white/92 !border !border-[#E6E4DF] !rounded-md !px-1.5 !py-0.5 !shadow-sm !text-[#141417] !font-semibold !text-[11px]",
          });
        }

        const rek = v.rekomendasi
          ? `<p style="margin-top:6px;font-size:11px;color:#3f3f46;line-height:1.45">${escapeHtml(
              v.rekomendasi.slice(0, 220)
            )}${v.rekomendasi.length > 220 ? "..." : ""}</p>`
          : "";

        marker.bindPopup(`
          <div style="min-width:230px;font-family:sans-serif">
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
        marker.addTo(group);
      }
    }

    if (showQuakes) {
      for (const q of quakes) {
        if (q.lat === null || q.lon === null) continue;
        const color = q.berpotensiTsunami ? "#dc2626" : "#d97706";
        const marker = L.circleMarker([q.lat, q.lon], {
          radius: 6,
          color: "#ffffff",
          weight: 1.5,
          fillColor: color,
          fillOpacity: 0.9,
        });
        marker.bindPopup(`
          <div style="min-width:210px;font-family:sans-serif">
            <div style="font-weight:700;font-size:12px;color:#c85312">Kajian Gempa (MAGMA)</div>
            <div style="font-size:11px;margin-top:3px;color:#141417">${escapeHtml(q.judul)}</div>
            <div style="font-size:11px;color:#52525b;margin-top:4px">
              M ${q.magnitude ?? "-"} • Kedalaman ${q.kedalamanKm ?? "-"} km
            </div>
            <div style="font-size:10px;color:#71717a;margin-top:4px">Peringatan tsunami resmi hanya dari BMKG.</div>
          </div>
        `);
        marker.addTo(group);
      }
    }

    if (showGroundMovements) {
      for (const gm of groundMovements) {
        if (gm.lat === null || gm.lon === null) continue;
        const marker = L.circleMarker([gm.lat, gm.lon], {
          radius: 6,
          color: "#ffffff",
          weight: 1.5,
          fillColor: "#b45309",
          fillOpacity: 0.9,
        });
        marker.bindPopup(`
          <div style="min-width:200px;font-family:sans-serif">
            <div style="font-weight:700;font-size:12px;color:#b45309">Gerakan Tanah (MAGMA)</div>
            <div style="font-size:11px;margin-top:3px;color:#141417">${escapeHtml(gm.judul)}</div>
            <div style="font-size:10px;color:#71717a;margin-top:4px">${escapeHtml(gm.localDatetime || "-")}</div>
          </div>
        `);
        marker.addTo(group);
      }
    }
  }, [volcanoes, quakes, groundMovements, showVolcanoes, showQuakes, showGroundMovements]);

  useEffect(() => {
    const group = pickedLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!selectedCoord) return;

    const pin = L.circleMarker([selectedCoord.lat, selectedCoord.lng], {
      radius: 10,
      color: "#c85312",
      weight: 2.5,
      fillColor: "#e86c24",
      fillOpacity: 0.35,
    });
    pin.bindPopup(
      `<div style="font-family:sans-serif;font-size:12px;color:#141417"><b>Titik Analisis Zona</b><br/>${selectedCoord.lat}, ${selectedCoord.lng}</div>`
    );
    pin.addTo(group);
  }, [selectedCoord]);

  return (
    <div
      ref={containerRef}
      className={`siaga-light-map w-full ${heightClassName} rounded-2xl border border-[#E6E4DF] z-0`}
    />
  );
}
