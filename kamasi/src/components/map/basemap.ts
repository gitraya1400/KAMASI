"use client";

import type mapboxgl from "mapbox-gl";

const DEFAULT_MAPBOX_STYLE = "mapbox://styles/mapbox/standard";
export const MAPBOX_SATELLITE_STYLE = "mapbox://styles/mapbox/standard-satellite";
const EARTH_RADIUS_KM = 6371.0088;

export type BasemapMode = "standard" | "satellite";

export interface MapboxConfig {
  token: string;
  style: string;
}

export function getMapboxConfig(): MapboxConfig {
  const token = (process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "").trim();
  const rawStyle = (process.env.NEXT_PUBLIC_MAPBOX_STYLE || "").trim();
  const style = rawStyle
    ? rawStyle.startsWith("mapbox://") || rawStyle.startsWith("http")
      ? rawStyle
      : `mapbox://styles/${rawStyle.replace(/^\/+/, "")}`
    : DEFAULT_MAPBOX_STYLE;
  return { token, style };
}

export function getMapboxStyleForMode(mode: BasemapMode, standardStyle?: string): string {
  if (mode === "satellite") return MAPBOX_SATELLITE_STYLE;
  return standardStyle || getMapboxConfig().style;
}

/**
 * Terapkan tema Faded pada basemap Mapbox Standard (seperti style SIGAP)
 * agar warna daratan/hutan kalem, transisi zoom jauh-dekat mulus, dan marker operasional menonjol.
 */
export function applyBasemapTheme(map: mapboxgl.Map, mode: BasemapMode): void {
  if (mode !== "standard") return;
  try {
    map.setConfigProperty("basemap", "theme", "faded");
    map.setConfigProperty("basemap", "lightPreset", "day");
  } catch {
    // Abaikan bila style yang aktif tidak memiliki import Mapbox Standard ("basemap")
  }
}

/** Membuat poligon lingkaran geodesik GeoJSON (untuk radius larangan PVMBG di Mapbox GL). */
export function createCircleGeoJson(centerLng: number, centerLat: number, radiusKm: number, steps = 64) {
  const coords: [number, number][] = [];
  const latRad = (centerLat * Math.PI) / 180;
  const lngRad = (centerLng * Math.PI) / 180;
  const angDist = radiusKm / EARTH_RADIUS_KM;

  for (let i = 0; i <= steps; i++) {
    const bearing = (i / steps) * 2 * Math.PI;
    const pLat = Math.asin(
      Math.sin(latRad) * Math.cos(angDist) + Math.cos(latRad) * Math.sin(angDist) * Math.cos(bearing)
    );
    const pLng =
      lngRad +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angDist) * Math.cos(latRad),
        Math.cos(angDist) - Math.sin(latRad) * Math.sin(pLat)
      );
    coords.push([(pLng * 180) / Math.PI, (pLat * 180) / Math.PI]);
  }

  return {
    type: "Feature" as const,
    properties: {},
    geometry: {
      type: "Polygon" as const,
      coordinates: [coords],
    },
  };
}

/** Menghitung kotak batas [west, south, east, north] dari lingkaran radius km. */
export function createCircleBounds(
  centerLng: number,
  centerLat: number,
  radiusKm: number
): [[number, number], [number, number]] {
  const dLat = (radiusKm / EARTH_RADIUS_KM) * (180 / Math.PI);
  const dLng = dLat / Math.max(0.1, Math.cos((centerLat * Math.PI) / 180));
  return [
    [centerLng - dLng, centerLat - dLat],
    [centerLng + dLng, centerLat + dLat],
  ];
}
