# Komponen dan Dataset

Semua pustaka, layanan, dan dataset yang dipakai KOMPAK beserta lisensi atau ketentuannya.

## Pustaka runtime (`package.json`)

| Nama | Versi | Lisensi | Kegunaan |
|---|---|---|---|
| `next` | 16.5.1 | MIT | Framework web (App Router, rute API di server) |
| `react`, `react-dom` | 19.3.1 | MIT | Antarmuka |
| `pg` | 8.23.1 | MIT | Klien PostgreSQL |
| `mapbox-gl` | 3.37.0 | **Proprietary**: Mapbox Web SDK, tunduk pada Mapbox Terms of Service | Peta interaktif (lihat [Mapbox](#mapbox-komponen-proprietary)) |
| `zod` | 4.6.7 | MIT | Validasi isian API |
| `framer-motion` | 15.0.2 | MIT | Animasi antarmuka (Auto-Demo, transisi halaman) |
| `lucide-react` | 0.511.0 | ISC | Ikon |
| `clsx`, `tailwind-merge` | 2.1.1, 3.7.3 | MIT | Penggabungan kelas CSS |

## Pustaka pengembangan

| Nama | Lisensi | Kegunaan |
|---|---|---|
| `typescript` | Apache-2.0 | Bahasa & pemeriksa tipe; juga dipakai pemuat uji unit (`tests/ts-loader.mjs`) |
| `tailwindcss`, `@tailwindcss/turbopack` | MIT | Gaya CSS |
| `eslint`, `eslint-config-next` | MIT | Pemeriksa kode |
| `@types/*` | MIT | Definisi tipe |

## Infrastruktur

| Nama | Versi | Lisensi | Kegunaan |
|---|---|---|---|
| Node.js | 20 / 22 | MIT | Runtime |
| PostgreSQL | 16 | PostgreSQL License | Basis data |
| PostGIS (image `postgis/postgis:16-3.4-alpine`) | 3.4 | GPL-2.0 | Fungsi spasial (jarak, titik) |
| Docker / Docker Compose | - | Apache-2.0 | Menjalankan aplikasi + basis data |

## Layanan dan dataset

| Data | Sumber | Lisensi / ketentuan | Label di aplikasi |
|---|---|---|---|
| Status, VAR, VEN, VONA, gerakan tanah, kajian gempa, siaran pers, zona per titik, WMS | MAGMA Indonesia, PVMBG (`https://vsi.esdm.go.id/data`) | Ketentuan MAGMA API Hackathon 2026; atribusi wajib "MAGMA Indonesia, PVMBG" | NYATA |
| Peta dasar (style dan ubin) | Mapbox (style Mapbox Standard), data peta dari OpenStreetMap contributors | Mapbox Terms of Service; data OSM berlisensi ODbL. Atribusi "© Mapbox © OpenStreetMap" dan logo Mapbox tampil di peta | - |
| Permen ESDM 15/2011 (matriks tingkat × KRB), Permen ESDM 11/2016 (kelas KRB) | JDIH Kementerian ESDM | Dokumen hukum publik | Dikutip di kartu |
| Batas wilayah 34 provinsi, 514 kab/kota, 7.061 kecamatan (`data/gazetteer/`) | Indonesia COD-AB, HDX/OCHA, sumber BPS, batas 2020-04-01 (https://data.humdata.org/dataset/cod-ab-idn). Berkas mentah 219 MB di `data/raw/` (diabaikan git) | CC BY-IGO | NYATA |
| Penduduk per kecamatan dan per kelas KRB (`data/gazetteer/indonesia_*.csv`) | WorldPop + titik sampel MAGMA `my-location`; lihat `data/gazetteer/README.md` | CC BY 4.0 (WorldPop) + ketentuan MAGMA | ESTIMASI |
| Data uji mundur Gempa Flores 2026 (`data/ujimundur/`) | USGS (event us6000tkt2, PAGER), BNPB via ANTARA & media, BPS SP2020 via Wikipedia | Data publik; URL tiap angka dicatat di berkas | NYATA, bertanggal |
| Kontak daerah, akun, τ, laporan, tugas | Dibuat tim (`src/lib/db/seed.ts`) | Internal | SIMULASI |
| Penduduk per piksel 100 m, Indonesia 2026 (`data/worldpop/`, 6 potongan) | WorldPop Global2 R2025A v1, *constrained* | CC BY 4.0; atribusi "WorldPop (www.worldpop.org)" | ESTIMASI (model) |

**Penduduk di skor memakai WorldPop.** Raster dijumlahkan per kecamatan sekali (offline) oleh `scripts/bangun_gazetir_nasional.py`; aplikasi hanya membaca hasilnya di `data/gazetteer/`. Raster dipotong menjadi 6 berkas < 50 MB karena berkas aslinya (170 MB) melebihi batas GitHub; lihat [`data/worldpop/README.md`](../data/worldpop/README.md). Keterbatasan: [`METODOLOGI.md`](METODOLOGI.md) §6.

## Alat pengolah data (tidak dipakai aplikasi saat berjalan)

| Alat | Versi | Lisensi | Kegunaan |
|---|---|---|---|
| Python | 3.13 | PSF | Menjalankan skrip pengolah data |
| rasterio (membawa GDAL 3.12) | 1.5.2 | BSD-3-Clause (GDAL: MIT) | `scripts/potong_worldpop.py`, `bangun_gazetir_nasional.py`, `sampel_zona_krb.py` |
| geopandas | 1.1.4 | BSD-3-Clause | Membaca batas wilayah |
| pyogrio | 0.13.0 | MIT | Pembaca berkas geospasial untuk geopandas |

Versi lengkap yang dikunci, termasuk dependensi turunan (`numpy`, `shapely`, `pandas`, `pyproj`, `certifi`, dan lainnya), ada di [`scripts/requirements.txt`](../scripts/requirements.txt). Hasil pemindaian kerentanannya ada di [`SECURITY_AUDIT.md`](SECURITY_AUDIT.md) §1.

## Mapbox (komponen proprietary)

Peta di halaman Peta & Antrean, Penugasan, dan Portal Relawan memakai pustaka Mapbox GL JS v3 dan layanan peta Mapbox. Keduanya **bukan open source**, dan ini satu-satunya komponen proprietary yang aktif di KOMPAK.

| Aspek | Keterangan |
|---|---|
| Lisensi | `mapbox-gl` versi 2 ke atas memakai lisensi Mapbox Web SDK: boleh dipakai dan diubah hanya bersama produk Mapbox, dengan akun Mapbox aktif, sesuai Mapbox Terms of Service |
| Biaya | Akun Mapbox punya kuota gratis pemuatan peta per bulan; pemakaian di atas kuota berbayar |
| Token | Token publik Mapbox (`pk.`) di `NEXT_PUBLIC_MAPBOX_TOKEN`, disimpan di `.env.local` atau `.env.production` (diabaikan git). Token publik hanya punya izin baca dan dapat dibatasi ke domain aplikasi lewat URL restriction di akun Mapbox |
| Atribusi | Logo Mapbox dan "© Mapbox © OpenStreetMap" tetap tampil di peta (`attributionControl` aktif) |
| Data yang dikirim | Browser hanya memuat style dan ubin dari Mapbox. Data operasional KOMPAK (lembar, laporan, kontak, lokasi tugas) digambar di browser dan tidak dikirim ke Mapbox |
| Tanpa token | Peta tidak tampil dan diganti pesan bahwa token belum diisi; fitur lain (antrean, aksi tahap, penugasan, dasbor, laporan relawan) tetap berjalan |

Selain Mapbox tidak ada layanan berbayar atau proprietary yang aktif. Pesan WhatsApp memakai tautan `wa.me` biasa, bukan WhatsApp Cloud API.
