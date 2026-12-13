export const POSTGRES_SCHEMA_SQL = `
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

-- =====================================================================
-- Tabel operasional SIAGA OPS (lihat docs/DATABASE.md)
-- Wilayah memakai kode BPS: kab_code (4 digit), kec_code (7 digit).
-- Kolom *_name disimpan sebagai salinan tampilan.
-- =====================================================================

CREATE TABLE IF NOT EXISTS ops_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('esdm', 'pemda', 'relawan', 'admin')),
  institution TEXT NOT NULL,
  wa_number TEXT,
  password_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wilayah_kerja (
  user_id TEXT NOT NULL REFERENCES ops_users(id) ON DELETE CASCADE,
  kab_code TEXT NOT NULL REFERENCES admin_areas(code),
  PRIMARY KEY (user_id, kab_code)
);

CREATE TABLE IF NOT EXISTS wilayah_paparan (
  kec_code TEXT PRIMARY KEY,
  kec_name TEXT NOT NULL,
  kab_code TEXT NOT NULL,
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
  berlaku_sampai TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_simulation BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kontak_daerah (
  id TEXT PRIMARY KEY,
  kab_code TEXT NOT NULL REFERENCES admin_areas(code),
  kab_name TEXT NOT NULL,
  kec_code TEXT,
  kec_name TEXT,
  jabatan TEXT NOT NULL,
  instansi TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'in_app',
  user_id TEXT REFERENCES ops_users(id) ON DELETE SET NULL,
  escalation_level INT NOT NULL DEFAULT 1,
  eskalasi_ke_id TEXT REFERENCES kontak_daerah(id) ON DELETE SET NULL,
  hazard_scope JSONB NOT NULL DEFAULT '["VOLCANO","GROUNDMOVE","QUAKE"]'::jsonb,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  is_simulation BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pengaturan_tau (
  id BIGSERIAL PRIMARY KEY,
  hazard_type TEXT NOT NULL CHECK (hazard_type IN ('VOLCANO', 'GROUNDMOVE', 'QUAKE')),
  kab_code TEXT REFERENCES admin_areas(code),
  tau_menit INT NOT NULL CHECK (tau_menit BETWEEN 5 AND 10080),
  atas_arahan TEXT NOT NULL CHECK (atas_arahan IN ('ESDM', 'Pemda')),
  diubah_oleh TEXT NOT NULL,
  diubah_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_simulation BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pengaturan_tau ON pengaturan_tau (hazard_type, COALESCE(kab_code, '*'));

CREATE TABLE IF NOT EXISTS pengiriman_konfirmasi (
  id TEXT PRIMARY KEY,
  lembar_id TEXT NOT NULL REFERENCES lembar_rekomendasi(id) ON DELETE CASCADE,
  kontak_id TEXT NOT NULL REFERENCES kontak_daerah(id) ON DELETE CASCADE,
  kab_code TEXT NOT NULL,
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
  penanggung_jawab TEXT,
  kendala_note TEXT,
  status TEXT NOT NULL DEFAULT 'terkirim' CHECK (status IN ('terkirim', 'diterima', 'ditindaklanjuti', 'selesai', 'kendala', 'eskalasi')),
  tau_menit INT NOT NULL DEFAULT 30,
  pengingat_at TIMESTAMPTZ,
  escalated_at TIMESTAMPTZ,
  eskalasi_ke_kontak_id TEXT REFERENCES kontak_daerah(id) ON DELETE SET NULL,
  confirmed_by TEXT,
  is_simulation BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (lembar_id, kontak_id)
);

CREATE TABLE IF NOT EXISTS laporan_lapangan (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES ops_users(id),
  reporter_name TEXT NOT NULL,
  lembar_id TEXT REFERENCES lembar_rekomendasi(id) ON DELETE SET NULL,
  penugasan_id TEXT,
  kab_code TEXT NOT NULL,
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
  status_teknis TEXT NOT NULL DEFAULT 'belum' CHECK (status_teknis IN ('belum', 'terverifikasi', 'ditolak', 'perlu_evaluasi_pvmbg')),
  teknis_oleh TEXT,
  teknis_at TIMESTAMPTZ,
  teknis_catatan TEXT,
  status_kebutuhan TEXT NOT NULL DEFAULT 'belum' CHECK (status_kebutuhan IN ('belum', 'terverifikasi', 'ditolak')),
  kebutuhan_oleh TEXT,
  kebutuhan_at TIMESTAMPTZ,
  kebutuhan_catatan TEXT,
  is_simulation BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tugas_relawan (
  id TEXT PRIMARY KEY,
  lembar_id TEXT REFERENCES lembar_rekomendasi(id) ON DELETE SET NULL,
  laporan_id TEXT REFERENCES laporan_lapangan(id) ON DELETE SET NULL,
  kab_code TEXT NOT NULL,
  kab_name TEXT NOT NULL,
  kec_code TEXT,
  kec_name TEXT,
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  judul TEXT NOT NULL,
  kategori TEXT NOT NULL,
  deskripsi_tugas TEXT NOT NULL,
  kebutuhan_relawan INT NOT NULL DEFAULT 3 CHECK (kebutuhan_relawan BETWEEN 1 AND 200),
  zona_krb TEXT,
  zona_sumber TEXT CHECK (zona_sumber IN ('magma', 'estimasi')),
  di_zona_larangan BOOLEAN NOT NULL DEFAULT FALSE,
  alasan_larangan TEXT,
  dibuat_oleh TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'dibuka' CHECK (status IN ('dibuka', 'berjalan', 'selesai', 'ditutup')),
  is_simulation BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS penugasan (
  id TEXT PRIMARY KEY,
  tugas_id TEXT NOT NULL REFERENCES tugas_relawan(id) ON DELETE CASCADE,
  relawan_id TEXT NOT NULL REFERENCES ops_users(id) ON DELETE CASCADE,
  asal TEXT NOT NULL CHECK (asal IN ('tawaran_relawan', 'dipilih_pemda')),
  status TEXT NOT NULL CHECK (status IN ('ditawarkan', 'diminta', 'diterima', 'ditolak_pemda', 'ditolak_relawan', 'berjalan', 'selesai')),
  catatan_relawan TEXT,
  diputuskan_oleh TEXT,
  diputuskan_at TIMESTAMPTZ,
  progres_catatan TEXT,
  progres_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tugas_id, relawan_id)
);

CREATE TABLE IF NOT EXISTS pesan_wa (
  id BIGSERIAL PRIMARY KEY,
  penugasan_id TEXT NOT NULL REFERENCES penugasan(id) ON DELETE CASCADE,
  isi_pesan TEXT NOT NULL,
  tautan_wa TEXT NOT NULL,
  dibuat_oleh TEXT NOT NULL,
  dibuat_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS skor_snapshot (
  id BIGSERIAL PRIMARY KEY,
  lembar_id TEXT,
  kec_code TEXT NOT NULL,
  pintu INT NOT NULL,
  x_paparan DOUBLE PRECISION NOT NULL,
  r_norm DOUBLE PRECISION NOT NULL,
  r_tingkat TEXT NOT NULL CHECK (r_tingkat IN ('tinggi', 'sedang', 'rendah')),
  l_keterlambatan DOUBLE PRECISION NOT NULL,
  v_ada BOOLEAN NOT NULL,
  skala_sk JSONB NOT NULL,
  jangkar JSONB NOT NULL,
  dihitung_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS uji_mundur_dampak (
  id BIGSERIAL PRIMARY KEY,
  kejadian TEXT NOT NULL,
  kab_name TEXT NOT NULL,
  rumah_rusak INT,
  penduduk INT,
  intensitas_guncangan DOUBLE PRECISION,
  jarak_episentrum_km DOUBLE PRECISION,
  skor_inarisk DOUBLE PRECISION,
  sumber TEXT NOT NULL,
  tanggal_data DATE NOT NULL,
  status_sumber TEXT NOT NULL CHECK (status_sumber IN ('terverifikasi', 'sementara', 'simulasi'))
);

CREATE TABLE IF NOT EXISTS uji_emas_klausa (
  id BIGSERIAL PRIMARY KEY,
  volcano_code TEXT NOT NULL,
  noticenumber TEXT,
  klausa TEXT NOT NULL,
  label_kategori INT NOT NULL CHECK (label_kategori BETWEEN 1 AND 7),
  label_radius_km DOUBLE PRECISION,
  dilabeli_oleh TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS laporan_foto (
  photo_path TEXT PRIMARY KEY,
  mime_type TEXT NOT NULL,
  bytes BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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

-- Audit log hanya bisa ditambah (append-only)
CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $fn$
BEGIN
  RAISE EXCEPTION 'audit_logs bersifat append-only: % tidak diizinkan', TG_OP;
END;
$fn$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_audit_logs_append_only ON audit_logs;
CREATE TRIGGER trg_audit_logs_append_only
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();

CREATE INDEX IF NOT EXISTS idx_volcanoes_geom ON volcanoes USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_quake_studies_geom ON quake_studies USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_ground_movements_geom ON ground_movements USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_admin_areas_geom ON admin_areas USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_zone_samples_geom ON zone_samples USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_wilayah_paparan_geom ON wilayah_paparan USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_laporan_lapangan_geom ON laporan_lapangan USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_pengiriman_lembar ON pengiriman_konfirmasi (lembar_id);
CREATE INDEX IF NOT EXISTS idx_pengiriman_kab ON pengiriman_konfirmasi (kab_code);
CREATE INDEX IF NOT EXISTS idx_laporan_kab ON laporan_lapangan (kab_code);
CREATE INDEX IF NOT EXISTS idx_tugas_kab ON tugas_relawan (kab_code);
CREATE INDEX IF NOT EXISTS idx_penugasan_relawan ON penugasan (relawan_id);

-- Migrasi ringan untuk basis data yang dibuat sebelum kolom ini ada
ALTER TABLE tugas_relawan ADD COLUMN IF NOT EXISTS zona_sumber TEXT CHECK (zona_sumber IN ('magma', 'estimasi'));

-- Kejadian ditautkan ke lembar yang menampungnya (lembar baru, atau lembar aktif yang masih berlaku untuk
-- erupsi berulang dengan teks rekomendasi sama)
ALTER TABLE alert_events ADD COLUMN IF NOT EXISTS lembar_id TEXT REFERENCES lembar_rekomendasi(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_alert_events_lembar ON alert_events (lembar_id);
-- Satu kejadian sumber hanya dicatat sekali. Dibuat hanya bila belum ada duplikat, agar basis data lama tetap bisa dibuka.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM alert_events GROUP BY source_type, source_id HAVING COUNT(*) > 1) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS uq_alert_events_sumber ON alert_events (source_type, source_id);
  END IF;
END $$;
`;
