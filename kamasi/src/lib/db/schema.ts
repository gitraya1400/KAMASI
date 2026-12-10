export const SQLITE_SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS api_credentials (
  provider TEXT PRIMARY KEY,
  token TEXT,
  token_type TEXT DEFAULT 'Bearer',
  expired_at TEXT,
  last_login_attempt_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_state (
  job_name TEXT PRIMARY KEY,
  last_success_at TEXT,
  last_attempt_at TEXT,
  status TEXT NOT NULL DEFAULT 'idle',
  message TEXT,
  consecutive_errors INTEGER NOT NULL DEFAULT 0,
  circuit_open_until TEXT,
  daily_requests_date TEXT,
  daily_requests_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS volcanoes (
  code TEXT PRIMARY KEY,
  smithsonian_id INTEGER,
  name TEXT NOT NULL,
  kab TEXT,
  prov TEXT,
  elev_m REAL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  status_level INTEGER NOT NULL,
  status_text TEXT NOT NULL,
  status_since TEXT,
  has_vona INTEGER NOT NULL DEFAULT 0,
  var_url TEXT,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS var_reports (
  noticenumber TEXT NOT NULL,
  volcano_code TEXT NOT NULL,
  tanggal TEXT,
  author TEXT,
  visual_text TEXT,
  klimatologi_text TEXT,
  gempa_json TEXT,
  rekomendasi TEXT,
  share_url TEXT,
  photo_url TEXT,
  raw_payload TEXT,
  fetched_at TEXT NOT NULL,
  PRIMARY KEY (volcano_code, noticenumber)
);

CREATE TABLE IF NOT EXISTS vens (
  id TEXT PRIMARY KEY,
  volcano_code TEXT NOT NULL,
  volcano_name TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  local_datetime TEXT,
  tingkat_aktivitas TEXT,
  rekomendasi TEXT,
  visual_desc TEXT,
  instrumental_desc TEXT,
  foto_url TEXT,
  share_url TEXT,
  raw_payload TEXT,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vonas (
  uuid TEXT PRIMARY KEY,
  noticenumber TEXT UNIQUE NOT NULL,
  volcano_code TEXT NOT NULL,
  volcano_name TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  cu_code TEXT,
  prev_code TEXT,
  vch_summit REAL,
  vch_asl INTEGER,
  description TEXT,
  type TEXT,
  share_url TEXT,
  raw_payload TEXT,
  fetched_at TEXT NOT NULL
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
  is_hoax_clarification INTEGER NOT NULL DEFAULT 0,
  content_text TEXT,
  raw_payload TEXT,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quake_studies (
  id TEXT PRIMARY KEY,
  judul TEXT NOT NULL,
  occurred_at TEXT,
  local_datetime TEXT,
  magnitude REAL,
  kedalaman_km REAL,
  lat REAL,
  lon REAL,
  lokasi TEXT,
  kota_terdekat TEXT,
  berpotensi_tsunami INTEGER NOT NULL DEFAULT 0,
  rekomendasi_text TEXT,
  deskripsi_text TEXT,
  share_url TEXT,
  raw_payload TEXT,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ground_movements (
  id TEXT PRIMARY KEY,
  judul TEXT NOT NULL,
  local_datetime TEXT,
  lat REAL,
  lon REAL,
  provinsi TEXT,
  kabupaten_kota TEXT,
  kecamatan TEXT,
  kelurahan TEXT,
  kerentanan TEXT,
  rekomendasi TEXT,
  share_url TEXT,
  raw_payload TEXT,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS visuals (
  id TEXT PRIMARY KEY,
  volcano_code TEXT NOT NULL,
  volcano_name TEXT,
  station TEXT,
  sensor TEXT,
  captured_at TEXT,
  image_url TEXT,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS helicorders (
  scnl TEXT PRIMARY KEY,
  volcano_code TEXT NOT NULL,
  volcano_name TEXT,
  station TEXT,
  preview_url TEXT,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kv_cache (
  cache_key TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mylocation_cache (
  lat_r REAL NOT NULL,
  lng_r REAL NOT NULL,
  payload_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  PRIMARY KEY (lat_r, lng_r)
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  user_hash TEXT NOT NULL,
  kind TEXT NOT NULL,
  target_code TEXT NOT NULL,
  target_label TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS claim_barometer (
  id TEXT PRIMARY KEY,
  hazard_type TEXT NOT NULL,
  verdict TEXT NOT NULL,
  kab_name TEXT NOT NULL,
  is_simulation INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staff_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  scope_kab TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS victim_checkins (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL,
  user_label TEXT NOT NULL,
  channel TEXT NOT NULL,
  kec_code TEXT NOT NULL,
  kec_name TEXT NOT NULL,
  kab_name TEXT NOT NULL,
  status TEXT NOT NULL,
  family_count INTEGER NOT NULL DEFAULT 1,
  vulnerable_flags TEXT NOT NULL,
  urgent_needs TEXT NOT NULL,
  notes TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending',
  verified_by TEXT,
  access_condition TEXT NOT NULL DEFAULT 'Belum Diketahui',
  evidence_photo_path TEXT,
  gov_status TEXT NOT NULL DEFAULT 'Menunggu Verifikasi',
  is_simulation INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  verified_at TEXT
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT,
  created_at TEXT NOT NULL
);
`;
