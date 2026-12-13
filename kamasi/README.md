# KOMPAK: panduan teknis

Ringkasan proyek, peran, alur kerja, dan tech stack ada di [README utama](../README.md). Dokumen ini berisi cara menjalankan, akun demo, mode data, pengujian, dan struktur kode.

**Jalur cepat tindak lanjut rekomendasi mitigasi bencana geologi.** Rekomendasi resmi PVMBG dari MAGMA Indonesia diteruskan ke kontak pemerintah daerah. Konfirmasinya dilacak (diterima → ditindaklanjuti → selesai) dan dieskalasi bila terlambat. Relawan dihubungkan lewat tugas yang aman dari zona larangan.

> KOMPAK **bukan kanal peringatan resmi PVMBG** dan tidak menerbitkan atau mengubah status bencana. Sumber data kebencanaan: **MAGMA Indonesia, PVMBG (Badan Geologi, Kementerian ESDM)**. Akun, kontak, dan laporan di demo ini berlabel **SIMULASI**.

Dibuat untuk MAGMA API Hackathon 2026.

**Cakupan: seluruh Indonesia.**
- 69 gunung api yang dipantau PVMBG, ditambah kejadian gerakan tanah dan kajian gempa di semua provinsi.
- Wilayah: 34 provinsi, 514 kab/kota, 7.061 kecamatan, dengan kode BPS.
- Penduduk per kecamatan diambil dari WorldPop 2026 (ESTIMASI).
- Penduduk per kelas KRB dihitung dari titik sampel MAGMA (ESTIMASI).
- Setiap kab/kota dan provinsi punya kontak SIMULASI.
- Akun demo untuk masuk ada di Sumatera Barat.
- Sumber data dan caranya: [`data/gazetteer/README.md`](data/gazetteer/README.md).

---

## Halaman dan peran

| Halaman | Rute | Peran | Isi |
|---|---|---|---|
| Masuk | `/masuk` | Semua | Mulai Auto-Demo, pilih peran demo (satu klik), atau masuk dengan email |
| Peta & Antrean | `/peta` | ESDM (semua wilayah), Pemda (wilayahnya + aksi) | Peta berwarna menurut prioritas, antrean terurut, kartu lima unsur, tombol T1/T2/T3, ringkasan 1 halaman |
| Penugasan | `/penugasan` | Pemda | Buat tugas relawan dengan cek zona larangan, pesan WhatsApp (`wa.me`) |
| Dasbor | `/dasbor` | ESDM, Pemda | Progres tindak lanjut wilayah, peringkat respon, dan verifikasi laporan lapangan |
| Portal Relawan | `/relawan` | Relawan (HP) | Tugas aktif, batas zona, laporan lapangan dengan foto (EXIF dihapus) |
| Pengaturan | `/admin` | Admin | Kontak daerah, wilayah & nomor WA, batas waktu τ, jejak audit + ekspor CSV |

`/` mengarahkan ke `/masuk` atau ke halaman utama sesuai peran.

## Menjalankan dengan Docker (disarankan)

Butuh Docker Desktop / Docker Engine dengan Compose v2.

```bash
cd kamasi
cp .env.example .env.local      # ganti AUTH_SECRET dan PHONE_PEPPER dengan string acak
echo "NEXT_PUBLIC_MAPBOX_TOKEN=pk.isi_token_anda" > .env.production   # token peta, dibaca saat build
docker compose up --build
```

Buka <http://localhost:3000>, lalu pilih peran di halaman **Masuk**.

- Basis data PostgreSQL 16 + PostGIS dibuat otomatis (port host `5433`). Saat pertama kali jalan, aplikasi mengisi data dari snapshot MAGMA dan data demo SIMULASI.
- Bawaan `DATA_MODE=snapshot`: tidak perlu kredensial MAGMA dan tidak memanggil API MAGMA.
- `DEMO_QUICK_LOGIN=true` di `.env.example` menyalakan masuk satu klik dan Auto-Demo di dalam Docker. Isi `false` untuk penggunaan sungguhan.
- Token Mapbox (`NEXT_PUBLIC_MAPBOX_TOKEN`) ditanam ke kode saat build, sedangkan `.env.local` tidak ikut ke image Docker. Karena itu token diisi di `.env.production`.

## Menjalankan untuk pengembangan

Butuh Node.js 20 atau 22.

```bash
cd kamasi
cp .env.example .env.local       # isi NEXT_PUBLIC_MAPBOX_TOKEN agar peta tampil
docker compose up -d postgres    # hanya basis data
npm install
npm run dev
```

## Akun demo (SIMULASI)

Sandi semua akun: nilai `DEMO_STAFF_PASSWORD` di `.env.local` (bawaan `siaga-ops-2026`). Di halaman Masuk cukup klik kartu peran.

