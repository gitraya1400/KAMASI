# Daftar Komponen Perangkat Lunak & Dataset (Dependencies)

Seluruh komponen runtime, library, framework, basis data, dan dataset dalam proyek Kamasi menggunakan komponen **open source** atau data publik dengan atribusi yang jelas (Pasal 10 Ketentuan Teknis MAGMA API Hackathon 2026).

## 1. Library & Framework Runtime (`package.json`)

| Nama | Versi | Sumber | Lisensi | Kegunaan |
|---|---|---|---|---|
| `next` | `16.5.1` | npm (`nextjs.org`) | MIT | Framework full-stack App Router (SSR & API Proxy) |
| `react` & `react-dom` | `19.3.1` | npm (`react.dev`) | MIT | Pustaka antarmuka pengguna |
| `leaflet` | `1.9.4` | npm (`leafletjs.com`) | BSD-2-Clause | Peta interaktif web (aktif saat ini) |
| `zod` | `4.6.7` | npm (`zod.dev`) | MIT | Validasi skema input API & keamanan |
| `lucide-react` | `0.511.0` | npm (`lucide.dev`) | ISC | Ikon antarmuka |
| `tailwindcss` | `4.3.3` | npm (`tailwindcss.com`) | MIT | Utilitas styling CSS |
| Node.js `node:sqlite` | Bawaan Node v22 | Node.js Core | MIT | Basis data SQLite lokal zero-setup (pengembangan) |
| PostgreSQL + PostGIS (opsional Docker) | `16-3.4-alpine` | Docker Hub (`postgis/postgis`) | PostgreSQL License / GPL-2.0 | Skema basis data produksi (`db/schema.postgres.sql`) |

## 2. Layanan Peta & Dataset Eksternal

| Nama | Sumber | Lisensi / Ketentuan | Catatan |
|---|---|---|---|
| Data Kebencanaan Geologi | MAGMA Indonesia — PVMBG (`https://vsi.esdm.go.id/data`) | Atribusi wajib: *"Sumber: MAGMA Indonesia, PVMBG"* | Digunakan melalui backend proxy & snapshot resmi Postman |
| OpenStreetMap Tiles | OpenStreetMap Contributors | ODbL | Wajib atribusi *"© OpenStreetMap contributors"* |
| Referensi Shelter Padang | Daftar TES BPBD Kota Padang & Publikasi Resmi Pemko Padang (`data/shelters/shelters_padang.json`) | Referensi Publik Non-MAGMA | Ditandai eksplisit *"Bukan data MAGMA"* |
| Gazetteer & Baseline Penduduk Sumbar | Proyeksi/Publikasi BPS Sumbar (baseline demo kecamatan di `data/gazetteer/sumbar_areas.json`) | Baseline Demo | Disiapkan agar mudah diganti dengan ekspor CSV resmi BPS |
| Data Simulasi Hilir | Tim Kamasi (`data/seed_sim/hilir_demo.json`) | Internal Simulasi | Seluruhnya bertanda `is_simulation: true` |

*(Catatan: `MapboxMapAdapter.tsx` hanya berupa antarmuka cadangan untuk migrasi pasca-kompetisi dan tidak mengaktifkan layanan proprietary selama mode kompetisi berlangsung.)*
