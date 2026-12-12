# Rancangan Basis Data SIAGA OPS

Acuan: `SIAGA_OPS_ULTIMATE_GUIDE.md` revisi 12 Des 2026 (Bagian 5, 6, 7.3–7.5, 9, 11.6, 12).
Mesin: PostgreSQL 16 + PostGIS. Skema dibuat otomatis oleh aplikasi dari `src/lib/db/schema.ts` (salinan SQL di `db/schema.postgres.sql`).

## 1. Prinsip

1. **Wilayah memakai kode BPS**, bukan teks nama. Kabupaten/kota memakai `kab_code` (4 digit, mis. `1307` Agam), kecamatan memakai `kec_code` (7 digit). Nama diambil lewat relasi ke `admin_areas`. Gazetir seluruh Indonesia ada di `data/gazetteer/` (batas BPS 2020). Catatan: sebelum 12 Des 2026 data demo Sumatera Barat memakai kode buatan tim yang sebagian tidak sama dengan BPS (mis. `1306` untuk Agam, padahal BPS `1306` = Padang Pariaman); sudah diganti ke kode BPS.
2. **Teks resmi (A) disimpan apa adanya.** Usulan tim (B) selalu menunjuk klausa sumbernya di A dan tidak pernah dikirim sebagai pesan.
3. **Setiap angka bertanda status**: `NYATA`, `ESTIMASI`, atau `SIMULASI` (kolom `is_simulation`, `is_estimate`, atau `status_sumber`).
4. **Jejak tidak bisa diubah.** `audit_logs` hanya bisa ditambah (append-only lewat trigger).
5. **Akses ditegakkan di server** menurut peran dan wilayah kerja (Bagian 5 dokumen ini).

## 2. Ringkasan perubahan dari skema sebelumnya

| Kelompok | Tabel | Perubahan |
|---|---|---|
| Data MAGMA & infrastruktur (18) | `api_credentials`, `sync_state`, `volcanoes`, `volcano_status_history`, `var_reports`, `vens`, `vonas`, `press_releases`, `quake_studies`, `ground_movements`, `visuals`, `helicorders`, `kv_cache`, `mylocation_cache`, `magma_raw`, `alert_events`, `admin_areas`, `zone_samples` | **Tetap** |
| Pengguna & wilayah | `ops_users` | Diubah: tambah `wa_number`, `is_active`; kolom `scope_kab` diganti tabel `wilayah_kerja` |
| | `wilayah_kerja` | **Baru**: wilayah kerja tiap akun (Pemda, Relawan) |
| | `wilayah_paparan` | Diubah: tambah `kab_code` |
| Rekomendasi & konfirmasi | `lembar_rekomendasi` | Diubah: 5 unsur kartu, istilah tingkat Normal/Waspada/Siaga/Awas, `sla_minutes` dihapus |
| | `kontak_daerah` | Diubah: kode wilayah, tautan ke akun, rantai eskalasi |
| | `pengaturan_tau` | **Baru**: batas waktu eskalasi τ yang diatur admin |
| | `pengiriman_konfirmasi` | Diubah: penanggung jawab, waktu pengingat, eskalasi ke kontak, τ yang dipakai |
| Lapangan & kolaborasi | `laporan_lapangan` | Diubah: dua jalur verifikasi (teknis oleh ESDM, kebutuhan oleh Pemda), tautan ke penugasan |
| | `tugas_relawan` | **Baru**, menggantikan `kolaborasi_tugas` (dengan pemeriksaan zona larangan) |
| | `penugasan` | **Baru**: tawaran/pilihan relawan per tugas (sebelumnya JSON `offers`) |
| | `pesan_wa` | **Baru**: catatan pesan WhatsApp penugasan yang dibuat |
| Skor & bukti | `skor_snapshot` | Diubah: model R/L/V (Bagian 7.4 guide), kolom bobot dihapus |
| | `uji_mundur_dampak` | **Baru**: data M1 bersumber dan bertanggal (rumah rusak per kabupaten) |
| | `uji_emas_klausa` | **Baru (P1)**: set uji emas M3 |
| Jejak | `audit_logs` | Diubah: trigger append-only |
| | `kolaborasi_tugas` | **Dihapus** (digantikan `tugas_relawan` + `penugasan`) |

## 3. Diagram relasi (tabel operasional)