| Peran | Email | Wilayah kerja |
|---|---|---|
| ESDM | `esdm.pvmbg@siagaops.local` | Semua wilayah |
| Pemda | `pemda.agam@siagaops.local` | Agam, Bukittinggi, Padang Panjang |
| Pemda | `pemda.tanahdatar@siagaops.local` | Tanah Datar, Padang, Solok, Solok Selatan |
| Relawan | `relawan.agam@siagaops.local` | Agam, Bukittinggi |
| Relawan | `relawan.td@siagaops.local` | Tanah Datar, Padang Panjang |
| Relawan | `relawan.padang@siagaops.local` | Padang |
| Relawan | `relawan.sumbar@siagaops.local` | Agam, Solok, Tanah Datar, Bukittinggi, Padang, Padang Panjang |
| Admin | `admin@siagaops.local` | - |

Data demo bisa diulang dari awal lewat tombol **Demo → Ulang skenario** (peran ESDM). Data MAGMA dan jejak audit tidak ikut terhapus.

## Data MAGMA: snapshot dan live

| Mode | Perilaku |
|---|---|
| `DATA_MODE=snapshot` (bawaan) | Membaca `data/snapshot/magma_snapshot.json` (diambil 12 Des 2026 06.26 UTC dari MAGMA Open API v2). Demo stabil tanpa login ke MAGMA |
| `DATA_MODE=live` | Isi `MAGMA_APP_ID` dan `MAGMA_SECRET_KEY` di `.env.local`. Worker memanggil API sesuai jadwal, mendeteksi perubahan, dan membentuk lembar baru. Login MAGMA maksimal 1×/jam; batas lokal 40 permintaan/menit dan 4.500/hari |

Memperbarui snapshot (mode live, peran ESDM/Admin): `POST /api/admin/snapshot`. Berkas lama disimpan sebagai `magma_snapshot.<tanggal>.bak.json` (diabaikan git).

## Pengujian

```bash
npm test             # uji unit: aturan usulan B (termasuk uji mutasi), uji mundur, statistik
npm run test:e2e     # uji ujung-ke-ujung terhadap server yang sedang berjalan (bawaan http://localhost:3000)
npm run lint
```

`test:e2e` memeriksa akses per peran, cakupan wilayah, urutan antrean, penolakan origin asing dan isian salah, guardrail zona, aturan usulan B, dan ekspor audit. Uji ini hanya membaca data; yang tertinggal hanya catatan "Masuk (demo)" di jejak audit. Atur alamat lain dengan `TEST_BASE_URL`.

## Dokumentasi

| Dokumen | Isi |
|---|---|
| [`docs/METODOLOGI.md`](docs/METODOLOGI.md) | Rekomendasi A/B, skor R/L/V, guardrail zona, pengukuran M1–M6 dan hasilnya, keterbatasan |
| [`docs/API_USAGE_MAGMA.md`](docs/API_USAGE_MAGMA.md) | Endpoint MAGMA yang dipakai, jadwal, kuota, cache |
| [`docs/SECURITY_AUDIT.md`](docs/SECURITY_AUDIT.md) | Kontrol keamanan dan hasil pemindaian kerentanan dependensi (`npm audit`, `pip-audit`) |
| [`docs/DEPENDENCIES.md`](docs/DEPENDENCIES.md) | Pustaka, layanan, dan dataset beserta lisensinya |
| [`docs/AI_USAGE.md`](docs/AI_USAGE.md) | Penggunaan asisten AI selama pengembangan |

## Struktur kode

```
kamasi/
├─ src/app/            halaman (masuk, peta, penugasan, dasbor, relawan, admin) dan API (/api/**)
├─ src/components/     komponen per halaman + komponen bersama (ui/)
├─ src/lib/magma/      klien MAGMA (token, kuota, pemutus sirkuit), ekspor snapshot
├─ src/lib/pipeline/   worker terjadwal dan deteksi perubahan → lembar
├─ src/lib/siagaops/   skor R/L/V, ekstraktor rekomendasi, matriks Permen ESDM 15/2011
├─ src/lib/ops/        antrean, eskalasi τ, zona, penugasan, pesan WA, audit, admin
├─ src/lib/eval/       pemeriksa aturan usulan B, uji mundur, set uji emas
├─ src/lib/copilot/    Auto-Demo Co-Pilot: naskah interlude dan sandbox di cache browser
├─ data/               snapshot MAGMA, gazetteer, data uji mundur, kandidat uji emas
├─ db/                 skema PostgreSQL/PostGIS
├─ scripts/            uji emas (TypeScript) dan pengolah gazetir/WorldPop (Python, requirements.txt)
└─ tests/              uji unit dan uji ujung-ke-ujung
```

## Atribusi dan lisensi

- Data kebencanaan geologi: **MAGMA Indonesia, PVMBG** (Badan Geologi, Kementerian ESDM).
- Peta dasar: © Mapbox, © OpenStreetMap contributors.
- Penduduk: WorldPop (www.worldpop.org), CC BY 4.0.
- Lisensi kode: **belum ditetapkan**. Menunggu arahan panitia (MIT atau Apache-2.0).
