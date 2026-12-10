export interface VolcanoSummary {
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
  latest_var?: {
    noticenumber: string;
    tanggal: string | null;
    author: string | null;
    visual_text: string | null;
    klimatologi_text: string | null;
    gempa: string[];
    rekomendasi: string | null;
    share_url: string | null;
    photo_url: string | null;
  } | null;
}

export interface VenRecord {
  id: string;
  volcano_code: string;
  volcano_name: string;
  occurred_at: string;
  local_datetime: string | null;
  tingkat_aktivitas: string | null;
  rekomendasi: string | null;
  visual_desc: string | null;
  instrumental_desc: string | null;
  foto_url: string | null;
  share_url: string | null;
  fetched_at: string;
}

export interface VonaRecord {
  uuid: string;
  noticenumber: string;
  volcano_code: string;
  volcano_name: string;
  issued_at: string;
  cu_code: string | null;
  prev_code: string | null;
  vch_summit: number | null;
  vch_asl: number | null;
  description: string | null;
  type: string | null;
  share_url: string | null;
  fetched_at: string;
}

export interface PressReleaseRecord {
  id: string;
  route: string;
  title: string;
  letter_number: string | null;
  published_at: string | null;
  volcano_code: string | null;
  volcano_name: string | null;
  detail_url: string | null;
  is_hoax_clarification: boolean;
  content_text: string | null;
  fetched_at: string;
}

export interface QuakeStudyRecord {
  id: string;
  judul: string;
  occurred_at: string | null;
  local_datetime: string | null;
  magnitude: number | null;
  kedalaman_km: number | null;
  lat: number | null;
  lon: number | null;
  lokasi: string | null;
  kota_terdekat: string | null;
  berpotensi_tsunami: boolean;
  rekomendasi_text: string | null;
  deskripsi_text: string | null;
  share_url: string | null;
  fetched_at: string;
}

export interface GroundMovementRecord {
  id: string;
  judul: string;
  local_datetime: string | null;
  lat: number | null;
  lon: number | null;
  provinsi: string | null;
  kabupaten_kota: string | null;
  kecamatan: string | null;
  kelurahan: string | null;
  kerentanan: string | null;
  rekomendasi: string | null;
  share_url: string | null;
  fetched_at: string;
}

export interface MyLocationResult {
  provinsi: string | null;
  kab_kota: string | null;
  kecamatan_match?: string | null;
  volcano: {
    namobj?: string;
    remark?: string;
    indga?: number | string;
  } | null;
  volcano_advisory: unknown;
  ground_movement: {
    unsur?: string;
    keterangan?: string;
    wilayah?: string;
  } | null;
  earthquake: {
    kelas?: string;
    namobj?: string;
  } | null;
  tsunami: {
    kelas?: string;
    remark?: string;
    namobj?: string;
  } | null;
  source_mode: "live_api" | "cache" | "snapshot_fallback";
  fetched_at: string;
  is_stale: boolean;
}