```mermaid
erDiagram
  admin_areas ||--o{ wilayah_kerja : "kab"
  ops_users ||--o{ wilayah_kerja : "bekerja di"
  admin_areas ||--o{ wilayah_paparan : "kecamatan"
  ops_users |o--o{ kontak_daerah : "akun penerima"
  kontak_daerah |o--o{ kontak_daerah : "eskalasi ke"
  lembar_rekomendasi ||--o{ pengiriman_konfirmasi : "dikirim"
  kontak_daerah ||--o{ pengiriman_konfirmasi : "menerima"
  pengaturan_tau ||--o{ pengiriman_konfirmasi : "tau dipakai"
  lembar_rekomendasi |o--o{ laporan_lapangan : "terkait"
  ops_users ||--o{ laporan_lapangan : "melapor"
  lembar_rekomendasi |o--o{ tugas_relawan : "dasar teks A"
  laporan_lapangan |o--o{ tugas_relawan : "memicu"
  tugas_relawan ||--o{ penugasan : "diisi"
  ops_users ||--o{ penugasan : "relawan"
  penugasan ||--o{ pesan_wa : "dikirimi"
  penugasan |o--o{ laporan_lapangan : "lapor dari tugas"
  lembar_rekomendasi ||--o{ skor_snapshot : "dihitung"
  wilayah_paparan ||--o{ skor_snapshot : "per kecamatan"
```

Sumber `lembar_rekomendasi` adalah tabel MAGMA (`var_reports`, `vens`, `ground_movements`, `quake_studies`) lewat `source_type` + `source_id`.

## 4. Kamus data (tabel baru dan yang diubah)

### `ops_users` — akun semua peran
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | TEXT PK | |
| `email` | TEXT UNIQUE | Domain demo `@siagaops.local` |
| `name`, `institution` | TEXT | |
| `role` | TEXT | `esdm` · `pemda` · `relawan` · `admin` |
| `wa_number` | TEXT NULL | Hanya relawan; demo diisi nomor SIMULASI atau kosong |
| `password_hash` | TEXT | scrypt |
| `is_active` | BOOLEAN | |

### `wilayah_kerja` — baru
| Kolom | Tipe | Keterangan |
|---|---|---|
| `user_id` | TEXT FK → `ops_users` | |
| `kab_code` | TEXT FK → `admin_areas.code` | PK gabungan (`user_id`, `kab_code`) |

ESDM tidak perlu baris (lintas wilayah). Admin tidak punya wilayah.

### `lembar_rekomendasi` — 5 unsur kartu (Mileti & Sorensen)
| Kolom | Tipe | Unsur | Keterangan |
|---|---|---|---|
| `hazard_type`, `status_label` | TEXT | **Bahaya** | `status_label` gunung api: `Normal` · `Waspada` · `Siaga` · `Awas` (tanpa "Level I–IV") |
| `official_text` | TEXT | **Tindakan (A)** | Disalin apa adanya dari MAGMA |
| `extracted_actions` | JSONB | Tindakan (B) | Tiap butir: `tipe` (A/B), `kategori` (taksonomi 1–7), `teks`, `klausa_sumber` (wajib untuk B), `pelaksana`. Validasi 5 aturan B di kode |
| `affected_areas` | JSONB | **Lokasi** | Daftar `kab_code`/`kec_code` terdampak |
| `t0_issued_at`, `berlaku_sampai` | TIMESTAMPTZ | **Waktu berlaku** | `berlaku_sampai` NULL = sampai ada pembaruan resmi |
| `official_number`, `official_share_url`, `source_type`, `source_id` | TEXT | **Sumber** | |
| `is_active`, `is_simulation` | BOOLEAN | | |

### `pengaturan_tau` — baru
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | BIGSERIAL PK | |
| `hazard_type` | TEXT | `VOLCANO` · `GROUNDMOVE` · `QUAKE` |
| `kab_code` | TEXT NULL FK | NULL = berlaku untuk semua wilayah |
| `tau_menit` | INT | Batas waktu sebelum eskalasi |
| `atas_arahan` | TEXT | `ESDM` · `Pemda` |
| `diubah_oleh`, `diubah_at` | TEXT, TIMESTAMPTZ | Admin yang mengubah |

Nilai demo berlabel **asumsi simulasi** (guide catatan 7.1).

### `kontak_daerah`
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | TEXT PK | |
| `kab_code`, `kec_code` | TEXT FK | Wilayah tanggung jawab |
| `jabatan`, `instansi` | TEXT | Tanpa nama/nomor asli (SIMULASI) |
| `user_id` | TEXT NULL FK → `ops_users` | Akun Pemda yang mengonfirmasi |
| `escalation_level` | INT | 1 = penerima pertama |
| `eskalasi_ke_id` | TEXT NULL FK → `kontak_daerah` | Kontak level berikutnya |
| `hazard_scope` | JSONB | Bahaya yang diterima |
| `active`, `is_simulation` | BOOLEAN | |

