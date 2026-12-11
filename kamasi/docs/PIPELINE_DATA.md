# Arsitektur Pipeline Data Lengkap — KAMASI

Dokumen ini menjelaskan alur data *end-to-end* Kamasi dari sumber resmi **MAGMA Indonesia (PVMBG)** & data referensi (**BPS / TES Padang / OpenStreetMap**) hingga ke antarmuka publik, simulator WhatsApp, ruang kerja staf, dan Mode Snapshot.

## 1. Diagram Alur Pipeline Data

```mermaid
flowchart LR
    subgraph SRC["1. Sumber Data Resmi & Referensi"]
        M1["MAGMA /api/v2/*<br/>(Bearer JWT, <=40/mnt)"]
        M2["MAGMA /api/public/cap/feed<br/>(Atom XML, 0 kuota v2)"]
        M3["MAGMA my-location & WMS<br/>(Publik)"]
        REF["BPS Baseline + TES Padang + OSM"]
    end

    subgraph ING["2. Ingestion, Guard & Provenance (src/lib/magma + pipeline/jobs.ts)"]
        LG["Login Guard (<=1x/jam)<br/>+ Token DB + Rate Limiter<br/>+ Circuit Breaker"]
        WK["Worker Scheduler (instrumentation.ts)<br/>+ Single-Flight Lock + SWR Hook"]
        RAW["magma_raw (SHA-256 + payload)<br/>+ Sanitasi HTML Anti-XSS"]
    end

    subgraph STR["3. Penyimpanan Terstruktur (SQLite / PostgreSQL)"]
        T_M["volcanoes, var_reports, vens,<br/>vonas, press_releases, quake_studies,<br/>ground_movements, visuals, helicorders"]
        T_G["admin_areas, bps_population,<br/>zone_samples, mylocation_cache"]
        T_O["volcano_status_history, alert_events,<br/>alert_deliveries, claims_log, claim_barometer,<br/>incidents, victim_checkins, audit_logs"]
    end

    subgraph ENG["4. Mesin Pemrosesan & Real-Time"]
        CD["Change Detector<br/>(Level berubah, VEN/VONA baru)"]
        CL["Cek Kabar Rule-Based (T1)<br/>(0.40 Lok + 0.30 Wkt + 0.30 Det)"]
        AN["Analytics L1/L4/L5<br/>(Exposure Bounds + Coverage Gap + Priortas)"]
        BUS["EventBus + SSE (/api/stream)<br/>(Real-time push, 0 beban tambahan MAGMA)"]
    end

    subgraph OUT["5. Konsumen & Mode Penilaian"]
        UI1["Dashboard Publik & Peta Leaflet"]
        UI2["Simulator WA + Kartu PNG"]
        UI3["Ruang Kerja Relawan & Pemerintah"]
        SNAP["Exporter Mode Snapshot<br/>(/api/pipeline/snapshot)"]
    end

    M1 --> LG --> WK --> RAW --> T_M
    M2 --> WK
    M3 --> T_G
    REF --> T_G
    T_M --> CD --> T_O --> BUS
    T_M --> CL --> T_O --> BUS
    T_G --> AN
    T_O --> AN
    BUS --> UI1 & UI2 & UI3
    T_M --> SNAP
```

---

## 2. Tahapan Pipeline (Stage 1 – Stage 6)

