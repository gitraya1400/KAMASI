import { ensureDatabaseReady } from "@/lib/db";
import { getServerConfig } from "@/lib/env";
import { fetchMagmaPublic } from "@/lib/magma/client";
import type { MyLocationResult, VolcanoSummary } from "@/lib/magma/types";
import { getPadangShelters, getSumbarAreas, type ShelterPoint, type SumbarArea } from "@/lib/geo/reference";
import { haversineKm } from "@/lib/security";

const MYLOC_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface LocationAnalysisResponse {
  coordinate: { lat: number; lng: number };
  hazard: MyLocationResult;
  nearestVolcano: (VolcanoSummary & { distanceKm: number; rekomendasi?: string | null }) | null;
  nearestShelters: Array<ShelterPoint & { distanceKm: number }>;
  matchedArea: Pick<SumbarArea, "kec_code" | "kec_name" | "kab_name"> | null;
}

export function findSumbarAreaByQuery(query: string): SumbarArea | null {
  const q = query.toLowerCase().trim();
  if (!q) return null;
  const { areas } = getSumbarAreas();
  // Cocokkan nama kecamatan atau kabupaten lebih dulu
  const exactKec = areas.find((a) => q.includes(a.kec_name.toLowerCase()));
  if (exactKec) return exactKec;
  const kabMatch = areas.find((a) =>
    q.includes(a.kab_name.toLowerCase().replace(/^kabupaten\s+|^kota\s+/i, ""))
  );
  return kabMatch ?? null;
}

function findNearestSumbarArea(lat: number, lng: number): { area: SumbarArea; distKm: number } | null {
  const { areas } = getSumbarAreas();
  let best: { area: SumbarArea; distKm: number } | null = null;
  for (const area of areas) {
    const d = haversineKm(lat, lng, area.lat, area.lng);
    if (!best || d < best.distKm) {
      best = { area, distKm: d };
    }
  }
  return best;
}

