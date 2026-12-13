# Pemakaian API MAGMA di SIAGA OPS

Semua panggilan ke MAGMA dilakukan **di server**. Kredensial dan token tidak pernah dikirim ke browser. Setiap layar yang menampilkan data kebencanaan memuat atribusi "MAGMA Indonesia, PVMBG", waktu pembaruan, dan keterangan "bukan kanal peringatan resmi".

## Endpoint yang dipakai

| Endpoint | Dipakai untuk | Kapan dipanggil | Disimpan di |
|---|---|---|---|
| `POST /api/login/stakeholder` | Token untuk `/api/v2/**` | Hanya bila token kosong atau ditolak; **maks. 1×/jam** | `api_credentials` |
| `GET /api/v2/volcano/list` | Tingkat aktivitas 69 gunung api; perubahan tingkat → kejadian (pemicu T0) | 15 menit | `volcanoes`, `volcano_status_history` |
| `GET /api/v2/volcano/list/status-date` | Tanggal berlaku status | Saat ekspor snapshot | snapshot |
| `GET /api/v2/volcano/var` | **Teks rekomendasi resmi (A)**, nomor & tanggal laporan | 60 menit | `var_reports` |
| `GET /api/v2/volcano/ven?page=1` | Kejadian letusan → kejadian & lembar | 5 menit (segera bila CAP memuat VEN baru) | `vens` |
| `GET /api/v2/volcano/vona?page=1` | Konteks notifikasi penerbangan | 5 menit | `vonas` |
| `GET /api/v2/ground-movement?page=1` | Rekomendasi gerakan tanah → lembar (Sumatera Barat) | 5 menit | `ground_movements` |
| `GET /api/v2/earthquake-tsunami?page=1` | Kajian gempa → lembar (Sumatera Barat atau berpotensi tsunami) | 5 menit | `quake_studies` |
| `GET /api/v2/press-release?limit=25`, `/press-release/:route` | Siaran resmi; detail hanya untuk yang relevan agar hemat kuota | 60 menit | `press_releases` |
| `GET /api/v2/volcano/visual?page=0&size=30` | Foto visual gunung | 60 menit | `visuals` |
| `GET /api/v2/volcano/helicorder?page=0&size=20` | Bukti visual seismik | 60 menit | `helicorders` |
| `GET /api/v2/geohazard-dashboard/rektek`, `/statistics?period=7` | Konteks tren | 15 menit | `kv_cache` |
| `GET /api/v2/area/provinces/13/cities`, `/area/cities/:id/districts` | Gazetteer Sumatera Barat | Manual | `admin_areas` |
| `GET /api/public/cap/feed` | Pemicu hampir waktu nyata (VEN/VONA baru) | 60 detik; tanpa kuota v2 | `alert_events` |
| `GET /api/public/geohazard/my-location?lat=&lng=` | Kelas zona per titik (cek zona tugas, paparan kecamatan) | Sesuai kebutuhan; koordinat dibulatkan 4 desimal, cache 7 hari | `mylocation_cache`, `zone_samples` |
| `GET /api/public/geohazard/map-layer/wms` | Lapisan peta zona | Lewat proxy `/api/proxy/wms` (parameter divalidasi) | — |

Hanya endpoint dari dokumentasi resmi MAGMA Open API v2 yang dipanggil. Tidak ada pemindaian atau fuzzing.

## Kuota dan perlindungan

| Kontrol | Nilai | Kode |
|---|---|---|
| Login | Maks. 1×/jam; jatah diklaim atomik di basis data; satu login dipakai bersama dalam proses | `lib/magma/client.ts` |
| Batas per menit | 40 permintaan `/api/v2/**` (dokumentasi: 60) | idem |
| Batas per hari | 4.500 permintaan `/api/v2/**` (dokumentasi: 5.000) | idem |
| Pemutus sirkuit | Dibuka setelah HTTP 429/5xx berulang; menghormati `Retry-After` | idem |
| Perkiraan pemakaian mode live | ±1.550 permintaan `/api/v2/**` per hari (data terkini 4 × 288, status 3 × 96, VAR & referensi 4 × 24), ditambah detail siaran pers dan pemicu CAP. Sisa kuota untuk `my-location` dan ekspor snapshot | `lib/pipeline/jobs.ts` |

Catatan: endpoint login MAGMA menerima `app_id` dan `secret_key` sebagai parameter URL (sesuai dokumentasi). URL login tidak pernah dicatat ke log aplikasi; pesan galat hanya memuat kode status HTTP.

## Mode snapshot

Bawaan `DATA_MODE=snapshot`: aplikasi tidak memanggil MAGMA dan membaca `data/snapshot/magma_snapshot.json` (diambil 12 Des 2026 06.26 UTC: 69 gunung api, 69 VAR, 15 VEN, 15 VONA, 15 kajian gempa, 15 gerakan tanah, 30 visual, 20 helicorder, 10 siaran pers). Layar menampilkan waktu ambil snapshot, sehingga data tidak tampak seolah waktu nyata.

Snapshot diperbarui dengan `POST /api/admin/snapshot` saat server berjalan di `DATA_MODE=live` (ESDM/Admin, tercatat di jejak audit). Pengekspor memanggil 12 bagian secara berurutan (±22 permintaan); bagian yang gagal tetap memakai isi lama.

## Peta fitur ↔ data MAGMA

| Fitur SIAGA OPS | Data MAGMA |
|---|---|
| Lembar rekomendasi & T0 | `volcano/list` (perubahan tingkat), `ven`, `ground-movement`, `earthquake-tsunami`, CAP feed |
| Teks resmi (A) di kartu, ringkasan 1 halaman, pesan WA | `volcano/var`, `ground-movement`, `earthquake-tsunami` |
| Usulan B dan radius larangan | Diturunkan dari teks `volcano/var` (+ matriks Permen ESDM 15/2011) |
| Guardrail zona tugas relawan | `my-location` (kelas zona per titik) + radius dari teks A |
| Peta & penanda gunung api | `volcano/list`, `visual`, `helicorder` |
| Dasbor: jeda MAGMA (M6) | `ven` (waktu kejadian) vs waktu pertama tercatat polling |
| Evaluasi aturan B (`/api/evaluasi`) | Semua teks rekomendasi tersimpan (`var`, `ground-movement`, `earthquake-tsunami`) |