### Stage 1 — Pengambilan Data & Kontrol Kuota (`src/lib/magma/client.ts`, `src/lib/pipeline/jobs.ts`)
- **Single-Flight Lock:** mencegah panggilan ganda ke MAGMA bila banyak permintaan datang bersamaan.
- **Login Guard:** `POST /api/login/stakeholder` maksimal 1×/jam; token disimpan persisten di `api_credentials`.
- **Rate Limiter & Circuit Breaker:** membatasi `/api/v2/*` di angka aman **≤ 40 req/menit** dan **≤ 4.500 req/hari** (di bawah batas resmi 60/menit & 5.000/hari), menghormati `Retry-After`, serta menjeda 10 menit bila 3× berturut-turut menerima 429/5xx.
- **Jadwal Worker (`src/instrumentation.ts` saat `DATA_MODE=live`):**
  1. `cap_poll` (60 detik): membaca `/api/public/cap/feed` (0 kuota v2). Bila menemukan `VEN`/`VONA` yang belum ada di DB, langsung memicu `ingest_latest`.
  2. `ingest_latest` (5 menit): `ven`, `vona`, `earthquake-tsunami`, `ground-movement` (`/page=1`).
  3. `ingest_status` (15 menit): `volcano/list`, `geohazard-dashboard/rektek`, `statistics`.
  4. `ingest_var_ref` (60 menit): `volcano/var`, `press-release` (detail hanya untuk klarifikasi hoaks / Sumbar agar hemat kuota & `hit`), `visual`, `helicorder`.
  5. `ingest_area` (sekali/mingguan): `area/provinces/13/cities` & `/districts`.
- **Stale-While-Revalidate (SWR):** saat `DATA_MODE=live`, request pembacaan (`/api/overview`) memicu `triggerSwrRefreshIfStale()` secara non-blocking bila data lebih tua dari 60 detik.

### Stage 2 — Provenance, Sanitasi, & Normalisasi
- Setiap batch respons mentah dicatat ke `magma_raw` beserta hash `sha256` dan `fetched_at`.
- HTML pada `press-release`, `quake_studies`, dan `ground_movements` dibersihkan melalui `stripHtmlToText()` sebelum disimpan & dirender tanpa `dangerouslySetInnerHTML`.
- Koordinat `my-location` dibulatkan 4 desimal dan di-cache selama 7 hari di `mylocation_cache`.

### Stage 3 — Deteksi Perubahan & Real-Time Bus (`src/lib/pipeline/changeDetector.ts`, `bus.ts`)
- Setiap perubahan `status_level` gunung api tercatat di `volcano_status_history` dan memicu `alert_events` (`LEVEL_CHANGE`).
- Entri baru `VEN`, `VONA`, `QUAKE` (Sumbar / berpotensi tsunami), dan `GROUNDMOVE` (Sumbar) dicatat di `alert_events`.
- Pencocokan pelanggan aktif (`subscriptions`) menggunakan deduplikasi `(event_id, subscription_id)` dan batas maks 10 notifikasi/jam/pengguna (`alert_deliveries`), lalu disiarkan ke browser via **Server-Sent Events (`GET /api/stream`)**.

### Stage 4 — Mesin Analitik & Verifikasi (`claims/verify.ts`, `hilir/analytics.ts`, `pipeline/geoBatch.ts`)
- **Cek Kabar (T1):** ekstraksi rule-based + skoring `0.40·Lokasi + 0.30·Waktu + 0.30·Detail` + pencatatan anonim ke `claims_log` & `claim_barometer` (ambang privasi `< 5` digabung ke `"Lainnya"`).
- **L1 Exposure & L4 Prioritas:** menggabungkan `bps_population` dengan `zone_samples` (sampling 3×3 titik per kecamatan, berjeda ≥ 3,1 detik saat `live`) untuk menghitung `frac_zona`, kisaran paparan (`exposed_lower` – `exposed_upper`), `coverage_gap_ratio`, penanda `"Prioritas Tim Sisir"`, serta skor dekomposisi 5 variabel.

### Stage 5 — Observabilitas & Mode Snapshot (`GET /api/pipeline/status`, `/api/pipeline/snapshot`)
- Admin dapat memantau status seluruh job, sisa kuota harian, jumlah baris 23 tabel, log `sha256`, serta mengekspor snapshot bebas kredensial (`kamasi-magma-snapshot.json`) atau memicu simulasi insiden (`POST /api/pipeline/simulate-event`) berlabel `SIMULASI`.
