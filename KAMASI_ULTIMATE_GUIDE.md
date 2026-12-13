# KAMASI — Ultimate Guide: Ide, Urgensi, Arsitektur & Panduan Pengembangan

**Nama aplikasi:** **Kamasi** *(Kabar MAGMA Siaga)*  
**Tagline:** *Satu nomor WhatsApp untuk siap siaga, cek kabar bencana, dan memantau pemulihan — semuanya berbasis data resmi MAGMA.*  
**Kompetisi:** MAGMA API Hackathon 2026 (PVMBG — Badan Geologi — Kementerian ESDM)  
**Tema:** Geological Disaster Resilience  
**Tim:** 3 orang (latar belakang data/statistik)  
**Fokus wilayah pilot:** Provinsi Sumatera Barat *(arsitektur nasional karena MAGMA berskala nasional)*  
**Cakupan bencana:** Gunung api, gempa bumi, tsunami, dan gerakan tanah  

> **Tentang dokumen ini:**  
> Ini adalah dokumen induk tunggal yang menyatukan latar belakang, urgensi berbasis bukti, benchmarking fitur, konsep produk, arsitektur teknis, spesifikasi rinci tiap fitur (Hulu–Tengah–Hilir), model data, keamanan, hingga rencana eksekusi 7 hari dan checklist kepatuhan lomba.  
> Seluruh skema respons MAGMA diambil dari dokumentasi Postman resmi panitia. **Verifikasi ulang dengan data live setelah kredensial diterima.**

---

## Daftar Isi

