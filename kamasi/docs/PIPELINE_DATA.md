# Alur Data SIAGA OPS

Dari API MAGMA sampai konfirmasi pemda, tugas relawan, dan jejak audit. Rumus dan pengujian ada di [`METODOLOGI.md`](METODOLOGI.md); daftar endpoint di [`API_USAGE_MAGMA.md`](API_USAGE_MAGMA.md).

```mermaid
flowchart LR
    subgraph SRC["Sumber"]
        V2["MAGMA /api/v2/**<br/>(token, ≤40/mnt, ≤4.500/hari)"]
        PUB["MAGMA /api/public/**<br/>CAP feed, my-location, WMS"]
        SNAP["Snapshot MAGMA<br/>data/snapshot/*.json"]
    end
    subgraph ING["Pengambilan"]
        CL["Klien MAGMA<br/>login ≤1×/jam · kuota · pemutus sirkuit"]
        WK["Worker terjadwal<br/>(hanya DATA_MODE=live)"]
        RAW["magma_raw<br/>payload + SHA-256"]
    end
    subgraph DB["PostgreSQL + PostGIS"]
        MG["volcanoes, var_reports, vens, vonas,<br/>ground_movements, quake_studies, ..."]
        OPS["lembar_rekomendasi, pengiriman_konfirmasi,<br/>kontak_daerah, pengaturan_tau, skor_snapshot"]
        LAP["laporan_lapangan, tugas_relawan,<br/>penugasan, pesan_wa"]
        AUD["audit_logs (append-only)"]
    end
    subgraph PROC["Pemrosesan"]
        CD["Deteksi perubahan → kejadian → lembar (T0)"]
        EX["Ekstraktor A → usulan B"]
        SC["Skor R/L/V + antrean"]
        ES["Sapuan pengingat & eskalasi (60 dtk)"]
    end
    subgraph UI["Layar per peran"]
        PETA["Peta & Antrean"]
        DAS["Dasbor + Bukti"]
        PEN["Penugasan + WA"]
        REL["Portal Relawan"]
        ADM["Pengaturan Admin"]
    end

    V2 --> CL --> WK --> RAW --> MG
    PUB --> WK
    SNAP -->|seed saat basis data kosong| MG
    MG --> CD --> OPS
    OPS --> EX
    OPS --> SC --> PETA & DAS
    OPS --> ES --> OPS
    ES --> AUD
    PETA -->|T1/T2/T3| OPS
    PEN --> LAP
    REL --> LAP --> DAS
    ADM --> OPS
    OPS & LAP --> AUD
```

## 1. Pengambilan data MAGMA

| Job | Jadwal | Isi | Catatan |
|---|---|---|---|
| `cap_poll` | 60 detik | `public/cap/feed` | Tidak memakai kuota v2. Entri yang belum ada pada bacaan feed sebelumnya **dan** belum tersimpan memicu `ingest_latest` segera. Pembanding bacaan sebelumnya disimpan di `kv_cache` (`cap_feed_xml.urnIds`): feed memuat ±50 entri, sedangkan tarikan hanya halaman 1, jadi tanpa pembanding entri lama memicu tarikan tiap menit (±5.760 request/hari) |
| `ingest_latest` | 5 menit | VEN, VONA, kajian gempa, gerakan tanah (halaman 1) | Sumber kejadian VEN dan rekomendasi gerakan tanah |
| `ingest_status` | 15 menit | `volcano/list`, `geohazard-dashboard/rektek`, `statistics?period=7` | Perubahan tingkat gunung api → kejadian. Bila ada perubahan, `volcano/var` diambil dulu (1 request) agar lembar memakai teks rekomendasi terbaru |
| `ingest_var_ref` | 60 menit | `volcano/var`, `press-release`, `visual`, `helicorder` | Teks rekomendasi resmi (A) terbaru. VAR baru yang teks rekomendasinya berubah (gunung Waspada ke atas) → kejadian `VAR` |
| `ingest_area` | manual | — | Tidak dipakai lagi: wilayah memakai gazetir BPS nasional (`data/gazetteer/`), karena kode wilayah MAGMA tidak selalu sama dengan kode BPS |

