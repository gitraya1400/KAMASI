-- =====================================================================
-- Skema Produksi PostgreSQL + PostGIS untuk Kamasi (PVMBG Handover)
-- Runtime lokal default menggunakan SQLite bawaan Node 22 agar zero-setup,
-- sedangkan skema ini disiapkan untuk deployment PostgreSQL + PostGIS.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS api_credentials (
  provider TEXT PRIMARY KEY,
  token TEXT,
  token_type TEXT DEFAULT 'Bearer',
  expired_at TIMESTAMPTZ,
  last_login_attempt_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sync_state (
  job_name TEXT PRIMARY KEY,
  last_success_at TIMESTAMPTZ,
  last_attempt_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'idle',
  message TEXT,
  consecutive_errors INT NOT NULL DEFAULT 0,
  circuit_open_until TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS volcanoes (
  code TEXT PRIMARY KEY,
  smithsonian_id INT,
  name TEXT NOT NULL,
  kab TEXT,
  prov TEXT,
  elev_m DOUBLE PRECISION,
  lat DOUBLE PRECISION NOT NULL,
  lon DOUBLE PRECISION NOT NULL,
  status_level INT NOT NULL,
  status_text TEXT NOT NULL,
  status_since DATE,
  has_vona BOOLEAN NOT NULL DEFAULT FALSE,
  var_url TEXT,
  fetched_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS var_reports (
  noticenumber TEXT NOT NULL,
  volcano_code TEXT NOT NULL REFERENCES volcanoes(code) ON DELETE CASCADE,
  tanggal DATE,
  author TEXT,
  visual_text TEXT,
  klimatologi_text TEXT,
  gempa_json JSONB,
  rekomendasi TEXT,
  share_url TEXT,
  raw_payload JSONB,
  fetched_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (volcano_code, noticenumber)
);

CREATE TABLE IF NOT EXISTS vens (
  id UUID PRIMARY KEY,
  volcano_code TEXT NOT NULL,
  volcano_name TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  local_datetime TEXT,
  tingkat_aktivitas TEXT,
  rekomendasi TEXT,
  visual_desc TEXT,
  instrumental_desc TEXT,
  foto_url TEXT,
  share_url TEXT,
  raw_payload JSONB,
  fetched_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS vonas (
  uuid UUID PRIMARY KEY,
  noticenumber TEXT UNIQUE NOT NULL,
  volcano_code TEXT NOT NULL,
  volcano_name TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL,
  cu_code TEXT,
  prev_code TEXT,
  vch_summit DOUBLE PRECISION,
  vch_asl INT,
  description TEXT,
  type TEXT,
  share_url TEXT,
  raw_payload JSONB,
  fetched_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS press_releases (
  id UUID PRIMARY KEY,
  route TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  letter_number TEXT,
  published_at TIMESTAMPTZ,
  volcano_code TEXT,
  volcano_name TEXT,
  detail_url TEXT,
  is_hoax_clarification BOOLEAN NOT NULL DEFAULT FALSE,
  content_text TEXT,
  raw_payload JSONB,
  fetched_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS quake_studies (
  id UUID PRIMARY KEY,
  judul TEXT NOT NULL,
  occurred_at TIMESTAMPTZ,
  local_datetime TEXT,
  magnitude DOUBLE PRECISION,
  kedalaman_km DOUBLE PRECISION,
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  lokasi TEXT,
  kota_terdekat TEXT,
  berpotensi_tsunami BOOLEAN NOT NULL DEFAULT FALSE,
  rekomendasi_text TEXT,
  deskripsi_text TEXT,
  share_url TEXT,
  raw_payload JSONB,
  fetched_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS ground_movements (
  id UUID PRIMARY KEY,
  judul TEXT NOT NULL,
  local_datetime TEXT,
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  provinsi TEXT,
  kabupaten_kota TEXT,
  kecamatan TEXT,
  kelurahan TEXT,
  kerentanan TEXT,
  rekomendasi TEXT,
  share_url TEXT,
  raw_payload JSONB,
  fetched_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS mylocation_cache (
  lat_r DOUBLE PRECISION NOT NULL,
  lng_r DOUBLE PRECISION NOT NULL,
  payload JSONB NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (lat_r, lng_r)
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  user_hash TEXT NOT NULL,
  kind TEXT NOT NULL,
  target_code TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS claim_barometer (
  id TEXT PRIMARY KEY,
  hazard_type TEXT NOT NULL,
  verdict TEXT NOT NULL,
  kab_name TEXT NOT NULL,
  is_simulation BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('relawan', 'pemerintah')),
  scope_kab JSONB NOT NULL DEFAULT '[]'::jsonb,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS victim_checkins (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL,
  user_label TEXT NOT NULL,
  channel TEXT NOT NULL,
  kec_code TEXT NOT NULL,
  kec_name TEXT NOT NULL,
  kab_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('aman', 'terdampak')),
  family_count INT NOT NULL DEFAULT 1,
  vulnerable_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  urgent_needs JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  verified_by TEXT,
  access_condition TEXT NOT NULL DEFAULT 'Belum Diketahui',
  evidence_photo_path TEXT,
  gov_status TEXT NOT NULL DEFAULT 'Menunggu Verifikasi',
  is_simulation BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  before_json JSONB,
  after_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
