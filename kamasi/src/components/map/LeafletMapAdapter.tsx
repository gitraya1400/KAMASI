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
      return "#d97706"; // Level II Waspada
    default:
      return "#059669"; // Level I Normal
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
  center = [-0.75, 100.45],
  zoom = 8,
  heightClassName = "h-[460px]",
  volcanoes,
  quakes = [],
  groundMovements = [],
  shelters = [],
  selectedCoord = null,
  showVolcanoes = true,
  showQuakes = true,
  showGroundMovements = true,
  showShelters = true,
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

  // Inisialisasi peta Leaflet sekali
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

  // Sinkronisasi viewport jika center/zoom berubah signifikan dari kontrol cepat
  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.setView([centerLat, centerLng], zoom, { animate: true });
    }
  }, [centerLat, centerLng, zoom]);

  // Sinkronisasi WMS Layer resmi PVMBG (melalui backend proxy /api/proxy/wms)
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

  // Sinkronisasi marker data geohazard
  useEffect(() => {
    const group = markerLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (showVolcanoes) {
      for (const v of volcanoes) {
        const isSumbar = ["MAR", "TAL", "TAN", "KER"].includes(v.code);
        const color = volcanoColor(v.statusLevel);
        const marker = L.circleMarker([v.lat, v.lon], {
          radius: isSumbar ? 10 : 6,
          color: "#ffffff",
          weight: isSumbar ? 2.5 : 1.5,
          fillColor: color,
          fillOpacity: 0.92,
        });
        const rek = v.rekomendasi ? `<p style="margin-top:6px;font-size:11px;color:#334155">${escapeHtml(v.rekomendasi.slice(0, 220))}${v.rekomendasi.length > 220 ? "..." : ""}</p>` : "";
        marker.bindPopup(`
          <div style="min-width:220px;font-family:sans-serif">
            <div style="font-weight:700;font-size:13px">G. ${escapeHtml(v.name)} (${escapeHtml(v.code)})</div>
            <div style="font-size:11px;color:#475569">${escapeHtml(v.kab || "")} ${escapeHtml(v.prov || "")}</div>
            <div style="margin-top:4px;display:inline-block;padding:2px 6px;border-radius:4px;background:${color};color:#fff;font-size:11px;font-weight:600">
              ${escapeHtml(v.statusText)}
            </div>
            <div style="font-size:10px;color:#64748b;margin-top:2px">Berlaku sejak: ${escapeHtml(v.statusSince || "-")}</div>
            ${rek}
            <div style="margin-top:6px;font-size:10px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:4px">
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
        const color = q.berpotensiTsunami ? "#9333ea" : "#2563eb";
        const marker = L.circleMarker([q.lat, q.lon], {
          radius: 7,
          color: "#ffffff",
          weight: 1.5,
          fillColor: color,
          fillOpacity: 0.85,
        });
        marker.bindPopup(`
          <div style="min-width:210px;font-family:sans-serif">
            <div style="font-weight:700;font-size:12px">Kajian Gempa (MAGMA)</div>
            <div style="font-size:11px;margin-top:3px">${escapeHtml(q.judul)}</div>
            <div style="font-size:11px;color:#1e293b;margin-top:4px">
              M ${q.magnitude ?? "-"} • Kedalaman ${q.kedalamanKm ?? "-"} km
            </div>
            <div style="font-size:11px;font-weight:600;color:${q.berpotensiTsunami ? "#9333ea" : "#0f766e"}">
              ${q.berpotensiTsunami ? "Kajian: Berpotensi Tsunami" : "Kajian: Tidak Berpotensi Tsunami"}
            </div>
            <div style="font-size:10px;color:#64748b;margin-top:4px">Peringatan tsunami resmi hanya dari BMKG.</div>
          </div>
        `);
        marker.addTo(group);
      }
    }

    if (showGroundMovements) {
      for (const gm of groundMovements) {
        if (gm.lat === null || gm.lon === null) continue;
        const marker = L.circleMarker([gm.lat, gm.lon], {
          radius: 7,
          color: "#ffffff",
          weight: 1.5,
          fillColor: "#854d0e",
          fillOpacity: 0.85,
        });
        marker.bindPopup(`
          <div style="min-width:200px;font-family:sans-serif">
            <div style="font-weight:700;font-size:12px">Gerakan Tanah (MAGMA)</div>
            <div style="font-size:11px;margin-top:3px">${escapeHtml(gm.judul)}</div>
            <div style="font-size:10px;color:#64748b;margin-top:4px">${escapeHtml(gm.localDatetime || "-")}</div>
          </div>
        `);
        marker.addTo(group);
      }
    }

    if (showShelters) {
      for (const s of shelters) {
        const marker = L.circleMarker([s.lat, s.lng], {
          radius: 6,
          color: "#0f172a",
          weight: 1.5,
          fillColor: "#14b8a6",
          fillOpacity: 0.9,
        });
        marker.bindPopup(`
          <div style="min-width:210px;font-family:sans-serif">
            <div style="font-weight:700;font-size:12px">TES / Shelter: ${escapeHtml(s.name)}</div>
            <div style="font-size:11px;color:#334155">${escapeHtml(s.type)}</div>
            <div style="font-size:11px;color:#475569;margin-top:2px">${escapeHtml(s.address)}</div>
            <div style="font-size:10px;color:#b45309;margin-top:5px;border-top:1px solid #e2e8f0;padding-top:4px">
              Bukan data MAGMA (${escapeHtml(s.source)}, verifikasi ${escapeHtml(s.verifiedAt)}). Kondisi fisik tidak terpantau real-time.
            </div>
          </div>
        `);
        marker.addTo(group);
      }
    }
  }, [volcanoes, quakes, groundMovements, shelters, showVolcanoes, showQuakes, showGroundMovements, showShelters]);

  // Pin koordinat terpilih untuk Cek Risiko Lokasi Saya
  useEffect(() => {
    const group = pickedLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!selectedCoord) return;

    const pin = L.circleMarker([selectedCoord.lat, selectedCoord.lng], {
      radius: 11,
      color: "#0284c7",
      weight: 3,
      fillColor: "#38bdf8",
      fillOpacity: 0.45,
    });
    pin.bindPopup(
      `<div style="font-family:sans-serif;font-size:12px"><b>Lokasi Terpilih</b><br/>${selectedCoord.lat}, ${selectedCoord.lng}</div>`
    );
    pin.addTo(group);
  }, [selectedCoord]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClassName} rounded-xl border border-slate-700/70 bg-slate-900 z-0`}
    />
  );
}