### `pengiriman_konfirmasi` — T0–T3 per kontak
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | TEXT PK | UNIQUE (`lembar_id`, `kontak_id`) |
| `lembar_id`, `kontak_id` | TEXT FK | |
| `kab_code`, `kec_code` | TEXT | |
| `t0_at`, `sent_at` | TIMESTAMPTZ | |
| `t1_received_at`, `t1_understood` | TIMESTAMPTZ, BOOLEAN | Diterima & dipahami |
| `t2_action_at`, `t2_action_note` | | Tindak lanjut pertama |
| `t3_completed_at`, `t3_completion_note` | | Selesai |
| `penanggung_jawab` | TEXT NULL | **Baru**: jabatan yang ditunjuk Pemda |
| `kendala_note` | TEXT NULL | |
| `status` | TEXT | `terkirim` · `diterima` · `ditindaklanjuti` · `selesai` · `kendala` · `eskalasi` |
| `tau_menit` | INT | **Baru**: salinan τ saat dikirim (dari `pengaturan_tau`) |
| `pengingat_at` | TIMESTAMPTZ NULL | **Baru**: waktu pengingat otomatis |
| `escalated_at` | TIMESTAMPTZ NULL | |
| `eskalasi_ke_kontak_id` | TEXT NULL FK | **Baru**, menggantikan teks `escalated_to` |
| `confirmed_by` | TEXT | Email akun yang mengonfirmasi |

### `laporan_lapangan` — dua jalur verifikasi
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | TEXT PK | |
| `reporter_id` | TEXT FK → `ops_users` | **Baru**, menggantikan email teks |
| `lembar_id` | TEXT NULL FK | |
| `penugasan_id` | TEXT NULL FK → `penugasan` | **Baru**: laporan dikirim dari tautan tugas |
| `kab_code`, `kec_code`, `lat`, `lon`, `geom` | | Lokasi |
| `hazard_type`, `condition_summary`, `needs_list`, `urgency` | | Isi laporan |
| `photo_path`, `photo_consent` | | Foto (EXIF dihapus saat unggah) |
| `status_teknis` | TEXT | **ESDM**: `belum` · `terverifikasi` · `ditolak` · `perlu_evaluasi_pvmbg` |
| `teknis_oleh`, `teknis_at`, `teknis_catatan` | | |
| `status_kebutuhan` | TEXT | **Pemda**: `belum` · `terverifikasi` · `ditolak` |
| `kebutuhan_oleh`, `kebutuhan_at`, `kebutuhan_catatan` | | |
| `is_simulation`, `created_at` | | |

Penanda **V** (guide 7.4) = ada laporan dengan `status_teknis = 'terverifikasi'` atau `status_kebutuhan = 'terverifikasi'` di kecamatan itu.

### `tugas_relawan` — baru (dibuka Pemda)
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | TEXT PK | |
| `lembar_id` | TEXT NULL FK | Teks A yang ikut dikirim ke relawan |
| `laporan_id` | TEXT NULL FK | Laporan yang memicu kebutuhan |
| `kab_code`, `kec_code`, `lat`, `lon` | | Lokasi tugas |
| `judul`, `kategori`, `deskripsi_tugas` | TEXT | Tugas aman dari Pemda |
| `kebutuhan_relawan` | INT | |
| `zona_krb` | TEXT NULL | Kelas KRB di titik tugas (hasil cek zona) |
| `zona_sumber` | TEXT NULL | `magma` (peta KRB MAGMA di titik) · `estimasi` (cadangan per kecamatan, ditampilkan "± KRB …") |
| `di_zona_larangan` | BOOLEAN | Selalu FALSE: titik di zona larangan **ditolak** sebelum disimpan (jejak di audit `TUGAS_DIBLOKIR_ZONA`) |
| `alasan_larangan` | TEXT NULL | Alasan peringatan zona yang sudah diakui Pemda saat membuat tugas |
| `dibuat_oleh` | TEXT | Akun Pemda |
| `status` | TEXT | `dibuka` · `berjalan` · `selesai` · `ditutup` |
| `is_simulation`, `created_at`, `updated_at` | | |

### `penugasan` — baru
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | TEXT PK | UNIQUE (`tugas_id`, `relawan_id`) |
| `tugas_id` | TEXT FK → `tugas_relawan` | |
| `relawan_id` | TEXT FK → `ops_users` | |
| `asal` | TEXT | `tawaran_relawan` · `dipilih_pemda` |
| `status` | TEXT | `ditawarkan` · `diminta` · `diterima` · `ditolak_pemda` · `ditolak_relawan` · `berjalan` · `selesai` |
| `diputuskan_oleh`, `diputuskan_at` | | Keputusan Pemda |
| `progres_catatan`, `progres_at` | | Diisi relawan |

