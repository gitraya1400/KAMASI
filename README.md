<p align="center">
  <img src="kamasi/public/images/logo-kompak.png" alt="Logo KOMPAK" width="200">
</p>

<h1 align="center">KOMPAK</h1>

<p align="center">
  <b>Koordinasi Operasional Mitigasi dan Penanganan Aksi Kebencanaan</b><br>
  Jalur cepat tindak lanjut rekomendasi mitigasi bencana geologi, dari PVMBG ke pemerintah daerah dan relawan
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white" alt="Next.js 16.5">
  <img src="https://img.shields.io/badge/React-19.3-149ECA?logo=react&logoColor=white" alt="React 19.3">
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5">
  <img src="https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4.3">
  <img src="https://img.shields.io/badge/Mapbox_GL_JS-3.37-000000?logo=mapbox&logoColor=white" alt="Mapbox GL JS 3.37">
  <br>
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL 16">
  <img src="https://img.shields.io/badge/PostGIS-3.4-2F6792" alt="PostGIS 3.4">
  <img src="https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white" alt="Node.js 22">
  <img src="https://img.shields.io/badge/Docker_Compose-v2-2496ED?logo=docker&logoColor=white" alt="Docker Compose v2">
  <img src="https://img.shields.io/badge/Zod-4-3E67B1?logo=zod&logoColor=white" alt="Zod 4">
  <img src="https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white" alt="Python 3.13">
  <br>
  <img src="https://img.shields.io/badge/Data-MAGMA_Open_API_v2-E99A27" alt="Data MAGMA Open API v2">
  <img src="https://img.shields.io/badge/MAGMA_API_Hackathon-2026-17365D" alt="MAGMA API Hackathon 2026">
  <a href="kamasi/docs/SECURITY_AUDIT.md"><img src="https://img.shields.io/badge/npm_audit-0_kerentanan-26966F" alt="npm audit 0 kerentanan"></a>
  <a href="kamasi/docs/SECURITY_AUDIT.md"><img src="https://img.shields.io/badge/pip--audit-0_kerentanan-26966F" alt="pip-audit 0 kerentanan"></a>
</p>

<p align="center">
  <a href="#masalah-dan-solusi">Masalah</a> |
  <a href="#peran-dan-fitur">Fitur</a> |
  <a href="#alur-kerja">Alur</a> |
  <a href="#tech-stack">Stack</a> |
  <a href="#mulai-cepat">Mulai cepat</a> |
  <a href="#dokumentasi">Dokumentasi</a>
</p>

> [!IMPORTANT]
> KOMPAK **bukan kanal peringatan resmi PVMBG** dan tidak menerbitkan atau mengubah status bencana. Sumber data kebencanaan: **MAGMA Indonesia, PVMBG** (Badan Geologi, Kementerian ESDM). Akun, kontak, dan laporan di demo ini berlabel **SIMULASI**.

## Masalah dan solusi

| Masalah | Solusi KOMPAK |
|---|---|
| Rekomendasi PVMBG lambat sampai ke daerah | Setiap rekomendasi resmi baru menjadi lembar tindak lanjut yang langsung masuk antrean Pemda wilayahnya, diurutkan menurut risiko paparan penduduk |
| Relawan bergerak tanpa terhubung | Pemda membuat tugas relawan yang dicek terhadap zona larangan, lalu mengirim pesan WhatsApp terarah berisi rekomendasi resmi dan tautan lapor |
| Tindak lanjut belum terukur | Empat tahap dicatat waktunya (T0 terbit, T1 diterima, T2 tindak lanjut awal, T3 selesai), dieskalasi bila melewati batas waktu, dan semua aksi masuk jejak audit yang tidak bisa diubah |

## Peran dan fitur

| | Peran | Yang dilakukan | Halaman |
|:---:|---|---|---|
| <img src="kamasi/public/maskot/esdm.webp" alt="Maskot ESDM" width="64"> | **ESDM (PVMBG)** | Memantau peta nasional 69 gunung api, antrean prioritas, kartu rekomendasi lima unsur, dan memverifikasi laporan lapangan | `/peta`, `/dasbor` |
| <img src="kamasi/public/maskot/pemda.webp" alt="Maskot Pemda" width="64"> | **Pemda / BPBD** | Mengonfirmasi tahap T1 sampai T3, membuat tugas relawan dengan cek zona larangan, dan mengirim pesan WhatsApp | `/peta`, `/penugasan`, `/dasbor` |
| <img src="kamasi/public/maskot/relawan.webp" alt="Maskot Relawan" width="64"> | **Relawan** | Melihat tugas aktif dan batas zona KRB di HP, lalu mengirim laporan foto (metadata EXIF dibuang) | `/relawan` |
| <img src="kamasi/public/maskot/admin.webp" alt="Maskot Admin" width="64"> | **Admin** | Mengelola kontak daerah dan batas waktu τ, membaca jejak audit, dan mengekspornya ke CSV | `/admin` |

**Auto-Demo Co-Pilot.** Tekan **Mulai Auto-Demo** di halaman masuk. Maskot memainkan alur lengkap ESDM, Pemda, Relawan, dan Admin dalam 10 langkah dengan interlude penjelasan di setiap babak. Semua aksi demo berjalan di cache browser, jadi database tidak berubah.

