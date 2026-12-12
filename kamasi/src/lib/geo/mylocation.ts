import { ensureDatabaseReady, parseJsonField } from "@/lib/db";
import { getServerConfig } from "@/lib/env";
import { fetchMagmaPublic } from "@/lib/magma/client";
import type { MyLocationResult, VolcanoSummary } from "@/lib/magma/types";

const MYLOC_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface LocationAnalysisResponse {
  coordinate: { lat: number; lng: number };
  hazard: MyLocationResult;
  nearestVolcano: (VolcanoSummary & { distanceKm: number; rekomendasi?: string | null }) | null;
  matchedArea: AreaRingkas | null;
}

export interface AreaRingkas {
  kec_code: string;
  kec_name: string;
  kab_name: string;
}

export interface AreaCari extends AreaRingkas {
  lat: number;
  lng: number;
}

/** Cari kecamatan atau kab/kota di seluruh Indonesia menurut nama (gazetir BPS). */
export async function cariWilayah(query: string, limit = 10): Promise<AreaCari[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const db = await ensureDatabaseReady();
  return db.query<AreaCari>(
    `SELECT kec_code, kec_name, kab_name, lat, lon AS lng FROM wilayah_paparan
      WHERE kec_name ILIKE $1 OR kab_name ILIKE $1
      ORDER BY (kec_name ILIKE $2) DESC, pop_total DESC LIMIT $3`,
    [`%${q}%`, q, limit]
  );
}

async function kecamatanTerdekat(lat: number, lng: number): Promise<(AreaRingkas & { prov_name: string | null; dist_km: number }) | null> {
  const db = await ensureDatabaseReady();
  const row = await db.queryOne<AreaRingkas & { prov_name: string | null; dist_km: number }>(
    `SELECT w.kec_code, w.kec_name, w.kab_name, p.name AS prov_name,
            ST_Distance(w.geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000.0 AS dist_km
       FROM wilayah_paparan w
       LEFT JOIN admin_areas k ON k.code = w.kab_code
       LEFT JOIN admin_areas p ON p.code = k.parent_code
      ORDER BY w.geom <-> ST_SetSRID(ST_MakePoint($1, $2), 4326) LIMIT 1`,
    [lng, lat]
  );
  return row ?? null;
}

/** Titik sampel MAGMA my-location terdekat (jawaban nyata MAGMA di titik itu), untuk cadangan bila API tidak dipanggil. */
async function sampelZonaTerdekat(lat: number, lng: number) {
  const db = await ensureDatabaseReady();
  return db.queryOne<{ volcano_zone: string | null; gm_zone: string | null; eq_zone: string | null; tsunami_zone: string | null; dist_km: number }>(
    `SELECT volcano_zone, gm_zone, eq_zone, tsunami_zone,
            ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000.0 AS dist_km
       FROM zone_samples WHERE source_mode = 'live_api'
      ORDER BY geom <-> ST_SetSRID(ST_MakePoint($1, $2), 4326) LIMIT 1`,
    [lng, lat]
  );
}

/** Jarak maksimum titik sampel agar kelas zonanya boleh dipakai sebagai perkiraan. */
const SAMPEL_MAKS_KM = 1.5;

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

  const near = await kecamatanTerdekat(latR, lngR);
  const matchedArea: AreaRingkas | null =
    near && Number(near.dist_km) <= 35 ? { kec_code: near.kec_code, kec_name: near.kec_name, kab_name: near.kab_name } : null;

  if (!hazard) {
    const snapRow = await db.queryOne<{ latest: string | null }>("SELECT MAX(fetched_at) AS latest FROM volcanoes");
    const fetchedAt = snapRow?.latest || "2026-12-12T15:00:00+07:00";
    const s = await sampelZonaTerdekat(latR, lngR);
    const pakai = s && Number(s.dist_km) <= SAMPEL_MAKS_KM ? s : null;
    // volcano_zone berformat "<NAMA GUNUNG> KRB <1-3>" (lihat lib/db/gazetir.ts)
    const vz = pakai?.volcano_zone?.match(/^(.*) KRB (\d)$/);
    hazard = {
      provinsi: matchedArea ? near?.prov_name ?? null : null,
      kab_kota: matchedArea?.kab_name ?? null,
      kecamatan_match: matchedArea?.kec_name ?? null,
      volcano: vz ? { namobj: vz[1], indga: Number(vz[2]) } : null,
      volcano_advisory: null,
      ground_movement: pakai?.gm_zone ? { unsur: pakai.gm_zone } : null,
      earthquake: pakai?.eq_zone ? { kelas: pakai.eq_zone } : null,
      tsunami: pakai?.tsunami_zone ? { kelas: pakai.tsunami_zone } : null,
      source_mode: "snapshot_fallback",
      fetched_at: fetchedAt,
      is_stale: true,
    };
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
    LEFT JOIN LATERAL (
      SELECT r.rekomendasi FROM var_reports r WHERE r.volcano_code = v.code ORDER BY r.tanggal DESC LIMIT 1
    ) vr ON TRUE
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
