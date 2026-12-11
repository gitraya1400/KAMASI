-- =====================================================================
-- Skema Produksi PostgreSQL 16 + PostGIS 3.4 untuk SIAGA OPS
-- Jalur cepat dan terukur tindak lanjut rekomendasi mitigasi bencana
-- geologi (ESDM/PVMBG <-> Pemerintah Daerah <-> Relawan & Komunitas).
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS postgis;

-- 1. Sumber Data Resmi MAGMA API v2 & Telemetri Ingestion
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
  circuit_open_until TIMESTAMPTZ,
  daily_requests_date TEXT,
  daily_requests_count INT NOT NULL DEFAULT 0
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
  geom GEOMETRY(Point, 4326),
  status_level INT NOT NULL,
  status_text TEXT NOT NULL,
  status_since TEXT,
  has_vona BOOLEAN NOT NULL DEFAULT FALSE,
  var_url TEXT,
  fetched_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS volcano_status_history (
  id BIGSERIAL PRIMARY KEY,
  volcano_code TEXT NOT NULL,
  old_level INT,
  new_level INT NOT NULL,
  status_text TEXT NOT NULL,
  since_date TEXT,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS var_reports (
  noticenumber TEXT NOT NULL,
  volcano_code TEXT NOT NULL,
  tanggal TEXT,
  author TEXT,
  visual_text TEXT,
  klimatologi_text TEXT,
  gempa_json JSONB,
  rekomendasi TEXT,
  share_url TEXT,
  photo_url TEXT,
  raw_payload JSONB,
  fetched_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (volcano_code, noticenumber)
);

CREATE TABLE IF NOT EXISTS vens (
  id TEXT PRIMARY KEY,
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
  uuid TEXT PRIMARY KEY,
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
  id TEXT PRIMARY KEY,
  route TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  letter_number TEXT,
  published_at TEXT,
  volcano_code TEXT,
  volcano_name TEXT,
  detail_url TEXT,
  is_hoax_clarification BOOLEAN NOT NULL DEFAULT FALSE,
  content_text TEXT,
  raw_payload JSONB,
  fetched_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS quake_studies (
  id TEXT PRIMARY KEY,
  judul TEXT NOT NULL,
  occurred_at TIMESTAMPTZ,
  local_datetime TEXT,
  magnitude DOUBLE PRECISION,
  kedalaman_km DOUBLE PRECISION,
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  geom GEOMETRY(Point, 4326),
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
  id TEXT PRIMARY KEY,
  judul TEXT NOT NULL,
  local_datetime TEXT,
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  geom GEOMETRY(Point, 4326),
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

CREATE TABLE IF NOT EXISTS visuals (
  id TEXT PRIMARY KEY,
  volcano_code TEXT NOT NULL,
  volcano_name TEXT,
  station TEXT,
  sensor TEXT,
  captured_at TEXT,
  image_url TEXT,
  fetched_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS helicorders (
  scnl TEXT PRIMARY KEY,
  volcano_code TEXT NOT NULL,
  volcano_name TEXT,
  station TEXT,
  preview_url TEXT,
  fetched_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS kv_cache (
  cache_key TEXT PRIMARY KEY,
  payload_json JSONB NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS mylocation_cache (
  lat_r DOUBLE PRECISION NOT NULL,
  lng_r DOUBLE PRECISION NOT NULL,
  payload_json JSONB NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (lat_r, lng_r)
);

CREATE TABLE IF NOT EXISTS admin_areas (
  code TEXT PRIMARY KEY,
  level TEXT NOT NULL,
  name TEXT NOT NULL,
  parent_code TEXT,
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  geom GEOMETRY(Point, 4326),
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS zone_samples (
  kec_code TEXT NOT NULL,
  sample_no INT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lon DOUBLE PRECISION NOT NULL,
  geom GEOMETRY(Point, 4326),
  volcano_zone TEXT,
  gm_zone TEXT,
  eq_zone TEXT,
  tsunami_zone TEXT,
  source_mode TEXT NOT NULL,
  sampled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (kec_code, sample_no)
);

CREATE TABLE IF NOT EXISTS magma_raw (
  id BIGSERIAL PRIMARY KEY,
  endpoint TEXT NOT NULL,
  cache_key TEXT NOT NULL,
  http_status INT NOT NULL DEFAULT 200,
  sha256 TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alert_events (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  volcano_code TEXT,
  kab_name TEXT,
  title TEXT NOT NULL,
  summary TEXT,
  share_url TEXT,
  is_simulation BOOLEAN NOT NULL DEFAULT FALSE,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabel Operasional SIAGA OPS (Bagian 6, 7, 11.2)
CREATE TABLE IF NOT EXISTS ops_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('esdm', 'pemda', 'relawan', 'admin')),
  institution TEXT NOT NULL,
  scope_kab JSONB NOT NULL DEFAULT '[]'::jsonb,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wilayah_paparan (
  kec_code TEXT PRIMARY KEY,
  kec_name TEXT NOT NULL,
  kab_name TEXT NOT NULL,
  volcano_code TEXT,
  lat DOUBLE PRECISION NOT NULL,
  lon DOUBLE PRECISION NOT NULL,
  geom GEOMETRY(Point, 4326),
  pop_total INT NOT NULL,
  pop_krb_iii INT NOT NULL DEFAULT 0,
  pop_krb_ii INT NOT NULL DEFAULT 0,
  pop_krb_i INT NOT NULL DEFAULT 0,
  exposure_source TEXT NOT NULL,
  exposure_version TEXT NOT NULL,
  is_estimate BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS lembar_rekomendasi (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL CHECK (source_type IN ('VAR', 'VEN', 'VONA', 'GROUNDMOVE', 'QUAKE', 'SIMULASI')),
  source_id TEXT NOT NULL,
  hazard_type TEXT NOT NULL CHECK (hazard_type IN ('VOLCANO', 'GROUNDMOVE', 'QUAKE')),
  volcano_code TEXT,
  title TEXT NOT NULL,
  status_label TEXT NOT NULL,
  status_level INT,
  official_text TEXT NOT NULL,
  official_number TEXT,
  official_share_url TEXT,
  extracted_actions JSONB NOT NULL DEFAULT '[]'::jsonb,
  affected_areas JSONB NOT NULL DEFAULT '[]'::jsonb,
  t0_issued_at TIMESTAMPTZ NOT NULL,
  sla_minutes INT NOT NULL DEFAULT 30,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_simulation BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kontak_daerah (
  id TEXT PRIMARY KEY,
  kab_name TEXT NOT NULL,
  kec_name TEXT,
  jabatan TEXT NOT NULL,
  instansi TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'in_app',
  escalation_level INT NOT NULL DEFAULT 1,
  hazard_scope JSONB NOT NULL DEFAULT '["VOLCANO","GROUNDMOVE","QUAKE"]'::jsonb,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  is_simulation BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pengiriman_konfirmasi (
  id TEXT PRIMARY KEY,
  lembar_id TEXT NOT NULL REFERENCES lembar_rekomendasi(id) ON DELETE CASCADE,
  kontak_id TEXT NOT NULL REFERENCES kontak_daerah(id) ON DELETE CASCADE,
  kab_name TEXT NOT NULL,
  kec_code TEXT,
  kec_name TEXT,
  t0_at TIMESTAMPTZ NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL,
  t1_received_at TIMESTAMPTZ,
  t1_understood BOOLEAN NOT NULL DEFAULT FALSE,
  t2_action_at TIMESTAMPTZ,
  t2_action_note TEXT,
  t3_completed_at TIMESTAMPTZ,
  t3_completion_note TEXT,
  kendala_note TEXT,
  status TEXT NOT NULL DEFAULT 'terkirim' CHECK (status IN ('terkirim', 'diterima', 'ditindaklanjuti', 'selesai', 'kendala', 'eskalasi')),
  sla_minutes INT NOT NULL DEFAULT 30,
  escalated_at TIMESTAMPTZ,
  escalated_to TEXT,
  confirmed_by TEXT,
  is_simulation BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (lembar_id, kontak_id)
);

CREATE TABLE IF NOT EXISTS laporan_lapangan (
  id TEXT PRIMARY KEY,
  lembar_id TEXT REFERENCES lembar_rekomendasi(id) ON DELETE SET NULL,
  reporter_email TEXT NOT NULL,
  reporter_name TEXT NOT NULL,
  kab_name TEXT NOT NULL,
  kec_code TEXT NOT NULL,
  kec_name TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lon DOUBLE PRECISION NOT NULL,
  geom GEOMETRY(Point, 4326),
  hazard_type TEXT NOT NULL CHECK (hazard_type IN ('VOLCANO', 'GROUNDMOVE', 'QUAKE')),
  condition_summary TEXT NOT NULL,
  needs_list JSONB NOT NULL DEFAULT '[]'::jsonb,
  urgency TEXT NOT NULL DEFAULT 'sedang' CHECK (urgency IN ('rendah', 'sedang', 'tinggi')),
  photo_path TEXT,
  photo_consent BOOLEAN NOT NULL DEFAULT FALSE,
  verification_status TEXT NOT NULL DEFAULT 'belum_terverifikasi' CHECK (verification_status IN ('belum_terverifikasi', 'terverifikasi', 'ditolak', 'butuh_evaluasi_pvmbg')),
  verified_by TEXT,
  verified_role TEXT,
  verification_note TEXT,
  verified_at TIMESTAMPTZ,
  needs_action BOOLEAN NOT NULL DEFAULT TRUE,
  is_simulation BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kolaborasi_tugas (
  id TEXT PRIMARY KEY,
  lembar_id TEXT REFERENCES lembar_rekomendasi(id) ON DELETE SET NULL,
  laporan_id TEXT REFERENCES laporan_lapangan(id) ON DELETE SET NULL,
  kab_name TEXT NOT NULL,
  kec_name TEXT NOT NULL,
  title TEXT NOT NULL,
  action_category TEXT NOT NULL,
  description TEXT NOT NULL,
  needed_volunteers INT NOT NULL DEFAULT 5,
  prohibited_zone_guard TEXT NOT NULL,
  opened_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'dibuka' CHECK (status IN ('dibuka', 'berjalan', 'selesai', 'ditutup')),
  offers JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_simulation BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS skor_snapshot (
  id BIGSERIAL PRIMARY KEY,
  lembar_id TEXT,
  kec_code TEXT NOT NULL,
  pintu INT NOT NULL,
  z_score DOUBLE PRECISION NOT NULL,
  e_score DOUBLE PRECISION NOT NULL,
  l_score DOUBLE PRECISION NOT NULL,
  v_score DOUBLE PRECISION NOT NULL,
  total_score DOUBLE PRECISION NOT NULL,
  weights_json JSONB NOT NULL,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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

-- Indeks Spasial PostGIS GiST (SRID 4326)
CREATE INDEX IF NOT EXISTS idx_volcanoes_geom ON volcanoes USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_quake_studies_geom ON quake_studies USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_ground_movements_geom ON ground_movements USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_admin_areas_geom ON admin_areas USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_zone_samples_geom ON zone_samples USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_wilayah_paparan_geom ON wilayah_paparan USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_laporan_lapangan_geom ON laporan_lapangan USING GIST (geom);