export async function analyzeLocation(latInput: number, lngInput: number): Promise<LocationAnalysisResponse> {
  if (latInput < -11.5 || latInput > 6.5 || lngInput < 94.5 || lngInput > 141.5) {
    throw new Error("Koordinat di luar cakupan Indonesia (lat -11.5..6.5, lng 94.5..141.5).");
  }

  const db = ensureDatabaseReady();
  const cfg = getServerConfig();
  const latR = Number(latInput.toFixed(4));
  const lngR = Number(lngInput.toFixed(4));

  let hazard: MyLocationResult | null = null;

  const cached = db
    .prepare("SELECT payload_json, fetched_at FROM mylocation_cache WHERE lat_r = ? AND lng_r = ?")
    .get(latR, lngR) as { payload_json: string; fetched_at: string } | undefined;

  const cacheFresh =
    cached && Date.now() - new Date(cached.fetched_at).getTime() < MYLOC_TTL_MS;

  if (cacheFresh && cached) {
    const data = JSON.parse(cached.payload_json) as Record<string, unknown>;
    hazard = {
      provinsi: (data.provinsi as string) ?? null,
      kab_kota: (data.kab_kota as string) ?? null,
      volcano: (data.volcano as MyLocationResult["volcano"]) ?? null,
      volcano_advisory: data.volcano_advisory ?? null,
      ground_movement: (data.ground_movement as MyLocationResult["ground_movement"]) ?? null,
      earthquake: (data.earthquake as MyLocationResult["earthquake"]) ?? null,
      tsunami: (data.tsunami as MyLocationResult["tsunami"]) ?? null,
      source_mode: "cache",
      fetched_at: cached.fetched_at,
      is_stale: false,
    };
  } else if (cfg.dataMode === "live") {
    try {
      const apiResp = await fetchMagmaPublic<{ success?: boolean; data?: Record<string, unknown> }>(
        `/api/public/geohazard/my-location?lat=${latR}&lng=${lngR}`
      );
      if (apiResp?.data) {
        const now = new Date().toISOString();
        db.prepare(
          "INSERT OR REPLACE INTO mylocation_cache (lat_r, lng_r, payload_json, fetched_at) VALUES (?, ?, ?, ?)"
        ).run(latR, lngR, JSON.stringify(apiResp.data), now);
        hazard = {
          provinsi: (apiResp.data.provinsi as string) ?? null,
          kab_kota: (apiResp.data.kab_kota as string) ?? null,
          volcano: (apiResp.data.volcano as MyLocationResult["volcano"]) ?? null,
          volcano_advisory: apiResp.data.volcano_advisory ?? null,
          ground_movement: (apiResp.data.ground_movement as MyLocationResult["ground_movement"]) ?? null,
          earthquake: (apiResp.data.earthquake as MyLocationResult["earthquake"]) ?? null,
          tsunami: (apiResp.data.tsunami as MyLocationResult["tsunami"]) ?? null,
          source_mode: "live_api",
          fetched_at: now,
          is_stale: false,
        };
      }
    } catch {
      // Fallback ke cache/gazetteer jika API publik gagal atau timeout
    }
  }

  const nearestAreaInfo = findNearestSumbarArea(latR, lngR);
  const matchedArea =
    nearestAreaInfo && nearestAreaInfo.distKm <= 35
      ? {
          kec_code: nearestAreaInfo.area.kec_code,
          kec_name: nearestAreaInfo.area.kec_name,
          kab_name: nearestAreaInfo.area.kab_name,
        }
      : null;

  if (!hazard) {
    const snapRow = db
      .prepare("SELECT MAX(fetched_at) AS latest FROM volcanoes")
      .get() as { latest: string | null } | undefined;
    const fetchedAt = snapRow?.latest || "2026-12-05T12:45:00+07:00";

    if (nearestAreaInfo && nearestAreaInfo.distKm <= 40) {
      const a = nearestAreaInfo.area;
      hazard = {
        provinsi: "SUMATERA BARAT",
        kab_kota: a.kab_name,
        kecamatan_match: a.kec_name,
        volcano: a.fallback_zones.volcano,
        volcano_advisory: null,
        ground_movement: a.fallback_zones.ground_movement,
        earthquake: a.fallback_zones.earthquake,
        tsunami: a.fallback_zones.tsunami,
        source_mode: "snapshot_fallback",
        fetched_at: fetchedAt,
        is_stale: true,
      };
    } else {
      hazard = {
        provinsi: null,
        kab_kota: null,
        volcano: null,
        volcano_advisory: null,
        ground_movement: null,
        earthquake: null,
        tsunami: null,
        source_mode: "snapshot_fallback",
        fetched_at: fetchedAt,
        is_stale: true,
      };
    }
  }

  // Cari gunung api terdekat dari tabel volcanoes lokal
  const volcanoRows = db
    .prepare(`
      SELECT v.*, vr.rekomendasi
      FROM volcanoes v
      LEFT JOIN var_reports vr ON vr.volcano_code = v.code
    `)
    .all() as Array<{
      code: string;
      smithsonian_id: number | null;
      name: string;
      kab: string | null;
      prov: string | null;
      elev_m: number | null;
      lat: number;
      lon: number;
      status_level: number;
      status_text: string;
      status_since: string | null;
      has_vona: number;
      fetched_at: string;
      rekomendasi: string | null;
    }>;

  let nearestVolcano: LocationAnalysisResponse["nearestVolcano"] = null;
  for (const v of volcanoRows) {
    const distKm = haversineKm(latR, lngR, v.lat, v.lon);
    if (!nearestVolcano || distKm < nearestVolcano.distanceKm) {
      nearestVolcano = {
        code: v.code,
        smithsonian_id: v.smithsonian_id,
        name: v.name,
        kab: v.kab,
        prov: v.prov,
        elev_m: v.elev_m,
        lat: v.lat,
        lon: v.lon,
        status_level: v.status_level,
        status_text: v.status_text,
        status_since: v.status_since,
        has_vona: Boolean(v.has_vona),
        fetched_at: v.fetched_at,
        distanceKm: Number(distKm.toFixed(1)),
        rekomendasi: v.rekomendasi,
      };
    }
  }

  // Cari 3 shelter Padang terdekat (radius 15 km dari pusat koordinat jika berada di sekitar Padang)
  const { shelters } = getPadangShelters();
  const nearestShelters = shelters
    .map((s) => ({
      ...s,
      distanceKm: Number(haversineKm(latR, lngR, s.lat, s.lng).toFixed(2)),
    }))
    .filter((s) => s.distanceKm <= 15)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 3);

  return {
    coordinate: { lat: latR, lng: lngR },
    hazard,
    nearestVolcano,
    nearestShelters,
    matchedArea,
  };
}
