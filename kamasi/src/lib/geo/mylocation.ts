import { ensureDatabaseReady, parseJsonField } from "@/lib/db";
import { getServerConfig } from "@/lib/env";
import { fetchMagmaPublic } from "@/lib/magma/client";
import type { MyLocationResult, VolcanoSummary } from "@/lib/magma/types";
import { getSumbarAreas, type SumbarArea } from "@/lib/geo/reference";
import { haversineKm } from "@/lib/security";

const MYLOC_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface LocationAnalysisResponse {
  coordinate: { lat: number; lng: number };
  hazard: MyLocationResult;
  nearestVolcano: (VolcanoSummary & { distanceKm: number; rekomendasi?: string | null }) | null;
  matchedArea: Pick<SumbarArea, "kec_code" | "kec_name" | "kab_name"> | null;
}

export function findSumbarAreaByQuery(query: string): SumbarArea | null {
  const q = query.toLowerCase().trim();
  if (!q) return null;
  const { areas } = getSumbarAreas();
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

  const db = await ensureDatabaseReady();
  const cfg = getServerConfig();
  const latR = Number(latInput.toFixed(4));
  const lngR = Number(lngInput.toFixed(4));

  let hazard: MyLocationResult | null = null;

  const cached = await db.queryOne<{ payload_json: unknown; fetched_at: string }>(
    "SELECT payload_json, fetched_at FROM mylocation_cache WHERE lat_r = $1 AND lng_r = $2",
    [latR, lngR]
  );

  const cacheFresh =
    cached && Date.now() - new Date(cached.fetched_at).getTime() < MYLOC_TTL_MS;

  if (cacheFresh && cached) {
    const data = parseJsonField<Record<string, unknown>>(cached.payload_json, {});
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
        await db.execute(
          `
          INSERT INTO mylocation_cache (lat_r, lng_r, payload_json, fetched_at)
          VALUES ($1, $2, $3::jsonb, $4)
          ON CONFLICT (lat_r, lng_r) DO UPDATE SET
            payload_json = EXCLUDED.payload_json,
            fetched_at = EXCLUDED.fetched_at
          `,
          [latR, lngR, JSON.stringify(apiResp.data), now]
        );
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
      // Fallback ke cache/gazetteer jika API publik gagal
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
    const snapRow = await db.queryOne<{ latest: string | null }>(
      "SELECT MAX(fetched_at) AS latest FROM volcanoes"
    );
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

  // Kueri spasial PostGIS GiST KNN + ST_Distance pada spheroid geografi
  const nearestRow = await db.queryOne<{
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
    has_vona: boolean;
    fetched_at: string;
    rekomendasi: string | null;
    distance_km: number;
  }>(
    `
    SELECT v.*, vr.rekomendasi,
           ST_Distance(v.geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000.0 AS distance_km
    FROM volcanoes v
    LEFT JOIN var_reports vr ON vr.volcano_code = v.code
    WHERE v.geom IS NOT NULL
    ORDER BY v.geom <-> ST_SetSRID(ST_MakePoint($1, $2), 4326)
    LIMIT 1
    `,
    [lngR, latR]
  );

  const nearestVolcano: LocationAnalysisResponse["nearestVolcano"] = nearestRow
    ? {
        code: nearestRow.code,
        smithsonian_id: nearestRow.smithsonian_id,
        name: nearestRow.name,
        kab: nearestRow.kab,
        prov: nearestRow.prov,
        elev_m: nearestRow.elev_m,
        lat: nearestRow.lat,
        lon: nearestRow.lon,
        status_level: nearestRow.status_level,
        status_text: nearestRow.status_text,
        status_since: nearestRow.status_since,
        has_vona: Boolean(nearestRow.has_vona),
        fetched_at: nearestRow.fetched_at,
        distanceKm: Number(Number(nearestRow.distance_km).toFixed(1)),
        rekomendasi: nearestRow.rekomendasi,
      }
    : null;

  return {
    coordinate: { lat: latR, lng: lngR },
    hazard,
    nearestVolcano,
    matchedArea,
  };
}
