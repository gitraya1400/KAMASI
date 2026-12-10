import fs from "node:fs";
import path from "node:path";

export interface SumbarArea {
  kec_code: string;
  kec_name: string;
  kab_id: string;
  kab_name: string;
  lat: number;
  lng: number;
  nearest_volcano_code: string;
  pop_total: number;
  pop_0_4: number;
  pop_65p: number;
  households: number;
  area_km2: number;
  sample_zone_frac: number;
  fallback_zones: {
    volcano: { namobj?: string; remark?: string; indga?: number } | null;
    ground_movement: { unsur?: string; keterangan?: string } | null;
    earthquake: { kelas?: string; namobj?: string } | null;
    tsunami: { kelas?: string; remark?: string; namobj?: string } | null;
  };
}

export interface ShelterPoint {
  id: string;
  name: string;
  type: string;
  address: string;
  kecamatan: string;
  lat: number;
  lng: number;
  capacity_est: number;
  source: string;
  verified_at: string;
  status: string;
}

export interface SiagaContent {
  meta: {
    source: string;
    disclaimer: string;
    reviewed_at: string;
  };
  tas_siaga: string[];
  topics: Record<
    string,
    {
      title: string;
      before: string[];
      during: string[];
      after: string[];
    }
  >;
}

let cachedAreas: { meta: Record<string, unknown>; areas: SumbarArea[] } | null = null;
let cachedShelters: { meta: Record<string, unknown>; shelters: ShelterPoint[] } | null = null;
let cachedSiaga: SiagaContent | null = null;

export function getSumbarAreas(): { meta: Record<string, unknown>; areas: SumbarArea[] } {
  if (cachedAreas) return cachedAreas;
  const p = path.resolve(process.cwd(), "data", "gazetteer", "sumbar_areas.json");
  cachedAreas = JSON.parse(fs.readFileSync(p, "utf8")) as {
    meta: Record<string, unknown>;
    areas: SumbarArea[];
  };
  return cachedAreas;
}

export function getPadangShelters(): { meta: Record<string, unknown>; shelters: ShelterPoint[] } {
  if (cachedShelters) return cachedShelters;
  const p = path.resolve(process.cwd(), "data", "shelters", "shelters_padang.json");
  cachedShelters = JSON.parse(fs.readFileSync(p, "utf8")) as {
    meta: Record<string, unknown>;
    shelters: ShelterPoint[];
  };
  return cachedShelters;
}

export function getSiagaContent(): SiagaContent {
  if (cachedSiaga) return cachedSiaga;
  const p = path.resolve(process.cwd(), "data", "content", "siaga.json");
  cachedSiaga = JSON.parse(fs.readFileSync(p, "utf8")) as SiagaContent;
  return cachedSiaga;
}