### `pesan_wa` — baru
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | BIGSERIAL PK | |
| `penugasan_id` | TEXT FK | |
| `isi_pesan` | TEXT | Hanya teks A + tugas aman + larangan zona + tautan lapor. **Tanpa usulan B** |
| `tautan_wa` | TEXT | `https://wa.me/...` |
| `dibuat_oleh`, `dibuat_at` | | Pemda yang membuat |

### `skor_snapshot` — model R/L/V
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | BIGSERIAL PK | |
| `lembar_id`, `kec_code` | TEXT | |
| `pintu` | INT | 1 bila ada rekomendasi aktif |
| `x_paparan` | DOUBLE | Σ (P_k × s_k) |
| `r_norm` | DOUBLE | norm_tetap(ln(1 + X)) |
| `r_tingkat` | TEXT | `tinggi` · `sedang` · `rendah` |
| `l_keterlambatan` | DOUBLE | min(1, (sekarang − T0) / τ) bila belum T2 |
| `v_ada` | BOOLEAN | Penanda laporan terverifikasi (bukan suku skor) |
| `skala_sk`, `jangkar` | JSONB | Parameter yang dipakai, untuk uji sensitivitas |
| `dihitung_at` | TIMESTAMPTZ | |

### `uji_mundur_dampak` — baru (M1)
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | BIGSERIAL PK | |
| `kejadian` | TEXT | mis. `Gempa Flores, NTT M7.8 (15 Agustus 2026, 05.58 WITA)`; satu baris per kabupaten per versi data BNPB |
| `kab_name` | TEXT | |
| `rumah_rusak` | INT | **Kebenaran dasar M1** (bukan pengungsi) |
| `penduduk` | INT | Pembanding "penduduk saja" |
| `intensitas_guncangan` | DOUBLE NULL | Pengganti zona untuk gempa (ShakeMap) |
| `jarak_episentrum_km` | DOUBLE NULL | Pembanding |
| `skor_inarisk` | DOUBLE NULL | Pembanding |
| `sumber` | TEXT NOT NULL | Wajib diisi |
| `tanggal_data` | DATE NOT NULL | Satu tanggal untuk semua baris |
| `status_sumber` | TEXT | `terverifikasi` · `sementara` · `simulasi` |

### `uji_emas_klausa` — baru (P1, M3)
`id`, `volcano_code`, `noticenumber`, `klausa`, `label_kategori`, `label_radius_km`, `dilabeli_oleh`.

### `audit_logs`
Kolom tetap (`actor_email`, `actor_role`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `created_at`). Ditambah trigger yang menolak `UPDATE` dan `DELETE`.

## 5. Akses per peran

C = buat, R = baca, U = ubah. "Wilayah" = hanya `kab_code` di `wilayah_kerja` akun itu.

| Tabel | ESDM | Pemda | Relawan | Admin |
|---|---|---|---|---|
| `lembar_rekomendasi` | R semua | R wilayah | R teks A dari tugasnya saja | — |
| `pengiriman_konfirmasi` | R semua | R + U konfirmasi, wilayah | — | — |
| `laporan_lapangan` | R semua; U `status_teknis` | R wilayah; U `status_kebutuhan` | C; R milik sendiri | — |
| `tugas_relawan` | — | C/R/U wilayah | R tugas terbuka di wilayahnya | — |
| `penugasan` | — | R + U keputusan, wilayah | C tawaran; U progres miliknya | — |
| `pesan_wa` | — | C/R wilayah | — | — |
| `skor_snapshot` | R semua | R wilayah | — | — |
| `uji_mundur_dampak` | R | — | — | — |
| `kontak_daerah`, `pengaturan_tau`, `wilayah_kerja` | R | R wilayah | — | C/R/U |
| `audit_logs` | — | — | — | R (ditulis sistem) |

Data MAGMA (`volcanoes`, `var_reports`, dan lain-lain) boleh dibaca semua akun yang sudah login. Tidak ada akses tanpa login.

## 6. Cara menerapkan

`CREATE TABLE IF NOT EXISTS` tidak mengubah tabel yang sudah ada. Untuk demo, basis data lokal direset (hapus volume `pgdata`) lalu aplikasi dijalankan ulang: skema baru dibuat dan data contoh berlabel SIMULASI diisi ulang oleh `src/lib/db/seed.ts`. Data MAGMA diisi ulang dari snapshot `data/snapshot/magma_snapshot.json`.