## Alur kerja

```mermaid
flowchart LR
    A["MAGMA Open API v2<br/>PVMBG"] --> B["Lembar rekomendasi<br/>T0"]
    B --> C["Pemda menerima<br/>T1"]
    C --> D["Tindak lanjut awal<br/>T2"]
    D --> E["Penanganan selesai<br/>T3"]
    B -. "lewat batas waktu τ" .-> X["Pengingat<br/>dan eskalasi"]
    C --> R["Tugas relawan<br/>dan pesan WhatsApp"]
    R --> L["Laporan lapangan<br/>dari relawan"]
    L --> V["Verifikasi ESDM"]
```

Antrean diurutkan dengan skor **R** (risiko paparan penduduk per kelas KRB), lalu **L** (keterlambatan terhadap batas waktu τ). **V** menandai wilayah yang sudah punya laporan relawan terverifikasi. Rumus dan pengujiannya ada di [`METODOLOGI.md`](kamasi/docs/METODOLOGI.md).

## Tech stack

| Lapisan | Teknologi |
|---|---|
| Antarmuka | Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS 4, Framer Motion, Lucide |
| Peta | Mapbox GL JS 3, radius larangan PVMBG digambar sebagai lingkaran geodesik |
| Server | Route handler Next.js di Node.js 22, validasi isian dengan Zod, worker terjadwal di dalam proses, server-sent events |
| Basis data | PostgreSQL 16 + PostGIS 3.4, jejak audit append-only dijaga trigger |
| Sumber data | MAGMA Open API v2 (mode snapshot atau live), WorldPop 2026, batas wilayah COD-AB (BPS 2020) |
| Pengolahan data offline | Python 3.13, rasterio, geopandas ([`requirements.txt`](kamasi/scripts/requirements.txt)) |
| Infrastruktur | Docker, Docker Compose, output standalone Next.js |
| Kualitas | ESLint, uji unit, uji ujung-ke-ujung, `npm audit`, `pip-audit` |

## Cakupan data

- **69 gunung api** yang dipantau PVMBG, ditambah kejadian gerakan tanah dan kajian gempa di semua provinsi.
- **34 provinsi, 514 kab/kota, 7.061 kecamatan** dengan kode BPS.
- Penduduk per kecamatan dari WorldPop 2026 dan per kelas KRB dari titik sampel MAGMA (keduanya berlabel ESTIMASI).

## Mulai cepat

Butuh Docker dengan Compose v2 dan token publik Mapbox (`pk...`).

```bash
git clone https://github.com/gitraya1400/KAMASI.git
cd KAMASI/kamasi
cp .env.example .env.local        # ganti AUTH_SECRET dan PHONE_PEPPER dengan string acak
echo "NEXT_PUBLIC_MAPBOX_TOKEN=pk.isi_token_anda" > .env.production   # token peta, dibaca saat build
docker compose up --build
```

Buka <http://localhost:3000>, lalu tekan **Mulai Auto-Demo** atau pilih kartu peran. Basis data dan data demo dibuat otomatis saat pertama jalan. Bawaan `DATA_MODE=snapshot` tidak butuh kredensial MAGMA.

Mode pengembangan, akun demo, mode data live, dan cara menjalankan uji ada di [`kamasi/README.md`](kamasi/README.md).

## Dokumentasi

| Dokumen | Isi |
|---|---|
| [`kamasi/README.md`](kamasi/README.md) | Panduan teknis: menjalankan, akun demo, mode data, pengujian, struktur kode |
| [`METODOLOGI.md`](kamasi/docs/METODOLOGI.md) | Rekomendasi A dan B, skor R/L/V, guardrail zona, pengukuran M1 sampai M6, keterbatasan |
| [`API_USAGE_MAGMA.md`](kamasi/docs/API_USAGE_MAGMA.md) | Endpoint MAGMA yang dipakai, jadwal, kuota, cache |
| [`SECURITY_AUDIT.md`](kamasi/docs/SECURITY_AUDIT.md) | Kontrol keamanan dan hasil pemindaian kerentanan dependensi |
| [`DEPENDENCIES.md`](kamasi/docs/DEPENDENCIES.md) | Pustaka, layanan, dan dataset beserta lisensinya |
| [`AI_USAGE.md`](kamasi/docs/AI_USAGE.md) | Penggunaan asisten AI selama pengembangan |

## Atribusi data

- Data kebencanaan geologi: **MAGMA Indonesia, PVMBG** (Badan Geologi, Kementerian ESDM).
- Peta dasar: © Mapbox, © OpenStreetMap contributors.
- Penduduk: WorldPop (www.worldpop.org), CC BY 4.0.
- Batas wilayah: Indonesia COD-AB, HDX/OCHA, CC BY-IGO.
- Lambang daerah: Wikimedia Commons (lihat [`public/lambang/README.md`](kamasi/public/lambang/README.md)).

## Lisensi

Lisensi kode belum ditetapkan dan menunggu arahan panitia (MIT atau Apache-2.0).

<p align="center"><sub>Dibuat untuk MAGMA API Hackathon 2026</sub></p>