- Worker berjalan di `src/instrumentation.ts`. Di mode live, tiga job pertama dijalankan 5 detik setelah server menyala. Job bisa dipicu manual: `POST /api/pipeline/status {"job": "..."}` (ESDM/Admin).
- **Klien MAGMA** (`lib/magma/client.ts`): token disimpan di basis data dan dipakai ulang. Login hanya bila token kosong atau ditolak, maksimal 1×/jam. Jatah login diklaim atomik di basis data dan dipakai bersama dalam satu proses, sehingga job yang berjalan bersamaan tidak memicu login ganda. Batas lokal 40 permintaan/menit dan 4.500/hari. HTTP 429/5xx berulang membuka pemutus sirkuit; `Retry-After` dihormati.
- **Provenance**: setiap respons mentah dicatat di `magma_raw` dengan hash SHA-256 dan waktu ambil. HTML dari siaran pers, kajian gempa, dan gerakan tanah dibersihkan menjadi teks sebelum disimpan.
- **Mode snapshot** (bawaan): tidak ada panggilan ke MAGMA. Saat basis data kosong, seed membaca `data/snapshot/magma_snapshot.json`. Snapshot diperbarui lewat `POST /api/admin/snapshot` (mode live, ESDM/Admin); berkas lama disimpan sebagai `.bak.json`.

## 2. Dari kejadian ke lembar (T0)

`lib/pipeline/changeDetector.ts`:

1. Perubahan tingkat gunung api, VEN baru, VAR dengan teks rekomendasi baru, rekomendasi gerakan tanah baru, atau kajian gempa baru **di seluruh Indonesia** dicatat di `alert_events` (satu kali per sumber, dijaga indeks unik `source_type, source_id`). Kejadian satu tarikan diproses dari yang paling lama ke yang terbaru, sehingga lembar aktif berasal dari kejadian terbaru. Kejadian, lembar, pengiriman, dan audit disimpan dalam **satu transaksi**: bila gagal, tidak ada yang tercatat dan kejadian diproses ulang pada polling berikutnya.
2. Kejadian yang punya rekomendasi resmi membentuk **lembar** (`lembar_rekomendasi`): teks A apa adanya, nomor/tanggal sumber, tingkat, wilayah terdampak, dan catatan usulan B saat T0. T0 = waktu lembar terbentuk.
   - **Erupsi berulang**: bila gunung itu sudah punya lembar aktif dengan tingkat dan teks rekomendasi yang sama (spasi dan huruf besar-kecil diabaikan), kejadian hanya dicatat pada lembar itu (`alert_events.lembar_id`), tanpa lembar dan pengiriman baru. T1/T2 yang sudah diisi Pemda tetap. Lembar baru terbit bila tingkat atau teks berubah, dan lembar lama gunung itu berakhir. Simulasi demo selalu membuat lembar baru.
   - **Turun ke Normal**: lembar aktif (bukan simulasi) gunung itu berakhir (`LEMBAR_BERAKHIR` di audit), sehingga antrean, pengingat, dan eskalasinya berhenti.
3. Wilayah terdampak dipetakan ke kecamatan (`wilayah_paparan`, 7.061 kecamatan, kode BPS):
   - **gunung api**: kecamatan yang punya penduduk di KRB gunung itu (sampel titik MAGMA, lihat `data/gazetteer/README.md`). Gunung tanpa data KRB dari MAGMA (12 Des 2026: Dukono, Lewotobi Laki-laki, Sangeangapi, Tambora) memakai **cadangan radius** (ESTIMASI, aturan tim): kecamatan yang pusat penduduknya ≤ 20 km dari kawah, atau satu kecamatan terdekat ≤ 50 km. Wilayah ini ditandai `dasar: "radius"` di `affected_areas` dan di audit `LEMBAR_TERBIT`; skor paparannya 0 karena data KRB tidak ada;
   - **gerakan tanah**: kab/kota dan kecamatan yang disebut MAGMA, dicocokkan per nama dan provinsi;
   - **gempa**: kecamatan yang pusat penduduknya dalam radius dari episenter menurut magnitudo (`radiusGempaKm`: < M5 25 km, M5 50 km, M6 100 km, ≥ M7 150 km). Radius ini aturan tim (SIMULASI), bukan model guncangan.
   Lembar tanpa wilayah terdampak tetap tersimpan, tetapi tidak menjadi kartu antrean.
