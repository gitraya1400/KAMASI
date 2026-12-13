# Audit Keamanan SIAGA OPS

## 1. Pemindaian kerentanan dependensi

Dependensi dipindai dengan dua alat sesuai bahasanya: `npm audit` untuk aplikasi web (Node.js) dan `pip-audit` untuk skrip pengolah data (Python). Hasil mentah tiap pemindaian disimpan di [`docs/audit/`](audit/).

### Hasil terbaru (13 Des 2026)

| Cakupan | Alat | Paket diperiksa | Hasil |
|---|---|---|---|
| Aplikasi web, semua dependensi | `npm audit` (npm 10.8.2, Node.js 20.20.0) | 466 | **0 kerentanan** |
| Aplikasi web, runtime saja | `npm audit --omit=dev` | 38 | **0 kerentanan** |
| Skrip pengolah data Python (`scripts/requirements.txt`) | `pip-audit` 2.10.1 | 16 | 1 paket rentan, sudah diperbaiki; pindai ulang **0 kerentanan** |

### Temuan dan perbaikan

| Paket | Versi rentan | ID | Masalah | Perbaikan | Status |
|---|---|---|---|---|---|
| `certifi` (turunan `rasterio`) | 2026.2.25 | PYSEC-2026-4320, GHSA-6q48-6c7w-9gw2 | Bundel CA masih memuat root `emSign ECC Root CA - G3` yang kunci sertifikat perantaranya bocor, sehingga penyerang di jalur jaringan bisa memalsukan sertifikat HTTPS | Dinaikkan ke `certifi==2026.11.20` (perbaikan mulai 2026.10.18) | Selesai |

Risiko temuan ini rendah untuk aplikasi: `certifi` hanya dipakai skrip pengolah data yang dijalankan sekali secara offline, tidak ikut ke image Docker, dan tidak dipakai server saat berjalan.

### Bukti mentah

| Berkas | Isi |
|---|---|
| [`audit/npm-audit.txt`](audit/npm-audit.txt), [`audit/npm-audit.json`](audit/npm-audit.json) | `npm audit` semua dependensi |
| [`audit/npm-audit-runtime.json`](audit/npm-audit-runtime.json) | `npm audit --omit=dev` |
| [`audit/pip-audit-sebelum-perbaikan.txt`](audit/pip-audit-sebelum-perbaikan.txt), [`.json`](audit/pip-audit-sebelum-perbaikan.json) | `pip-audit` sebelum `certifi` dinaikkan |
| [`audit/pip-audit.txt`](audit/pip-audit.txt), [`audit/pip-audit.json`](audit/pip-audit.json) | `pip-audit` setelah perbaikan |

### Cara mengulang

```bash
cd kamasi
npm audit
npm audit --omit=dev

python -m pip install pip-audit
pip-audit -r scripts/requirements.txt --no-deps --disable-pip
```

`scripts/requirements.txt` sudah mengunci versi semua paket, termasuk dependensi turunannya, sehingga `pip-audit` cukup mencocokkan versi itu ke basis data kerentanan PyPI tanpa memasang paket.

### Riwayat pemindaian

| Tanggal | Perintah | Hasil |
|---|---|---|
| 13 Des 2026 | `npm audit`, `npm audit --omit=dev`, `pip-audit` | Lihat hasil terbaru di atas |
| 12 Des 2026 | `npm audit` (semua dependensi) | 0 kerentanan |
| 12 Des 2026 | `npm audit --omit=dev` (runtime saja) | 0 kerentanan |
| 10 Des 2026 | `npm audit` | `zod <4.6.6` (GHSA-mrhx-c7xc-m3w5) diperbaiki dengan `zod@4.6.7` |

## 2. Kontrol yang diterapkan

