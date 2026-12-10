# KAMASI — Kabar MAGMA Siaga

> **Satu pintu informasi geohazard, cek kabar anti-hoaks, dan eskalasi keselamatan Sumatera Barat berbasis API resmi MAGMA Indonesia (PVMBG).**

## 1. Permasalahan yang Diselesaikan
Sumatera Barat menghadapi risiko geologi multidimensi (gunung api aktif seperti Marapi, Talang, Tandikat, Kerinci; gempa megathrust/sesar darat; tsunami pesisir; dan banjir lahar dingin/*galodo*). Informasi resmi sudah tersedia di **MAGMA Indonesia (PVMBG)**, tetapi sering tidak sampai ke warga dalam bentuk yang cepat dan kontekstual, sehingga memicu:
- Warga tidak tahu rumahnya berada di zona bahaya dan tidak memahami level/rekomendasi gunung api;
- Hoaks dan video lama viral di WhatsApp saat krisis;
- Pendataan korban pascabencana lambat dan wilayah terisolasi berisiko luput dari penyisiran.

## 2. Fitur Utama (Hulu → Tengah → Hilir)
- **Situasi & Peta Geohazard Sumbar (`/`)**: status 4 gunung api Sumbar (salinan verbatim PVMBG), peta interaktif **Leaflet + OpenStreetMap** (dengan arsitektur adapter siap migrasi ke **Mapbox**), **Cek Risiko Lokasi Saya (H1)** via `my-location` + TES Padang terdekat, serta feed VEN, VONA, kajian gempa/tsunami, gerakan tanah, laporan khusus/klarifikasi hoaks, rekomendasi teknis (`rektek`), dan **Barometer Klaim (L5)**.
- **Simulator Kamasi (`/simulator`)**: antarmuka percakapan ala WhatsApp (`ChannelAdapter`) dengan menu interaktif, **Cek Kabar Rule-Based (T1)** lengkap dengan **Kartu Bukti PNG (1080×1350)** siap sebar (*counter-forward*), langganan **Pantau (H5)**, panduan **Siap Siaga (H3)**, dan form **Safety Check-in (L2)** berlabel `SIMULASI`.
- **Ruang Kerja Staf (`/dashboard`)**: autentikasi wajib (`scrypt` + HMAC cookie session) & RBAC untuk:
  - **Relawan (`scope_kab`)**: antrean verifikasi lapangan, pencatatan kondisi akses jalan (`Lancar` / `Terbatas` / `Terputus`), dan unggah foto bukti tervalidasi (*magic bytes* JPEG/PNG ≤ 5 MB).
  - **Admin Pemerintah**: hanya melihat data terverifikasi operasional, memantau **Coverage Gap BPS × MAGMA** untuk mendeteksi kecamatan sunyi sinyal (**Prioritas Tim Sisir**), **Skor Prioritas Transparan** dengan 5 slider uji sensitivitas bobot, tindak lanjut resmi, ekspor CSV, dan **Audit Trail**.
- **Metodologi & Kepatuhan (`/metodologi`)**: dokumentasi rumus, pemakaian endpoint MAGMA, dan catatan tata kelola data.

## 3. Pemanfaatan API MAGMA & Proxy Keamanan
- Seluruh permintaan ke `vsi.esdm.go.id` berjalan **di sisi server** (`src/lib/magma/` & Route Handlers `/api/**`).
- **Login Guard**: token disimpan di database SQLite (`api_credentials`), login dibatasi maksimal 1×/jam.
- **Rate Limiter & Cache**: pembatasan ≤ 40 req/menit & ≤ 4.500 req/hari pada `/api/v2/**`, *circuit breaker* otomatis pada HTTP 429/5xx, serta cache lokal (`mylocation_cache` 4 desimal TTL 7 hari).
- **Mode Snapshot (`DATA_MODE=snapshot`)**: memuat snapshot resmi Postman MAGMA di `data/snapshot/magma_snapshot.json` sehingga aplikasi tetap berfungsi penuh dan patuh aturan atribusi meskipun kredensial dinonaktifkan pasca-masa pengembangan.

## 4. Arsitektur Peta (Leaflet sekarang, Mapbox di masa depan)
Komponen peta dibungkus di balik kontrak tunggal `GeohazardMapProps` (`src/components/map/types.ts`):
- `NEXT_PUBLIC_MAP_PROVIDER=leaflet` (default aktif, 100% open source BSD-2/ODbL).
- `NEXT_PUBLIC_MAP_PROVIDER=mapbox` mengarah ke `MapboxMapAdapter.tsx` untuk migrasi mudah di masa mendatang tanpa mengubah komponen dashboard/halaman.

## 5. Petunjuk Instalasi & Menjalankan Lokal
1. Salin konfigurasi contoh:
   ```bash
   cp .env.example .env.local
   ```
2. Pastikan `DATA_MODE=snapshot` (untuk demo aman tanpa kredensial) atau isi `MAGMA_APP_ID` dan `MAGMA_SECRET_KEY` lalu ubah `DATA_MODE=live`.
3. Pasang dependensi & jalankan aplikasi:
   ```bash
   npm install --legacy-peer-deps
   npm run dev
   ```
4. Buka `http://localhost:3000`.

### Akun Demo Ruang Kerja Staf (`/dashboard`)
- Relawan Agam & Bukittinggi: `relawan.agam@kamasi.local`
- Relawan Tanah Datar & Padang: `relawan.td@kamasi.local`
- Admin Pemerintah Sumbar: `pemerintah.sumbar@kamasi.local`
- Kata sandi default dev (lihat `DEMO_STAFF_PASSWORD` di `.env.example` / `.env.local`).

## 6. Atribusi & Disclaimer Wajib
- **Sumber data kebencanaan:** MAGMA Indonesia, PVMBG (Badan Geologi — Kementerian ESDM).
- **Peta dasar:** © OpenStreetMap contributors.
- **Disclaimer:** Kamasi **bukan kanal peringatan resmi PVMBG**. Seluruh status gunung api disalin langsung dari MAGMA tanpa penafsiran ulang. Data demo pada modul Hilir bersifat **SIMULASI** dan diberi label eksplisit.