4. Untuk tiap kecamatan terdampak, sistem mencari kontak aktif (`kontak_daerah`) sesuai kabupaten/kecamatan dan jenis bahaya, lalu membuat `pengiriman_konfirmasi` dengan τ dari `pengaturan_tau` (aturan kabupaten mengalahkan aturan umum).
5. Event disiarkan ke browser lewat Server-Sent Events (`GET /api/stream`) agar layar terbarui tanpa memanggil MAGMA lagi.

**Batas umur kejadian** (`BATAS_UMUR_KEJADIAN_JAM`): VEN lebih tua dari 48 jam, kajian gempa lebih tua dari 7 hari, dan rekomendasi gerakan tanah lebih tua dari 14 hari (dihitung dari waktu kejadian menurut MAGMA) tidak dijadikan kejadian, lembar, atau pengiriman. Data sumbernya tetap tersimpan di tabel masing-masing. Aturan ini mencegah polling live pertama mengubah riwayat lama MAGMA menjadi antrean "terlambat". Status job `ingest_latest` mencatat jumlahnya ("N riwayat lama dilewati"). Perubahan tingkat gunung api tidak dibatasi umur karena selalu mencerminkan status saat ini.

## 3. Konfirmasi, pengingat, eskalasi

- Pemda menekan **T1** (diterima), **T2** (ditindaklanjuti + penanggung jawab), **T3** (selesai), atau **kendala** (`PATCH /api/konfirmasi/[id]`). Hanya Pemda di wilayah itu yang boleh.
- Sapuan tiap 60 detik (`lib/ops/escalation.ts`, berjalan juga di mode snapshot): pengingat saat L ≥ 0,25 (Tinggi) atau ≥ 0,5 (lainnya); eskalasi ke `eskalasi_ke_id` saat L ≥ 1 tanpa T2. Setiap 10 menit skor seluruh antrean disimpan ke `skor_snapshot`.
- Setiap aksi manusia maupun sistem ditulis ke `audit_logs` (pelaku, peran, aksi, data sebelum, data sesudah, waktu). Tabel ini dijaga trigger: UPDATE dan DELETE ditolak.

## 4. Lapangan: tugas dan laporan

- **Tugas** (`POST /api/tugas`, Pemda): titik tugas dicek terhadap teks A dan zona KRB (`lib/ops/zona.ts`). Blokir ditolak server (HTTP 422, tercatat `TUGAS_DIBLOKIR_ZONA`); peringatan wajib dicentang.
- **Pesan WhatsApp** (`POST /api/penugasan/[id]/wa`): dibuat server berisi teks A + tugas aman + larangan zona + tautan lapor, dicatat di `pesan_wa`. Server menolak pesan yang memuat teks usulan B. Tautan `wa.me` dibuka oleh petugas sendiri; sistem tidak mengirim pesan otomatis.
- **Laporan relawan** (`POST /api/laporan`): lokasi, kondisi, kebutuhan, urgensi, foto opsional dengan persetujuan. Foto dicek magic bytes (JPEG/PNG), dibatasi ukurannya, metadata EXIF (termasuk GPS) dibuang, disimpan dengan nama acak di `uploads/` di luar folder publik.
- **Verifikasi dua jalur**: ESDM menilai sisi teknis, Pemda menilai kebutuhan di wilayahnya. Laporan terverifikasi menyalakan penanda **V** di peta.

## 5. Bukti

`GET /api/evaluasi` (ESDM/Admin) menghitung ulang pemeriksaan aturan usulan B pada seluruh teks resmi di basis data dan membaca hasil uji mundur (`uji_mundur_dampak`, data di `data/ujimundur/`). Hasilnya tersedia melalui endpoint tersebut untuk keperluan audit dan pengujian.

## 6. Sinkron manual

`POST /api/sync` (`lib/magma/sync.ts`, ESDM/Admin) menjalankan job yang sama dengan penjadwal (`ingest_status`, `ingest_latest`, dan untuk `scope=full` juga `ingest_var_ref`), sehingga deteksi perubahan ikut berjalan. Hanya ada satu jalur ingest.