### Kredensial dan rahasia
- `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, `AUTH_SECRET`, `PHONE_PEPPER` hanya dibaca di server (`src/lib/env.ts`). Token MAGMA disimpan di basis data, tidak pernah dikirim ke browser.
- `.env*` diabaikan git dan `.dockerignore`; image Docker tidak memuat berkas env. `.env.example` tanpa nilai rahasia.
- Login MAGMA mengirim `app_id`/`secret_key` sebagai parameter URL (format dokumentasi MAGMA). URL login tidak dicatat ke log; pesan galat hanya memuat kode HTTP.

### Akses MAGMA
- Login maks. 1×/jam (klaim atomik di basis data + satu login bersama per proses). Batas 40 permintaan/menit dan 4.500/hari. Pemutus sirkuit pada 429/5xx dan `Retry-After` dihormati.
- Hanya endpoint dari dokumentasi resmi; tanpa pemindaian atau fuzzing.

### Autentikasi dan otorisasi
- Sandi disimpan dengan **scrypt** + salt. Sesi berupa cookie bertanda tangan **HMAC-SHA256**, `HttpOnly`, `SameSite=Lax`, `Secure` bila `COOKIE_SECURE=true` (wajib di HTTPS).
- Pembatasan percobaan masuk: 10 kegagalan per 15 menit → HTTP 429.
- Setiap rute API memanggil `requireApi(req, peran)`: tanpa sesi → 401, peran salah → 403. Permintaan yang mengubah data (POST/PATCH/PUT/DELETE) wajib **origin yang sama** (403 bila tidak).
- **Cakupan wilayah:** Pemda dan Relawan hanya membaca dan bertindak di kabupaten/kota wilayah kerjanya (`wilayah_kerja`). Contoh yang diuji: Pemda Agam tidak bisa mengonfirmasi atau membuat tugas di luar wilayahnya; foto laporan hanya bisa dibuka pelapor, ESDM, dan Pemda wilayahnya (selain itu 404).
- Masuk cepat demo (`/api/auth/demo`) hanya menerima ID akun demo yang terdaftar dan bisa dimatikan dengan `DEMO_QUICK_LOGIN=false`.

### Unggahan foto laporan
- Wajib login sebagai Relawan dan wajib centang persetujuan.
- Maks. 5 MB; tipe diperiksa dari **magic bytes** (JPEG/PNG), bukan dari nama berkas.
- Metadata **EXIF dibuang** (termasuk GPS dan merek ponsel) sebelum disimpan.
- Nama berkas acak (UUID), disimpan di `uploads/` di luar folder publik, disajikan lewat rute yang memeriksa hak akses.

### Masukan dan keluaran
- Semua isian API divalidasi dengan `zod`.
- HTML dari MAGMA (siaran pers, kajian gempa, gerakan tanah) dibersihkan menjadi teks; tidak ada `dangerouslySetInnerHTML`.
- Proxy media hanya meneruskan HTTPS ke host resmi MAGMA/PVMBG; proxy WMS memvalidasi parameter.
- Ekspor CSV jejak audit: sel diawali `= + - @` diberi petik agar tidak dieksekusi sebagai rumus spreadsheet.
- Pesan WhatsApp dibuat di server; server menolak pesan yang memuat teks usulan B.
- Header HTTP: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (kamera & mikrofon mati, lokasi hanya situs ini).

### Jejak audit
- `audit_logs` dijaga trigger basis data: **UPDATE dan DELETE ditolak** (append-only).
- Setiap perubahan oleh manusia maupun sistem dicatat: pelaku, peran, aksi, data sebelum, data sesudah, waktu. Nomor WA di jejak audit disamarkan (4 digit terakhir).
- Admin hanya bisa menonaktifkan kontak, tidak menghapus; kontak yang masih menjadi tujuan eskalasi kontak aktif tidak bisa dinonaktifkan.

## 3. Pengujian keamanan yang dijalankan

`npm run test:e2e` (41 langkah, lulus di server pengembangan dan di image Docker hasil build) mencakup: tanpa sesi → 401, akses lintas peran → 403, origin asing → 403, isian salah → 400, data Pemda terbatas wilayahnya, proxy media ke host asing → 400, koordinat tidak sah → 400, guardrail zona memblokir titik di dalam radius larangan. Setiap fase juga diuji manual dengan curl.

## 4. Yang masih perlu diperhatikan sebelum dipakai sungguhan

1. **Ganti `AUTH_SECRET` dan `PHONE_PEPPER`** dengan string acak panjang. Nilai di `.env.example` adalah contoh publik; bila tidak diganti, sesi dapat dipalsukan.
2. Matikan masuk cepat demo (`DEMO_QUICK_LOGIN=false`) dan ganti sandi akun demo.
3. Jalankan di balik HTTPS dan isi `COOKIE_SECURE=true`.
4. Belum ada **Content-Security-Policy**; perlu disusun agar tetap mengizinkan ubin peta OpenStreetMap.
5. Pembatasan percobaan masuk disimpan di memori proses; untuk lebih dari satu instance perlu penyimpanan bersama.
6. Bila menemukan kerentanan pada layanan MAGMA secara tidak sengaja, laporkan tertutup ke panitia.