1. [Latar Belakang, Urgensi & Masalah Nyata Warga Sumbar](#1-latar-belakang-urgensi--masalah-nyata-warga-sumbar)
2. [Benchmarking & Referensi Fitur](#2-benchmarking--referensi-fitur)
3. [Konsep Produk, Peran Pengguna & Nilai Pembeda](#3-konsep-produk-peran-pengguna--nilai-pembeda)
4. [Prinsip Desain (Tidak Boleh Dilanggar)](#4-prinsip-desain-tidak-boleh-dilanggar)
5. [Peta Sumber Data & API](#5-peta-sumber-data--api)
6. [Batas Penggunaan API & Anggaran Permintaan](#6-batas-penggunaan-api--anggaran-permintaan)
7. [Arsitektur Sistem, Stack & Struktur Repo](#7-arsitektur-sistem-stack--struktur-repo)
8. [Model Data (Skema Database)](#8-model-data-skema-database)
9. [Mesin Percakapan WhatsApp (Fondasi)](#9-mesin-percakapan-whatsapp-fondasi)
10. [Spesifikasi Rinci Fitur: HULU (H1–H6)](#10-spesifikasi-rinci-fitur-hulu-h1h6)
11. [Spesifikasi Rinci Fitur: TENGAH (T1–T3)](#11-spesifikasi-rinci-fitur-tengah-t1t3)
12. [Spesifikasi Rinci Fitur: HILIR (L1–L5)](#12-spesifikasi-rinci-fitur-hilir-l1l5)
13. [Layanan Bersama (Shared Services)](#13-layanan-bersama-shared-services)
14. [Jadwal Sinkronisasi Worker](#14-jadwal-sinkronisasi-worker)
15. [Keamanan & Privasi](#15-keamanan--privasi)
16. [Pengujian & Set Uji Emas](#16-pengujian--set-uji-emas)
17. [Validasi Lapangan, Pembagian Tugas & Rencana Kerja 7 Hari](#17-validasi-lapangan-pembagian-tugas--rencana-kerja-7-hari)
18. [Skrip Demo, Pemetaan Kriteria Juri & Kepatuhan](#18-skrip-demo-pemetaan-kriteria-juri--kepatuhan)
19. [Checklist Aksi Hari 1 & Pertanyaan Terbuka](#19-checklist-aksi-hari-1--pertanyaan-terbuka)
20. [Deskripsi Singkat untuk Pendaftaran](#20-deskripsi-singkat-untuk-pendaftaran)

---

## 1. Latar Belakang, Urgensi & Masalah Nyata Warga Sumbar

### 1.1 Mengapa Sumatera Barat?
Sumatera Barat menghadapi ancaman bencana geologi multidimensi secara bersamaan:
- **Subduksi Megathrust Mentawai & Sesar Besar Sumatera (*Great Sumatran Fault*)** yang memicu gempa tektonik kuat dan ancaman tsunami di pesisir (Padang, Pariaman, Pesisir Selatan, Mentawai).
- **Gunung api aktif**, terutama Gunung Marapi (salah satu gunung paling aktif di Sumatera), Talang, dan Tandikat, yang tidak hanya menimbulkan erupsi freatik mendadak tetapi juga bencana ikutan **banjir lahar dingin (*galodo*)** saat hujan deras.
- **Gerakan tanah/longsor** pada topografi perbukitan terjal yang kerap memutus jalur logistik antarwilayah (mis. Padang–Bukittinggi).

**Inti permasalahan:** masalah utamanya **bukan ketiadaan data**. Data kebencanaan resmi sudah tersedia di **MAGMA Indonesia (PVMBG)**. Masalahnya adalah **informasi tersebut tidak sampai dalam bentuk yang cepat, mudah dipahami, relevan dengan lokasi, dan hadir di kanal yang benar-benar dibuka warga saat panik — yaitu WhatsApp**. Akibatnya, ruang kosong informasi diisi oleh hoaks, kepanikan, salah evakuasi, hingga bantuan dan pemulihan yang lambat serta tidak transparan.

### 1.2 Matriks 8 Masalah Nyata di Lapangan

> [!NOTE]
> Bukti berita untuk poin **#7 dan #8** di bawah telah diverifikasi langsung ke artikel asli (Antara, Kemenkes RI, Padang Ekspres, Relasi Publik Sumbar). Untuk poin **#1–#6**, pastikan angka dan kutipan dicek ulang ke sumber primer sebelum dimasukkan ke slide final.

| # | Masalah Nyata | Bukti Berita / Konteks Lapangan | Tahap | Fitur Kamasi |
|---|---|---|---|---|
| 1 | **Hoaks & video lama** dinarasikan sebagai erupsi/gempa baru, memicu kepanikan dan salah evakuasi | Disinformasi erupsi (video gunung lain diklaim Marapi) dan isu gempa/tsunami berulang kali viral di grup WA; PVMBG bahkan menerbitkan laporan khusus *"KONFIRMASI VIDEO HOAKS"* di API MAGMA. | Tengah | **T1 Cek Kabar**, **L5 Barometer Klaim** |
| 2 | **Status gunung tidak dipahami / tidak sampai ke orang yang butuh**, terutama pendaki | Erupsi freatik G. Marapi (3 Des 2023): 75 pendaki di kawasan puncak, 23 meninggal dunia. Status Level II (Waspada) dengan rekomendasi larangan radius 3 km dari kawah sudah berlaku lama, namun publik bingung memaknai level dan rekomendasi. | Hulu | **H2 Status Gunung & Cek Sebelum Mendaki** |
| 3 | **Erupsi freatik mendadak tanpa tanda jelas bagi orang awam** | Letusan freatik sulit diprediksi jauh hari; warga butuh pemberitahuan secepat mungkin begitu PVMBG menerbitkan VEN/VONA atau mengubah status. | Hulu / Tengah | **H5 Pantau (Notifikasi CAP)** |
| 4 | **Warga tidak tahu zona rawan, jalur evakuasi, dan shelter terdekat** | Terutama pendatang, mahasiswa, dan wisatawan di Kota Padang. Waktu tiba tsunami diperkirakan singkat (±20–30 menit), sementara kepanikan membuat warga mengungsi dengan kendaraan sehingga memicu kemacetan. | Hulu | **H1 Lokasi Saya**, **H3 Siap Siaga**, **H4 Shelter**, **H6 Peta Risiko** |
| 5 | **Sarana evakuasi tidak selalu siap** | Evaluasi BPBD dan liputan media di Padang berulang kali menyoroti sirine tsunami yang rusak/aki hilang dan beberapa *shelter* vertikal yang terkunci atau kurang terawat. | Hulu | **H4 Shelter** (dengan status verifikasi), **H3 Siap Siaga** |
| 6 | **Banjir lahar dingin (*galodo*) memutus akses & menghambat tim lapangan** | Galodo Marapi (Mei 2024) di Agam dan Tanah Datar memutus jalan dan jembatan, membuat posko terpencil terlambat dijangkau dan sulit dipastikan kondisi warganya. | Hilir | **L1 Estimasi Dampak & Coverage Gap**, **L2 Check-in & Verifikasi Operasional** |
| 7 | **Pendataan korban & penerima bantuan lambat, dokumen hilang, serta krisis kesehatan di pengungsian** | **Bukti terverifikasi:**<br>• **Ombudsman RI Sumbar (10 Okt 2024):** banyak korban galodo Marapi di Agam belum bisa memakai bantuan (termasuk yang diserahkan simbolis) karena data masih uji publik dan belum ada SK pemda ([Antara Sumbar](https://sumbar.antaranews.com/berita/635206/ombudsman-ungkap-banyak-korban-banjir-bandang-agam-belum-terima-bantuan)).<br>• **Dokumen hilang (5 Okt 2024):** KTP, KK, ijazah, sertifikat tanah hanyut/rusak sehingga Ombudsman, Dukcapil, BPN, dan Polres harus jemput bola di Bukik Batabuah — sekitar 200 dokumen diterbitkan ([Antara](https://m.antaranews.com/berita/4378042/ombudsman-instansi-pemerintah-percepat-layanan-publik-pascabencana)).<br>• **Kesehatan pengungsi:** Dinkes Agam mencatat **2.264 kasus ISPA**, 1.062 hipertensi, 1.019 mialgia, 598 infeksi kulit, 463 gastritis per 23 Des 2025 ([Antara Sumbar](https://sumbar.antaranews.com/berita/735136/dinkes-agam-ispa-penyakit-menonjol-diderita-warga-terdampak-bencana)). Kemenkes (2 Des 2025) mencatat Sumbar memiliki kasus demam tertinggi di Sumatera pascabanjir (376 kasus di 5 kabupaten, 25–29 Nov 2025) dipicu pengungsian padat dan keterbatasan air bersih ([Kemenkes RI](https://www.kemkes.go.id/eng/pasca-banjir-sumbar-catat-kasus-demam-tertinggi-di-sumatera); kisah penyintas Maninjau: [Kemenkes RI](https://kemkes.go.id/id/menjaga-kesehatan-menyemai-harapan-pascabencana-maninjau)). | Hilir | **L1 Estimasi Paparan BPS**, **L2 Check-in Korban WA**, **L3 Antrean Verifikasi Relawan**, **L4 Rekap Pemerintah** |
| 8 | **Kesenjangan informasi wilayah terisolir & lambatnya tindak lanjut pemulihan** (relokasi, huntara, huntap) | **Bukti terverifikasi:**<br>• **Palembayan, Agam (28 Nov 2026):** hampir setahun pascagalodo 2025, warga masih bertahan di huntara menunggu kepastian huntap, sementara lahan pertanian belum pulih ([Padang Ekspres / Jawa Pos](https://padek.jawapos.com/agam/2611280025/korban-galodo-palembayan-masih-tunggu-huntap-lahan-pertanian-belum-pulih)).<br>• **Agam (1 Okt 2026):** pembangunan 80 unit huntap di BBI Gumarang baru dimulai dengan progres 15% ([Antara](https://www.antaranews.com/berita/5766813/huntap-bagi-korban-bencana-di-agam-mulai-dibangun)).<br>• **Tanah Datar (30 Jun 2026):** pembangunan 79 unit huntap di Kec. Rambatan terkendala kekurangan sekitar 70 tenaga kerja ([Relasi Publik Sumbar](https://sumbar.relasipublik.com/bupati-genjot-huntap-korban-galodo-butuh-70-pekerja/)). | Hilir | **L4 Coverage Gap & Eskalasi Pemerintah**, **L5 Barometer Klaim** |

---

## 2. Benchmarking & Referensi Fitur

| Referensi | Fitur Utama Mereka | Yang Kita Adopsi | Pembeda Kamasi |
|---|---|---|---|
| **PetaBencana.id** | Pelaporan banjir *crowdsourced* via chatbot Telegram/WhatsApp, diverifikasi dan dipetakan *real-time*. | Pola chatbot sebagai pintu masuk tanpa install aplikasi; peta situasi bersih. | Fokus geohazard (gunung api, gempa/tsunami, gerakan tanah) dan berbasis data resmi MAGMA, bukan pelaporan banjir. |
| **InaRISK (BNPB)** | Peta risiko nasional, kalkulasi populasi terpapar, aplikasi personal cek ancaman sekitar. | Konsep estimasi paparan penduduk dan profil bahaya berbasis lokasi. | Hadir langsung di WhatsApp tanpa unduh aplikasi, terhubung ke kejadian terkini MAGMA dan fitur cek kabar. |
| **Info BMKG** | Gempa terkini, peta guncangan, potensi tsunami, notifikasi. | Format ringkas info gempa dan rekomendasi keselamatan. | Menyatukan gunung api (VEN/VONA/VAR), gempa/tsunami, gerakan tanah, dan pemulihan dalam satu kanal. |
| **Poynter IFCN WhatsApp Bot** | Cek klaim viral di WhatsApp terhadap basis data jaringan pemeriksa fakta. | Alur *"forward untuk dicek"* yang sangat rendah friksi. | Sumber bukti adalah data kejadian resmi *live* dari MAGMA (termasuk laporan klarifikasi hoaks PVMBG), bukan sekadar arsip artikel. |
| **Maldita.es (Spanyol)** | Bot WA menerima teks/gambar/audio dan membalas kartu klarifikasi siap sebar. | Format **kartu bukti visual** (*counter-forward card*) agar warga bisa meneruskan klarifikasi balik ke grup WA. | Kartu menyertakan jejak bukti, cap waktu pembaruan MAGMA, dan disclaimer resmi. |
| **KOGAMI Padang** | Edukasi kesiapsiagaan tsunami berbasis komunitas dan rencana darurat keluarga. | Struktur materi siap siaga & rencana keluarga; peluang kolaborasi lokal. | Distribusi otomatis via WA yang disesuaikan dengan zona bahaya lokasi pengguna. |

**Pelajaran penting dari studi kasus bot fact-check bencana:**
1. **Jangan biarkan AI generatif "menebak".** LLM bebas rentan halusinasi saat krisis. Gunakan mesin rule-based di atas basis data otoritatif (MAGMA).
2. **Rancang untuk *counter-forward*.** Warga lebih percaya kiriman teman di grup dibanding link portal; kartu gambar yang ringkas dan kredibel memutus rantai hoaks.
3. **Kecepatan vs Akurasi:** Jawaban harus hadir dalam hitungan detik dari cache lokal; jika belum ada di data resmi, jujur nyatakan *"Belum ditemukan di data MAGMA"*, bukan menuduh hoaks secara mutlak.

---

## 3. Konsep Produk, Peran Pengguna & Nilai Pembeda

### 3.1 Konsep Inti
**Kamasi** menyatukan **Chatbot WhatsApp** (pintu masuk warga) dan **Dashboard Web** (pusat situasi publik + ruang kerja relawan/pemerintah ber-login) untuk menjawab siklus bencana dari hulu ke hilir:
- **Hulu (Siap Siaga):** cek zona rawan lokasi saya, status gunung & cek sebelum mendaki, panduan siap siaga, shelter terdekat (pilot Padang), langganan notifikasi perubahan MAGMA, peta risiko web.
- **Tengah (Saat Kejadian):** **Cek Kabar / Verifikasi Hoaks** (menggantikan pelaporan warga yang rawan disinformasi & unggah tanpa login) dengan **kartu bukti siap forward**, panduan aksi kontekstual, dashboard situasi.
- **Hilir (Pasca-kejadian & Eskalasi Terverifikasi):** notifikasi check-in proaktif ke warga di radius terdampak (*"Aman / Terdampak"*), verifikasi lapangan oleh role operasional/relawan, lalu rekap & eskalasi data terverifikasi ke dashboard pemerintah lengkap dengan **Coverage Gap BPS** (estimasi penduduk terpapar vs warga yang melapor/terjangkau) dan **Barometer Klaim**.

> **Batas kewenangan:** Kamasi **bukan** kanal peringatan dini resmi dan **tidak** menerbitkan status gunung api atau peringatan tsunami sendiri. Seluruh keputusan penanganan dan tindak lanjut tetap berada di tangan petugas berwenang (*human-in-the-loop*).

### 3.2 Peran Pengguna

| Peran | Kanal | Hak Akses & Kewenangan |
|---|---|---|
| **Masyarakat** | WhatsApp & Simulator Web | Cek kabar, cek lokasi (+ opt-in simpan kecamatan untuk notifikasi radius), cek status gunung, langganan pantau, membaca panduan siaga, serta merespons **Check-in Keselamatan** (*Aman / Terdampak*) saat ada kejadian di radiusnya. |
| **Relawan / Admin Operasional** | Dashboard Web (wajib login) | Menerima antrean check-in `Terdampak`, melakukan kontak/verifikasi lapangan sesuai wilayah penugasan (`scope_kab`), mencatat kondisi akses & unggah bukti lapangan, lalu mengubah status menjadi `Terverifikasi` atau `Duplikat / Ditolak`. |
| **Admin Pemerintah** | Dashboard Web (wajib login) | Melihat rekap korban **yang sudah terverifikasi operasional**, memantau **Coverage Gap** berbasis estimasi BPS × MAGMA untuk mengirim tim sisir ke kecamatan sunyi sinyal, meninjau/menyetujui tindak lanjut, dan mengunduh ekspor rekap resmi. |

### 3.3 Mengapa Kamasi Menonjol di Mata Juri?
1. **Kanal tanpa hambatan (WhatsApp):** juri bisa langsung mencoba dari ponsel mereka saat presentasi — tidak perlu install aplikasi baru.
2. **Pemanfaatan API MAGMA paling luas:** menggunakan hampir seluruh kelompok endpoint (gunung api, VEN, VONA, VAR, press release, gempa/tsunami, gerakan tanah, wilayah, geospatial `my-location` & WMS, hingga CAP feed).
3. **Berakar pada masalah nyata Sumatera Barat:** bukan aplikasi generik; fitur *Cek Sebelum Mendaki* (Marapi), *Shelter Padang*, *Cek Kabar*, hingga *Pelacak Bantuan & Pemulihan* (galodo Agam/Tanah Datar) semuanya menjawab kasus terdokumentasi.
4. **Senjata utama tim berlatar BPS (Keunggulan Data):**
   - **Provenance penuh:** setiap jawaban menyimpan endpoint sumber, waktu pengambilan, dan versi aturan.
   - **Estimasi paparan penduduk berbasis statistik** dengan kisaran ketidakpastian eksplisit (bukan angka tunggal palsu).
   - **Skor prioritas bantuan yang transparan** dengan dekomposisi kontribusi variabel & uji sensitivitas bobot.
   - **Barometer Klaim** (agregat anonim dengan ambang privasi) mengubah percakapan warga menjadi intelijen mitigasi.
   - **Metodologi & Kamus Data** terdokumentasi rapi, menandakan kematangan tata kelola data.
5. **Keberlanjutan untuk PVMBG (15% bobot):** karena hak ekonomi dialihkan ke PVMBG, Kamasi dirancang modular, open source, terdokumentasi, dan mudah dipelihara/diperluas PVMBG secara nasional.

---

## 4. Prinsip Desain (Tidak Boleh Dilanggar)

| # | Prinsip | Konsekuensi Teknis Wajib |
|---|---|---|
| P1 | **Bukan kanal peringatan resmi.** | Setiap pesan/tampilan bencana wajib memuat footer atribusi (Bagian 13.2). Uji otomatis menggagalkan build jika footer hilang. |
| P2 | **Status gunung disalin persis dari MAGMA.** | Level, tanggal berlaku, dan teks rekomendasi diteruskan apa adanya tanpa ditafsirkan ulang atau diprakirakan. |
| P3 | **Bukti, bukan vonis "HOAKS" mutlak.** | Verdict hanya memakai 5 label baku. Label `❌ Bertentangan` hanya keluar dari aturan eksplisit (level salah atau cocok laporan klarifikasi hoaks PVMBG). |
| P4 | **Semua panggilan MAGMA dari backend, terjadwal, dan di-cache.** | Bot melayani warga dari DB lokal. Token/Secret Key tidak pernah menyentuh sisi klien. |
| P5 | **Cap waktu & penanda kedaluwarsa.** | Kolom `fetched_at` wajib. Data melewati ambang ditandai kedaluwarsa dan dilarang ditampilkan sebagai "terkini". |
| P6 | **Keputusan di tangan manusia.** | Prioritas & alokasi berstatus `diusulkan` sampai disetujui admin; tercatat di `audit_log`. |
| P7 | **Data simulasi wajib berlabel.** | Kolom `is_simulation` pada tabel hilir; UI & pesan WA menampilkan banner **"SIMULASI"**. |
| P8 | **Hanya endpoint resmi.** | Dilarang melakukan scanning, fuzzing, atau mengakses endpoint di luar dokumentasi Postman. |
| P9 | **Komponen open source berlisensi jelas.** | Semua runtime/library/dataset dicatat lisensinya. WhatsApp (proprietary) wajib dimintakan persetujuan tertulis panitia + cadangan simulator web open source. |

---

## 5. Peta Sumber Data & API

### 5.1 MAGMA API (Sumber Utama)

Endpoint `/api/v2/**` membutuhkan Bearer token; **Geospatial** dan **CAP** bersifat publik (tanpa token).

| Kelompok | Endpoint | Auth | Field Kunci | Dipakai Oleh |
|---|---|---|---|---|
| Login | `POST /api/login/stakeholder?app_id=&secret_key=` | – | `token`, `type`, `days_remaining`, `expired_at` | Semua (sekali, disimpan di DB) |
| Daftar gunung | `GET /api/v2/volcano/list` | ✔ | `ga_code`, `smithsonian_id`, `ga_nama_gapi`, `ga_kab_gapi`, `ga_prov_gapi`, `ga_elev_gapi`, `ga_lat_gapi`, `ga_lon_gapi`, `ga_status`, `has_vona`, `since.date` | Kamus gunung, H1, H2, T1, T3 |
| Status & tanggal | `GET /api/v2/volcano/list/status`, `/status-date` | ✔ | `latest[].{level,status,jumlah,daftar_gunungapi[]}` | H2, H5 (perubahan level), T1, T3 |
| VAR (aktivitas 6-jam) | `GET /api/v2/volcano/var`, `/var/:code`, `/var/filter` | ✔ | `gunung_api.*`, `laporan_terakhir.{noticenumber,tanggal,visual,klimatologi,gempa.deskripsi[],rekomendasi}`, `share.url` | H2, T1 (konteks), T3 |
| **VEN (letusan)** | `GET /api/v2/volcano/ven`, `/latest`, `/:id`, `/filter` | ✔ | `id`, `code_ga`, `nama_gunung_api`, `local_datetime`, `iso_datetime`, `tingkat_aktivitas`, `rekomendasi`, `deskripsi.{visual,instrumental}`, `foto` | **T1**, H2, H5, T3 |
| **VONA** | `GET /api/v2/volcano/vona`, `/latest`, `/:uuid`, `/filter` | ✔ | `uuid`, `noticenumber`, `issued`, `code_id`, `cu_code`, `vas`, `vch_summit`, `vch_asl`, `vch_other`, `description`, `share.url` | **T1**, H2, H5, T3 |
| Visual & Seismik | `GET /api/v2/volcano/visual`, `/helicorder` | ✔ | `volcano_code`, `station`, `captured_at`, `urls[]`, `preview.url` | H2 (tautan CCTV), T3 |
| **Laporan Khusus** | `GET /api/v2/press-release`, `/:route` | ✔ | `id`, `title`, `route`, `letter_number`, `date`, `volcano.{code,name}`, `detail_url`, `content` (HTML) | **T1 (klarifikasi hoaks resmi PVMBG!)**, H2, T3 |
| Gerakan Tanah | `GET /api/v2/ground-movement`, `/latest`, `/:id`, `/filter` | ✔ | `id`, `judul`, `local_datetime`, `lat/lng`, `provinsi`, `kabupaten_kota`, `kecamatan`, `deskripsi`, `kerentanan`, `rekomendasi`, `url` | T1, H5, T3 |
| **Gempa & Tsunami** | `GET /api/v2/earthquake-tsunami`, `/latest`, `/:id`, `/filter` | ✔ | `id`, `judul`, `deskripsi`, `rekomendasi`, `local_datetime`, `magnitude`, `kedalaman`, `lat/lng`, `lokasi`, `kota_terdekat`, `berpotensi_tsunami`, `share.url` | **T1**, H5, T3 |
| Dashboard & Highlights | `GET /api/v2/geohazard-dashboard/{gunung-api,rektek,statistics}`, `/home/esdm` | ✔ | Ringkasan aktivitas, rekomendasi teknis, statistik `var/ven/vona` | T3 |
| Wilayah Admin | `GET /api/v2/area/provinces`, `/provinces/:id/cities`, `/cities/:id/districts` | ✔ | `data[].{id,name}` (kode kecamatan 7 digit) | Gazetteer, L1 (kunci join BPS) |
| **My Location** | `GET /api/public/geohazard/my-location?lat=&lng=` | ✘ | `provinsi`, `kab_kota`, `volcano.{namobj,remark,indga}`, `volcano_advisory`, `ground_movement.{unsur,keterangan,zona}`, `earthquake.{kelas,namobj}`, `tsunami` | **H1**, **L1**, H6 |
| **WMS Layer** | `GET /api/public/geohazard/map-layer/wms`, `/layers` | ✘ | Tile PNG zona bahaya; `workspaces: ["pmbgi","stakeholder_pvmbg"]` | H6 |
| **CAP Feed** | `GET /api/public/cap/feed`, `/cap/vona/*`, `/cap/ven/:uuid` | ✘ | Atom XML (cache publik 30 dtk) berisi VONA & VEN terbaru | **H5 (pemicu notifikasi)** |

> [!IMPORTANT]
> **Temuan kunci dari dokumentasi API MAGMA:**
> 1. `press-release` berisi klarifikasi hoaks resmi PVMBG (contoh: *"KONFIRMASI VIDEO HOAKS G. ANAK KRAKATAU"*). Ini sangat kuat untuk fitur T1.
> 2. Data gempa sudah terstruktur (`magnitude`, `kedalaman`, `berpotensi_tsunami`), namun berupa **kajian geologi PVMBG**, bukan katalog seluruh gempa harian.
> 3. Nama lengkap layer WMS tidak tersedia publik (`layers: []`) — harus diminta ke panitia.
> 4. Arti kolom `volcano.indga` belum didokumentasikan — jangan diterjemahkan sepihak menjadi "KRB I/II/III" sebelum dikonfirmasi.
> 5. Kredensial dinonaktifkan setelah masa pengembangan berakhir (kecuali finalis) — wajib implementasi **Mode Snapshot** (Bagian 7.4).

### 5.2 Sumber Data Non-MAGMA

| Sumber | Dipakai Untuk | Cara Akses | Lisensi & Catatan |
|---|---|---|---|
| **BPS** (penduduk per kecamatan: total, umur 0–4 & ≥65, KK, luas) | L1, L2 | Unduh tabel resmi (Kecamatan dalam Angka / SP2020) atau BPS WebAPI | Cek lisensi & cantumkan *"Sumber: BPS"*. **Dilarang memakai logo BPS** atau memberi kesan produk resmi BPS. |
| **OpenStreetMap (OSM)** | Batas kecamatan (L1), peta dasar (H6, T3), titik shelter (H4) | Overpass API / Geofabrik / tile OSM | ODbL — wajib atribusi *"© OpenStreetMap contributors"*. |
| **Kurasi Shelter Padang** | H4 (pilot) | OSM + data publik BPBD/peta jalur evakuasi | Simpan `source` & `verified_at`; beri label *"Bukan data MAGMA"*. |
| **Konten Edukasi Siaga** | H3, T2 | Disusun tim merujuk pedoman BNPB/BMKG/PVMBG & teks `rekomendasi` MAGMA | Simpan `source` dan `reviewed_at`. |
| **Data Operasional Hilir** | L3, L4, L5 | Input relawan/admin; data demo = **simulasi berlabel** | Kolom `is_simulation = true`. |

---

## 6. Batas Penggunaan API & Anggaran Permintaan

| Batas | Nilai | Sumber |
|---|---|---|
| `/api/v2/*` per menit | **60 permintaan** per `app_id` | Dokumentasi Postman |
| `/api/v2/*` per hari | **5.000 permintaan** per `app_id` (reset 00:00 UTC / 07:00 WIB) | Dokumentasi Postman |
| Login sukses / gagal | **1 per jam** sukses; maks **10 per jam** gagal | Dokumentasi + Aturan Lomba |
| `my-location` | 60 permintaan/detik per IP | Dokumentasi Postman |
| Polling | Interval **≥ 3 detik** | Aturan Lomba |
| HTTP 429 | Hormati `Retry-After`, **jangan retry dalam loop** | Dokumentasi Postman |

**Anggaran harian terencana (≈ 1.660 dari 5.000 permintaan/hari, menyisakan >65% untuk pengembangan & pengujian):**
- `public/cap/feed` tiap 60 dtk (publik, tidak mengurangi kuota v2).
- `ven/latest`, `vona/latest`, `earthquake-tsunami/latest`, `ground-movement/latest` tiap 5 mnt → 1.152/hari.
- `volcano/list/status-date`, `geohazard-dashboard/*`, `home/esdm` tiap 15 mnt → 384/hari.
- `volcano/list`, `press-release?limit=20`, `volcano/var` tiap 60 mnt → 72/hari.
- Detail on-demand (`ven/:id`, `vona/:uuid`) saat CAP menemukan entri baru → ≈ 50/hari.

**Kontrol klien HTTP:** satu modul `magma/client.py` dengan token-bucket (≤ 40 req/menit), pencatatan `X-RateLimit-*`, *circuit breaker* (jeda 10 mnt setelah 3× 429/5xx), dan token disimpan persisten di DB (login hanya bila token kosong/401 dengan jeda minimal 1 jam).

---

## 7. Arsitektur Sistem, Stack & Struktur Repo

### 7.1 Diagram Arsitektur

```text
┌───────────────────┐   webhook   ┌──────────────────────────────────────────┐
│ WhatsApp Cloud API│────────────►│ Backend API (FastAPI)                    │
│ (perlu izin)      │◄────────────│  ├─ wa/       adapter, router, state     │
└───────────────────┘    kirim    │  ├─ claims/   extractor, matcher, verdict│
┌───────────────────┐             │  ├─ geo/      my-location, exposure BPS  │
│ Simulator Web Chat│─── HTTP ───►│  ├─ hilir/    needs, aid, recovery, eval │
│ (alternatif OSS)  │             │  ├─ notify/   subscriptions, dispatcher  │
└───────────────────┘             │  ├─ cards/    PNG evidence card renderer │
┌───────────────────┐             │  └─ auth/     staff login, RBAC, audit   │
│ Dashboard Web     │─── HTTP ───►│                                          │
│ (React + MapLibre)│             └────────────────────┬─────────────────────┘
└───────────────────┘                                  ▼
                                        ┌─────────────────────────────┐
                                        │   PostgreSQL + PostGIS      │
                                        └──────────────▲──────────────┘
                                        ┌──────────────┴──────────────┐      ┌───────────┐
                                        │ Worker (APScheduler)        │─────►│ MAGMA API │
                                        │  ingest, CAP poll, geo-batch│      └───────────┘
                                        └─────────────────────────────┘
```

### 7.2 Rekomendasi Stack (Open Source)

| Lapisan | Teknologi | Lisensi |
|---|---|---|
| Backend & Worker | Python 3.12, FastAPI, SQLAlchemy 2, Alembic, httpx, Pydantic, APScheduler | MIT / BSD |
| Database | PostgreSQL + PostGIS | PostgreSQL / GPL |
| NLP Ringan | `rapidfuzz`, `dateparser`, regex (**tanpa LLM berbayar**) | MIT / BSD |
| OCR (P2) | Tesseract + `pytesseract` (`ind`) | Apache-2.0 |
| Render Kartu & PDF | Jinja2 + Playwright (Chromium) / cadangan Pillow; WeasyPrint (PDF) | Apache-2.0 / BSD |
| Frontend | React + Vite + TypeScript, MapLibre GL JS atau Leaflet + OSM | MIT / BSD |
| Infrastruktur | Docker Compose, Caddy/Nginx (HTTPS otomatis) | Apache-2.0 / BSD |

### 7.3 Struktur Direktori Repo

```text
kamasi/
├─ README.md                      # instalasi, fitur, atribusi
├─ LICENSE                        # MIT / Apache-2.0
├─ .env.example                   # tanpa nilai rahasia
├─ docker-compose.yml
├─ docs/
│  ├─ METODOLOGI.md               # cek kabar, estimasi BPS, skor prioritas
│  ├─ DATA_DICTIONARY.md
│  ├─ API_USAGE_MAGMA.md          # peta pemakaian endpoint untuk juri
│  ├─ DEPENDENCIES.md             # nama, versi, sumber, lisensi
│  ├─ AI_USAGE.md                 # daftar asisten AI & kegunaannya
│  └─ SECURITY_AUDIT.md           # output pip-audit & npm audit
├─ apps/
│  ├─ api/app/
│  │  ├─ core/                    # config, db, security, rate limit, logging
│  │  ├─ magma/                   # client.py, schemas.py, parsers.py
│  │  ├─ ingest/                  # jobs ven, vona, var, status, quake, gm, press, area
│  │  ├─ geo/                     # gazetteer.py, mylocation.py, exposure.py
│  │  ├─ claims/                  # extract.py, lexicon.py, match.py, verdict.py
│  │  ├─ wa/                      # webhook.py, router.py, states.py, templates.py, client.py
│  │  ├─ features/                # lokasi.py, mendaki.py, siaga.py, shelter.py, pantau.py
│  │  ├─ notify/                  # detector.py, dispatcher.py
│  │  ├─ hilir/                   # incidents.py, needs.py, aid.py, recovery.py, priority.py, report.py
│  │  ├─ cards/                   # templates/*.html, render.py
│  │  └─ auth/                    # login, RBAC, audit
│  ├─ web/                        # dashboard publik, dashboard staf, simulator chat
│  └─ worker/                     # entrypoint scheduler
├─ data/
│  ├─ content/                    # YAML edukasi siaga bersumber
│  ├─ gazetteer/                  # alias gunung & wilayah Sumbar
│  ├─ bps/                        # CSV penduduk + metadata sumber & lisensi
│  ├─ shelters/                   # shelters_padang.geojson
│  ├─ seed_sim/                   # data simulasi hilir berlabel
│  └─ snapshot/                   # dump DB MAGMA (tanpa kredensial)
└─ scripts/                       # batch_zone_sampling.py, load_bps.py, make_snapshot.py
```

### 7.4 Mode Snapshot (Wajib untuk Penilaian)
Karena kredensial API dinonaktifkan setelah masa pengembangan berakhir (kecuali finalis), sistem menyediakan `DATA_MODE=live|snapshot`:
- Mode `snapshot` memuat dump DB dari `data/snapshot/` dan mematikan job ingest.
- Semua tampilan menampilkan banner: **"Data per {fetched_at WIB}. Bukan data terkini."**
- Fitur Cek Kabar tidak mengeluarkan verdict `✅` untuk klaim "hari ini" jika usia data melewati ambang (6 jam).

---

## 8. Model Data (Skema Database)

### 8.1 Tabel Cache & Provenance MAGMA
- `magma_raw (endpoint, key, fetched_at, http_status, payload jsonb, sha256)` — jejak sumber mentah.
- `volcano (code PK, name, aliases text[], lat, lon, elev, kab, prov, smithsonian_id, has_vona)`
- `volcano_status (code, level, status_text, since, fetched_at)` + `volcano_status_history`
- `var_report (code, noticenumber PK, tanggal, visual, klimatologi, gempa jsonb, rekomendasi, share_url)`
- `ven (id PK, code, occurred_at, level_text, rekomendasi, desc_visual, desc_instr, foto, share_url)`
- `vona (uuid PK, noticenumber, code, issued_at, cu_code, vas, vch_summit, vch_asl, vch_other, description, type, share_url)`
- `press_release (id PK, route, title, date, volcano_code, letter_no, detail_url, is_hoax_clarification bool, content_text)`
- `quake_study (id PK, judul, occurred_at, magnitude, depth_km, lat, lon, lokasi, kota_terdekat, tsunami_potential bool, rekomendasi, share_url)`
- `ground_movement (id PK, judul, occurred_at, lat, lon, prov, kab, kec, kel, rekomendasi, share_url)`
- `admin_area (level, code, name, parent_code, geom, pos geometry(Point))`
- `mylocation_cache (lat_r, lng_r, payload jsonb, fetched_at)` — koordinat dibulatkan 4 desimal, TTL 7 hari.

### 8.2 Tabel Operasional Kamasi
- **Pengguna & Chat:** `wa_user (id, phone_hmac, phone_enc, consent_at)`, `conversation_state (user_id, state, context jsonb, updated_at)`, `subscription (user_id, kind, target_code, active)`.
- **Cek Kabar & Notifikasi:** `claim (id, user_id, received_at, text_hash, extracted jsonb, verdict, score, evidence jsonb, data_fresh_at, rules_version)`, `alert_event (id, source_type, source_id, detected_at, payload jsonb)`, `alert_delivery (event_id, subscription_id, status, sent_at, error)`.
- **Geospasial & BPS:** `shelter (id, name, type, geom, capacity, source, verified_at, status)`, `bps_population (kec_code, year, total, age_0_4, age_65p, households, area_km2, source, license)`, `zone_sample (kec_code, sample_no, geom, volcano_zone, gm_zone, eq_zone, tsunami_zone, sampled_at)`.
- **Hilir & Tata Kelola:** `incident (..., radius_km, is_simulation bool)`, `checkin_dispatch (incident_id, user_id, sent_at, status)`, `victim_checkin (id, incident_id, user_id, kec_code, status ['aman'|'terdampak'], family_count, vulnerable_flags text[], urgent_needs text[], verification_status ['pending'|'verified'|'rejected'], verified_by, access_condition, evidence_photo_path, escalated_at, gov_status)`, `staff_user (id, email, pw_hash, role, scope_kab[])`, `audit_log`.

---

## 9. Mesin Percakapan WhatsApp (Fondasi)

### 9.1 Peta Menu Interaktif (Maks 10 Baris WA List Message)
```text
Kamasi 🌋 — Kabar MAGMA Siaga
1  🔎 Cek Kabar          (forward / ketik kabar bencana)
2  📍 Lokasi Saya        (kirim lokasi GPS)
3  🥾 Status Gunung      (Marapi, Talang, Tandikat, …)
4  🔔 Pantau             (notifikasi gunung / wilayah)
5  🎒 Siap Siaga         (panduan & kartu keluarga)
6  🧭 Shelter Terdekat   (pilot Kota Padang)
7  📦 Info Bantuan       (status distribusi kecamatan)
8  🏗️ Info Pemulihan     (progres layanan & hunian)
9  ℹ️ Tentang & Sumber
```
Perintah teks setara: `menu`, `lokasi`, `gunung marapi`, `pantau marapi`, `berhenti`, `siaga`, `shelter`, `bantuan agam`, `pemulihan agam`, `tentang`.

### 9.2 Urutan Routing Pesan
1. Status delivery webhook → abaikan.
2. Balasan tombol/list interaktif → handler state terkait.
3. Perintah teks/slash → handler fitur.
4. Pesan **lokasi GPS** → H1 (atau H4 jika sedang di alur shelter).
5. Pesan **gambar** → T1 via OCR (P2); jika OCR belum aktif, minta pengguna menyalin teksnya.
6. **Teks bebas** (≥ 20 karakter atau mengandung kata kunci bencana) → langsung masuk **T1 Cek Kabar**; selain itu tampilkan menu.

### 9.3 Aturan Teknis Kanal
- **Adaptor agnostik kanal (`ChannelAdapter`):** WhatsApp Cloud API dan Simulator Web memakai antarmuka yang sama.
- **Idempotensi & Keamanan:** simpan `wamid` untuk cegah proses ganda; validasi `X-Hub-Signature-256`.
- **Rate limit pengguna:** 20 pesan/menit, 200/hari per nomor.
- **Jendela 24 jam WA:** pesan proaktif (notifikasi H5) di luar 24 jam wajib memakai *Message Template* yang disetujui Meta — ajukan sejak Hari 1.
- **Footer wajib:** semua respons bencana melewati `compose_hazard_message()`.

---

## 10. Spesifikasi Rinci Fitur: HULU (H1–H6)

### H1 — Lokasi Saya *(P0 · Pemilik: A, C)*
- **Urgensi:** Warga, pendatang, dan mahasiswa tidak tahu zona rawan tempat tinggalnya (Masalah #4).
- **Mekanisme:** Terima koordinat GPS (validasi lat −11,5…6,5; lng 94,5…141,5) atau teks kecamatan (gazetteer fuzzy ≥ 0,85 → `ST_PointOnSurface`). Cek `mylocation_cache` (4 desimal) → jika miss panggil `GET /api/public/geohazard/my-location`. Tampilkan zona gunung api (`namobj`, `remark`), gerakan tanah (`unsur`, `keterangan`), gempa (`kelas`), tsunami, plus gunung api terdekat (haversine ke `volcano`) beserta level & tanggal berlakunya.
- **Data:** `my-location`, `volcano`, `volcano_status`, `admin_area`.
- **Aturan:** Jangan menerjemahkan `indga` menjadi "KRB X" sebelum dikonfirmasi. Koordinat mentah tidak disimpan (hanya kode kecamatan).
- **Kriteria selesai:** 10 koordinat uji (Padang, Bukittinggi, Koto Baru, Mentawai, titik laut, dll.) konsisten dengan API; respons < 2 dtk saat cache hangat.

### H2 — Status Gunung & Cek Sebelum Mendaki *(P0 · Pemilik: B, C)*
- **Urgensi:** Belajar dari tragedi Marapi Des 2023 (75 pendaki, 23 meninggal), pendaki & warga butuh satu ringkasan akurat soal level aktivitas dan rekomendasi resmi PVMBG (Masalah #2, #3).
- **Mekanisme:** Pilih gunung (prioritaskan Sumbar: Marapi, Talang, Tandikat) → ambil dari DB lokal: level & tanggal berlaku (`volcano_status`), **teks rekomendasi asli** (`var_report.rekomendasi` / `ven.rekomendasi`), letusan terakhir (`ven`), VONA terakhir (`cu_code`), ringkasan laporan 6-jam (`var_report`), tautan CCTV (`visual`), dan laporan khusus 30 hari (`press_release`). Tambahkan pengingat umum cek izin BKSDA/Taman Nasional.
- **Data:** `volcano/list`, `list/status-date`, `var/:code`, `ven`, `vona`, `visual`, `press-release`.
- **Aturan:** Level & rekomendasi disalin *byte-per-byte* tanpa diubah. **Dilarang menyatakan "boleh/tidak boleh mendaki".**
- **Kriteria selesai:** Uji 5 gunung; teks rekomendasi identik dengan MAGMA; footer atribusi selalu tampil.

### H3 — Siap Siaga *(P1 · Pemilik: C, A)*
- **Urgensi:** Minimnya literasi evakuasi dan kebiasaan mengungsi memakai kendaraan memicu kemacetan saat darurat (Masalah #4).
- **Mekanisme:** Pilih topik (`Gempa`, `Tsunami`, `Gunung api`, `Gerakan tanah/galodo`, atau otomatis dari hasil H1). Kirim modul ringkas bertahap (*Sebelum → Saat → Sesudah*), daftar centang Tas Siaga, dan generator **Kartu Siaga Keluarga** (PNG berisi titik kumpul & kontak darurat, tidak disimpan di server).
- **Data:** `data/content/*.yaml` (bersumber BNPB/BMKG/PVMBG/KOGAMI) + kutipan `rekomendasi` MAGMA.
- **Kriteria selesai:** 4 topik × 3 fase tersedia, kartu bisa diteruskan, setiap modul mencantumkan sumber.

### H4 — Shelter & Jalur Evakuasi (Pilot Padang) *(P2 · Pemilik: C, A)*
- **Urgensi:** Pendatang/warga Padang tidak tahu lokasi shelter terdekat, sementara sebagian shelter tidak selalu terawat/terkunci (Masalah #4, #5).
- **Mekanisme:** Terima lokasi → query PostGIS 3 shelter terdekat radius 5 km (`ST_DWithin` + `<->`). Tampilkan nama, jenis, **jarak garis lurus**, tanggal verifikasi (`verified_at`), dan link peta OSM.
- **Data:** `shelter` (OSM + kurasi manual 20–40 titik Padang, **bukan data MAGMA**).
- **Aturan:** Wajib tampilkan catatan: *"Bukan data MAGMA. Kondisi fisik (terkunci/rusak) tidak terpantau real-time."*
- **Kriteria selesai:** ≥ 20 titik bersumber jelas; query < 300 ms.

### H5 — Pantau / Notifikasi *(P1 · Pemilik: A)*
- **Urgensi:** Erupsi freatik terjadi mendadak; warga butuh pemberitahuan begitu VONA/VEN atau status baru terbit (Masalah #3).
- **Mekanisme:** Perintah `pantau marapi`, `pantau agam`, `pantau sumbar`, `berhenti`. Worker memantau `public/cap/feed` tiap 60 dtk, `earthquake-tsunami/latest` & `ground-movement/latest` tiap 5 mnt, serta perubahan `list/status-date` tiap 15 mnt. Event baru dicocokkan ke pelanggan (dedup per `(event_id, user)`, maks 10 pesan/jam/user) lalu dikirim via template WA (atau simulator web).
- **Aturan:** Gunakan frasa *"Info terbaru dari MAGMA"*, bukan *"peringatan dini resmi"*.
- **Kriteria selesai:** Injeksi event uji memicu tepat 1 notifikasi ke pelanggan relevan dalam < 2 mnt; `berhenti` menghentikan pengiriman.

### H6 — Peta Risiko Web *(P0 dasar / P1 WMS · Pemilik: C)*
- **Urgensi:** Visualisasi zona rawan dan pemanfaatan geospasial MAGMA (Masalah #4).
- **Mekanisme:** Peta MapLibre/Leaflet (dasar OSM) fokus Sumbar + marker gunung (berwarna per level), gempa kajian, gerakan tanah + lapisan WMS MAGMA (`/api/public/geohazard/map-layer/wms`, nama layer diminta ke panitia). Klik titik → panggil `my-location` via backend → popup sama seperti H1.
- **Kriteria selesai:** Peta & klik lokasi berjalan tanpa token di klien; bilah atribusi permanen tampil.

---

## 11. Spesifikasi Rinci Fitur: TENGAH (T1–T3)

### T1 — Cek Kabar / Verifikasi Hoaks *(P0 · Fitur Andalan · Pemilik: B, C, A)*
- **Urgensi:** Hoaks erupsi/gempa/tsunami memicu kepanikan dan salah evakuasi (Masalah #1).
- **Alur:** `Pesan → normalisasi → ekstraksi klaim → cek kesegaran data → cari kandidat bukti di DB → skoring → aturan verdict → render kartu PNG → kirim`.
- **Ekstraksi (rule-based, tanpa LLM berbayar):**
  - *Jenis bahaya:* leksikon `VOLCANO`, `QUAKE`, `TSUNAMI`, `GROUNDMOVE`.
  - *Gunung & Wilayah:* fuzzy match ke `volcano` (≥ 0,88) dan `admin_area` (≥ 0,85).
  - *Waktu:* `dateparser` Indonesia + regex ("barusan", "tadi pagi", tanggal/jam); jika kosong → default 24 jam (`time_implicit=true`).
  - *Angka & jenis klaim:* magnitudo, level gunung, tinggi kolom abu; klasifikasi `EVENT`, `STATUS`, `PREDICTION`, `QUESTION`.
- **Pencarian bukti & skoring:**
  - Kandidat: `ven`, `vona`, `var_report` (24 jam), `volcano_status` (terkini), `press_release` dengan `is_hoax_clarification=true` (90 hari), `quake_study` (48 jam), `ground_movement` (7 hari).
  - Formula: `skor = 0,40·lokasi + 0,30·waktu + 0,30·detail` (setelah gerbang jenis lolos).
- **5 Label Verdict Baku (urutan evaluasi ketat):**
  1. `⏳ Data belum terkini` — bila sinkronisasi terakhir melewati ambang (30 mnt live / 6 jam snapshot). Tidak boleh mengeluarkan `✅`.
  2. `❌ Bertentangan dengan data MAGMA` — **hanya jika** (a) klaim level gunung berbeda dari `volcano_status` resmi, ATAU (b) cocok dengan laporan khusus klarifikasi hoaks PVMBG (kemiripan ≥ 0,7).
  3. `✅ Sesuai data MAGMA` — skor ≥ 0,80 dan tanpa kontradiksi detail.
  4. `⚠️ Sebagian sesuai` — skor 0,50–0,79 atau kejadian cocok tetapi skala/dampak berbeda (tampilkan perbandingan *"Klaim vs Data MAGMA"*).
  5. `🔍 Belum ditemukan di data MAGMA` — skor < 0,50 / tidak ada kandidat. Wajib sertakan catatan: *"Ini bukan bukti kejadian tidak terjadi. MAGMA hanya memuat kajian gempa tertentu."*
  6. `ℹ️ Di luar cakupan / prediksi` — bukan bencana geologi atau klaim prediksi masa depan (kutip imbauan resmi MAGMA).
- **Aturan Tsunami:** selalu sertakan *"Peringatan tsunami resmi hanya dari BMKG. Ikuti arahan BPBD/otoritas setempat."*
- **Kartu Bukti (PNG 1080×1350 + caption teks):** memuat verdict, ringkasan klaim, maks 3 bukti MAGMA + tautan `share.url`, perbandingan perbedaan (jika ⚠️/❌), catatan batasan, footer atribusi wajib, dan ID kartu.
- **Peningkatan (P2):** OCR gambar screenshot (Tesseract `ind`, batas JPEG/PNG ≤ 5 MB, 5 gambar/jam/nomor) dan cek judul URL (dengan proteksi anti-SSRF).
- **Kriteria selesai:** Set uji emas ≥ 40 klaim mencapai kesesuaian ≥ 90% dengan **0 salah label `❌`**.

### T2 — Panduan Aksi Kontekstual *(P1 · Pemilik: C)*
- **Urgensi:** Warga butuh langkah konkret di 30 menit pertama setelah menerima kabar/notifikasi (Masalah #1, #4).
- **Mekanisme:** Tombol *"Apa yang harus saya lakukan?"* setelah T1/H5 menampilkan: (1) kutipan asli `rekomendasi` PVMBG dari entri bukti, dipisahkan secara visual dari (2) panduan umum fase "Saat" (H3) dan rujukan kanal resmi (BPBD/BMKG/PVMBG).

### T3 — Dashboard Situasi Web *(P0 minimal · Pemilik: C)*
- **Urgensi:** Gambaran situasi terpadu untuk relawan, pemerintah, dan demonstrasi langsung pemanfaatan MAGMA ke juri.
- **Widget publik (tanpa login):** status gunung per level (sorot Sumbar), 10 VEN/VONA terbaru, kajian gempa & gerakan tanah terbaru, sorotan laporan khusus/klarifikasi hoaks (`press-release`), statistik `geohazard-dashboard/statistics`, rekomendasi teknis (`rektek`), indikator **kesegaran data** (hijau/kuning/merah), dan **Barometer Klaim**.

---

## 12. Spesifikasi Rinci Fitur: HILIR (L1–L5)

> Alur Hilir dibuat ramping dan realistis untuk 3 orang: **Notifikasi Check-in Radius → Verifikasi Role Operasional → Eskalasi & Coverage Gap Role Pemerintah**. Data demo bersifat **simulasi berlabel (`is_simulation=true`)**.

### L1 — Estimasi Paparan Penduduk & Baseline BPS *(P1 · Pemilik: B)*
- **Urgensi:** Pendataan manual pascabencana lambat (Masalah #7). Pemerintah butuh baseline cepat jumlah penduduk dan kelompok rentan di kecamatan terdampak.
- **Mekanisme (pra-proses):**
  1. Muat poligon kecamatan Sumbar (OSM `admin_level=6`, ±180 kecamatan) & cocokkan kodenya dengan `area/cities/:id/districts` MAGMA.
  2. Buat titik sampel per kecamatan (`ST_PointOnSurface` + grid 3×3 untuk kecamatan dalam radius 30 km dari gunung api).
  3. Panggil `my-location` tiap titik (jeda ≥ 3 dtk, single-thread) → simpan di `zone_sample`.
  4. Gabungkan dengan `bps_population` (total, umur 0–4 th, ≥65 th, KK) via kode kecamatan 7 digit.
  5. Hitung `frac_zona = sampel_di_zona / total_sampel` dan **kisaran paparan** (`batas_bawah = penduduk × frac_zona`, `batas_atas = penduduk` bila `frac_zona > 0`).
- **Aturan:** Wajib tampilkan label: *"Estimasi tingkat kecamatan dengan asumsi penduduk merata. Bukan data resmi paparan."* Tanpa logo BPS.

### L2 — Notifikasi Radius & Safety Check-in Warga via WA *(P1 · Pemilik: A, C)*
- **Urgensi:** Menjemput bola status warga di radius kejadian tanpa menunggu tim survei turun dari nol (Masalah #6, #7).
- **Mekanisme:**
  1. Warga yang pernah melakukan *Lokasi Saya* (H1) atau *Pantau* (H5) dapat menyetujui penyimpanan kecamatan/titik domisili (*opt-in* UU PDP).
  2. Saat worker mendeteksi kejadian baru (`VEN`, `earthquake-tsunami`, `ground-movement`), sistem menentukan kecamatan/radius terdampak dan mengirim notifikasi WA: *"Terdeteksi kejadian [MAGMA] di sekitar wilayah Anda. Apakah Anda dan keluarga terdampak?"*
  3. Tombol cepat: **`[✅ Saya Aman]`** dan **`[🆘 Terdampak / Butuh Bantuan]`**.
  4. Jika memilih `Terdampak`, bot menanyakan 3 isian singkat: jumlah anggota keluarga, ada balita/lansia/sakit, dan kebutuhan mendesak (`Air Bersih`, `Medis`, `Evakuasi`, `Makanan/Selimut`).
- **Aturan privasi & keamanan:** Nomor WA disimpan terenkripsi dan di-mask pada antarmuka; warga tidak mengunggah foto di WA tanpa login.

### L3 — Antrean Tindak Lanjut Role Operasional / Relawan *(P1 · Pemilik: A, C)*
- **Urgensi:** Mencegah data palsu/duplikat langsung masuk ke keputusan pemerintah dan memastikan konteks akses jalan lapangan tercatat (Masalah #6, #7).
- **Mekanisme:**
  1. Tiket `Terdampak` masuk ke antrean `Menunggu Verifikasi` di dashboard Relawan sesuai `scope_kab`.
  2. Relawan melakukan kontak/pengecekan lapangan, mencatat kondisi akses jalan (`Lancar` / `Terbatas` / `Terputus`), opsional mengunggah foto bukti lapangan (wajib login, JPEG/PNG ≤ 5 MB, cek magic bytes, strip EXIF), lalu memilih **`Verifikasi & Teruskan ke Pemerintah`** atau **`Duplikat / Ditolak`**.
  3. Setiap perubahan menulis `audit_log`.

### L4 — Rekap Eskalasi Pemerintah & Coverage Gap BPS *(P1 · Pemilik: B, C)*
- **Urgensi:** Memberi pemerintah data korban yang sudah bersih sekaligus mendeteksi daerah sunyi laporan akibat sinyal putus/terisolir (Masalah #6, #7, #8).
- **Mekanisme:**
  1. Dashboard Pemerintah **hanya** menampilkan rekap laporan berstatus `Terverifikasi` dari role Operasional, dikelompokkan per kecamatan & kebutuhan mendesak.
  2. **Coverage Gap (Keunggulan BPS):** menyandingkan **Estimasi Penduduk Terpapar (L1)** vs **Jumlah Check-in Warga** vs **Korban Terverifikasi**. Kecamatan dengan paparan tinggi namun rasio check-in sangat rendah (atau akses `Terputus`) ditandai merah sebagai **"Prioritas Tim Sisir"**.
  3. Pemerintah menandai status tindak lanjut (`Diterima` → `Tim Dikirim` → `Ditangani`) dan dapat mengekspor rekap CSV/laporan resmi.

### L5 — Barometer Klaim *(P1 · Pemilik: B, C)*
- **Urgensi:** Memetakan penyebaran isu/hoaks per wilayah dan jenis bencana untuk mendukung edukasi pascabencana (Masalah #1).
- **Mekanisme:** Agregat publik `claim` per jenis bahaya, verdict, kab/kota, dan hari. **Ambang privasi:** sel < 5 klaim digabung ke `"Lainnya"`, tanpa teks mentah atau identitas pelapor.

---

## 13. Layanan Bersama (Shared Services)

1. **Pembuat Kartu (`cards/`):** HTML Jinja2 → Playwright screenshot → PNG ≤ 1 MB (cache berbasis hash konten; cadangan Pillow). Gunakan ikon + teks (aksesibel) dan font open source (Inter).
2. **Atribusi Wajib (`compose_hazard_message`):** otomatis menyisipkan pada setiap keluaran bencana:
   ```text
   Sumber: MAGMA Indonesia, PVMBG | Diperbarui: {waktu_wib}
   Kamasi bukan kanal peringatan resmi PVMBG.
   ```
   Dilarang menggunakan logo PVMBG, Badan Geologi, ESDM, atau BPS.
3. **Autentikasi & RBAC (`auth/`):** akun staf (`argon2`), cookie `HttpOnly/Secure/SameSite=Lax`, proteksi CSRF, batas gagal login, RBAC relawan (`scope_kab`) vs admin. Tanpa login = tidak ada akses unggah/admin.
4. **Audit Trail (`audit_log`):** mencatat siapa, apa, sebelum, sesudah, dan kapan untuk setiap perubahan operasional dan persetujuan.

---

## 14. Jadwal Sinkronisasi Worker

| Job | Endpoint | Interval | Keterangan |
|---|---|---|---|
| `login_guard` | `POST /api/login/stakeholder` | Hanya bila token kosong/401 (jeda ≥ 1 jam) | Simpan token di DB |
| `cap_poll` | `public/cap/feed` | 60 detik | Deteksi VEN/VONA baru (publik) |
| `ingest_latest` | `ven`, `vona`, `earthquake-tsunami`, `ground-movement` (`/latest`) | 5 menit | Data terkini & pemicu H5 |
| `ingest_status` | `volcano/list/status-date` | 15 menit | Status & deteksi perubahan level |
| `ingest_dashboard` | `geohazard-dashboard/*`, `home/esdm` | 15 menit | Widget T3 |
| `ingest_var` | `volcano/var` | 60 menit | Laporan 6-jam untuk H2 |
| `ingest_ref` | `volcano/list`, `press-release?limit=20`, `visual` | 60 menit | Referensi & klarifikasi hoaks |
| `ingest_area` | `area/*` | Sekali + mingguan | Gazetteer wilayah |
| `backfill` | `*/filter`, `press-release` (90 hari) | Sekali saat awal | Riwayat bukti T1 |
| `geo_batch` | `my-location` (titik sampel) | Sekali (manual) | Pra-proses L1 |
| `snapshot` | Dump DB lokal | Manual sebelum submit | Mode Snapshot |

---

## 15. Keamanan & Privasi

*(Bobot keamanan = 7% dari 20% aspek Fungsionalitas & Implementasi Teknis)*

- **Rahasia:** Secret Key, token MAGMA, token WA hanya di `.env` server. Sediakan `.env.example` kosong. Jalankan `gitleaks` sebelum submit.
- **Sanitasi Input & HTML:** validasi Pydantic; sanitasi HTML dari `deskripsi`/`rekomendasi` MAGMA (allowlist via `nh3`/`bleach`) sebelum dirender di web.
- **Unggahan Berkas:** hanya pengguna login, JPEG/PNG ≤ 5 MB, cek *magic bytes*, hapus EXIF, nama file acak, simpan di luar webroot.
- **Transport & Webhook:** wajib HTTPS untuk demo daring; verifikasi tanda tangan HMAC webhook WA; rate limit per nomor & per IP.
- **Privasi (UU PDP):** nomor disimpan sebagai HMAC-SHA256 ber-pepper (enkripsi hanya untuk pelanggan aktif H5); koordinat mentah & teks klaim mentah tidak disimpan permanen; perintah `hapus data saya` menghapus data terkait.
- **Audit Dependensi:** jalankan `pip-audit` & `npm audit`, perbaiki temuan kritis, lampirkan laporan di `docs/SECURITY_AUDIT.md`.
- **Etika Uji Keamanan:** uji hanya terhadap sistem milik tim sendiri. Jika menemukan kerentanan pada API MAGMA secara tak sengaja, laporkan tertutup ke panitia maksimal 1×24 jam.

---

## 16. Pengujian & Set Uji Emas

- **Unit & Kontrak:** uji ekstraksi klaim, skoring, verdict, skor prioritas, rate limiter, parser CAP, serta fixture respons Postman.
- **Atribusi:** pemindai otomatis memastikan seluruh template keluaran bencana memiliki footer wajib.
- **Beban Ringan:** 50 pengguna paralel di simulator web tidak boleh memicu lonjakan panggilan keluar ke MAGMA.
- **Set Uji Emas Cek Kabar (≥ 40 kasus dari data nyata):**
  - 8 kasus `✅`, 8 kasus `⚠️`, 6 kasus `❌`, 8 kasus `🔍`, 6 kasus `ℹ️`, dan 4 kasus *adversarial* (typo, bahasa daerah, pesan panjang, klaim ganda).
  - **Target:** akurasi ≥ 90%, **0 salah label `❌`**.

---

## 17. Validasi Lapangan, Pembagian Tugas & Rencana Kerja 7 Hari

### 17.1 Validasi Lapangan Cepat (Hari 1, Paralel)
Wawancara singkat 5–8 orang (telepon/chat): warga Padang & Agam, pendaki Marapi, relawan lokal, atau pengurus KOGAMI/BPBD. Tanyakan: sumber kabar saat bencana, pengalaman menerima hoaks, pengetahuan soal shelter/jalur evakuasi, dan kebutuhan informasi 30 menit pertama. Kutipan & ringkasan singkat dimasukkan ke slide masalah.

### 17.2 Pembagian Peran (3 Orang)

| Peran | Tanggung Jawab Utama |
|---|---|
| **A — Backend & Integrasi** | Klien MAGMA + rate limiter, ingest worker, WA adapter + router, H1, H5, auth dashboard, API L3–L5, deploy HTTPS, keamanan |
| **B — Data & Logika** | Gazetteer, ekstraksi klaim, matcher & verdict (T1), H2, pra-proses L1 (BPS + sampling), skor prioritas L2, metrik L5, set uji emas, `METODOLOGI.md` |
| **C — Produk & Frontend** | Kartu bukti, simulator chat, dashboard (T3, H6, L3–L5 UI), konten H3, data shelter H4, wawancara lapangan, dokumentasi, video & presentasi |

### 17.3 Rencana Kerja 7 Hari

> [!WARNING]
> Peraturan lomba mencantumkan masa pengembangan **10–13 Des** dan pengumpulan **sebelum 14 Des 2026**. Pastikan ke panitia apakah ada perpanjangan. **Strategi aman: seluruh P0 wajib selesai dan bisa didemokan pada Hari 4.**

| Hari | A (Backend) | B (Data & Logika) | C (Produk & Frontend) | Milestone |
|---|---|---|---|---|
| **1** | Repo, Docker, login & klien MAGMA + limiter; **ajukan izin WA + template + minta nama layer WMS** | Gazetteer dari `volcano/list` & `area/*`; verifikasi kode kec vs BPS; skema DB | Wawancara 5–8 orang, desain kartu, kerangka web | Semua endpoint MAGMA terpanggil & masuk DB |
| **2** | Ingest VEN/VONA/status/quake/gm/press + backfill | Ekstraksi klaim v1 & leksikon | Simulator chat & renderer kartu | DB terisi, kartu bukti terender |
| **3** | Adaptor WA/simulator, router, H1 | Matcher, skor, verdict (T1), H2 | Dashboard T3 + peta H6 | **T1 & H2 jalan di simulator** |
| **4** | Webhook WA (jika izin), H5 awal (CAP) | Set uji emas (40 kasus) & tuning | Integrasi kartu, halaman metodologi | **P0 SELESAI** (Tag `v0.1`, siap kumpul darurat) |
| **5** | Auth dashboard, H5 selesai, API L3 | L1 (sampling `my-location` + BPS), L2 skor | Konten H3, UI L3 | Hulu & Tengah lengkap |
| **6** | API L4/L5, `pip-audit`, `gitleaks`, deploy HTTPS | Uji stabilitas L2, metrik L5 | UI L4, dokumentasi, daftar lisensi, `AI_USAGE.md` | Hilir (simulasi) jalan penuh |
| **7** | Mode Snapshot, hardening, buffer | Uji akhir & perbaikan verdict | Video demo, slide, latihan presentasi | Paket pengumpulan final |

---

## 18. Skrip Demo, Pemetaan Kriteria Juri & Kepatuhan

### 18.1 Skrip Demo (±5 Menit)
1. **Masalah nyata Sumbar (45 dtk):** tragedi Marapi 2023, hoaks erupsi, serta temuan Ombudsman/Kemenkes/Padek soal bantuan & pemulihan Agam–Tanah Datar + kutipan wawancara.
2. **Hulu (45 dtk):** kirim lokasi GPS di WA → tampil zona rawan (`my-location`). Buka *Cek Sebelum Mendaki: Marapi* → tampil status & rekomendasi asli PVMBG.
3. **Tengah — Live Interaktif (60 dtk):** undang juri men-forward pesan klaim ke nomor WA Kamasi → dalam hitungan detik keluar **Kartu Bukti** siap forward kembali ke grup.
4. **Notifikasi (30 dtk):** tunjukkan `/pantau Marapi` dan balasan dari data CAP/VEN/VONA terbaru.
5. **Hilir & Keunggulan Data (60 dtk):** picu notifikasi check-in radius di WA (`Aman / Terdampak`) → tunjukkan tiket masuk ke dashboard Operasional untuk diverifikasi relawan → buka dashboard Pemerintah yang menampilkan rekap terverifikasi + **Coverage Gap BPS** (estimasi paparan vs warga terjangkau).
6. **Penutup (30 dtk):** metodologi transparan, keamanan, Mode Snapshot, dan desain modular agar mudah dipelihara PVMBG.

*(Siapkan video cadangan & simulator web bila sinyal atau WA terkendala saat demo.)*

### 18.2 Pemetaan ke Kriteria Penilaian

| Kriteria | Bobot | Kekuatan Kamasi |
|---|---|---|
| Relevansi & dampak ketangguhan | 25% | Masalah Sumbar terdokumentasi berita & wawancara, siklus hulu–hilir, kanal WhatsApp tanpa friksi |
| Inovasi & kreativitas | 20% | Verifikasi klaim berbasis data live & klarifikasi hoaks PVMBG, kartu *counter-forward*, paparan BPS & prioritas transparan |
| Pemanfaatan & integrasi API MAGMA | 20% | Memakai hampir seluruh modul endpoint (v2, Geospatial, CAP), disorot di UI & `API_USAGE_MAGMA.md` |
| Fungsionalitas & teknis (termasuk 7% keamanan) | 20% | Arsitektur cache & rate limiter, RBAC, sanitasi, Mode Snapshot, audit dependensi & uji emas |
| Keberlanjutan & potensi pengembangan | 15% | Modular, 100% stack open source, terdokumentasi rapi, siap dipelihara & diperluas PVMBG secara nasional |

### 18.3 Checklist Kepatuhan & Dokumen Wajib Kumpul

**Kepatuhan Teknis:**
- [ ] Atribusi `"MAGMA Indonesia, PVMBG"`, waktu pembaruan, dan disclaimer *"bukan kanal peringatan resmi"* di **setiap** tampilan bencana.
- [ ] Status & tingkat aktivitas gunung disalin persis dari MAGMA (tidak ditafsirkan ulang).
- [ ] Cache disertai waktu pembaruan; data kedaluwarsa ditandai dan tidak disebut terkini.
- [ ] Login ≤ 1×/jam, tanpa polling < 3 dtk, 1 pasang kredensial, hanya di server (`.env.example` tersedia, riwayat git bersih).
- [ ] Hanya endpoint dari dokumentasi resmi; tanpa scanning/fuzzing.
- [ ] Dashboard/unggah/admin wajib login; validasi input & file ketat; demo daring memakai HTTPS.
- [ ] Tanpa logo PVMBG, Badan Geologi, ESDM, atau BPS dengan kesan layanan resmi.
- [ ] Data simulasi berlabel **SIMULASI** secara eksplisit.
- [ ] Persetujuan tertulis panitia untuk WhatsApp Cloud API (proprietary).

**Paket Pengumpulan:**
- [ ] Kode sumber lengkap + `README.md` + `docker-compose.yml` + Mode Snapshot.
- [ ] Aplikasi dapat didemokan (URL HTTPS + simulator + nomor WA uji).
- [ ] Dokumentasi singkat + `docs/API_USAGE_MAGMA.md` + `docs/METODOLOGI.md`.
- [ ] Video singkat demonstrasi aplikasi.
- [ ] `docs/DEPENDENCIES.md` (nama, versi, sumber, lisensi semua komponen & dataset).
- [ ] `docs/SECURITY_AUDIT.md` (hasil `pip-audit` & `npm audit`).
- [ ] `docs/AI_USAGE.md` (daftar asisten AI yang dipakai & kegunaannya).
- [ ] Surat pengalihan hak ekonomi yang ditandatangani seluruh anggota tim.

---

## 19. Checklist Aksi Hari 1 & Pertanyaan Terbuka

### 19.1 Kirim Tertulis ke Panitia (Hari 1)
1. **Persetujuan penggunaan WhatsApp Cloud API** (layanan runtime proprietary) — sertakan penjelasan bahwa simulator web (open source) menjadi alternatif penuh.
2. **Daftar nama layer WMS** (`workspace:layer`) untuk wilayah Sumatera Barat (gunung api, gempa, tsunami, gerakan tanah).
3. Makna kolom `volcano.indga` pada `my-location` dan parameter `period` pada `geohazard-dashboard/statistics`.
4. Konfirmasi **tenggat waktu** pengumpulan (aturan tertulis: sebelum 14 Des 2026) dan status kredensial saat penilaian.
5. Lisensi open source yang diharapkan PVMBG (mis. Apache-2.0 atau MIT).

### 19.2 Asumsi Teknis yang Harus Dibuktikan Hari 1
- Cocokkan 10 sampel kode kecamatan 7 digit dari `area/cities/:id/districts` MAGMA dengan kode kecamatan BPS.
- Uji 15 koordinat Sumatera Barat ke `my-location` untuk memastikan kelengkapan zona.
- Cek ketersediaan data `ven/filter`, `var/:code`, dan `earthquake-tsunami/filter` untuk Marapi, Talang, Tandikat, dan wilayah Sumbar.
- Cek lisensi data penduduk BPS kecamatan Sumbar & ketersediaan titik shelter Padang di OSM.
- Ajukan *Message Template* WhatsApp untuk fitur Pantau (H5) agar sempat disetujui Meta.

---

## 20. Deskripsi Singkat untuk Pendaftaran

**Kamasi (Kabar MAGMA Siaga)** adalah pendamping kebencanaan geologi berbasis WhatsApp dan dashboard web untuk Sumatera Barat yang mengintegrasikan siklus hulu hingga hilir dengan sumber utama data resmi **MAGMA Indonesia, PVMBG**. Di tahap **hulu**, warga dapat mengecek zona rawan di lokasinya, memeriksa status serta rekomendasi resmi gunung api sebelum mendaki, mempelajari panduan siap siaga, dan berlangganan pembaruan aktivitas gunung atau wilayah. Di tahap **tengah**, warga dapat meneruskan kabar atau isu bencana untuk dicocokkan secara otomatis dengan data kejadian dan laporan klarifikasi resmi MAGMA, lalu menerima kartu bukti visual yang mudah dibagikan kembali untuk memutus penyebaran hoaks. Di tahap **hilir**, relawan dan pemerintah memanfaatkan dashboard berbasis data statistik (BPS) dan zona MAGMA untuk memperkirakan paparan penduduk, menyusun rekomendasi prioritas bantuan secara transparan, melacak distribusi bantuan, serta memantau progres pemulihan yang ringkasannya dapat diakses warga melalui WhatsApp. Kamasi bukan kanal peringatan resmi dan tidak menerbitkan status bencana sendiri, melainkan menjembatani data kebencanaan resmi agar cepat dipahami dan ditindaklanjuti.
