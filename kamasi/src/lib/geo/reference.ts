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

let cachedAreas: { meta: Record<string, unknown>; areas: SumbarArea[] } | null = null;

export function getSumbarAreas(): { meta: Record<string, unknown>; areas: SumbarArea[] } {
  if (cachedAreas) return cachedAreas;
  const p = path.resolve(process.cwd(), "data", "gazetteer", "sumbar_areas.json");
  cachedAreas = JSON.parse(fs.readFileSync(p, "utf8")) as {
    meta: Record<string, unknown>;
    areas: SumbarArea[];
  };
  return cachedAreas;
}
