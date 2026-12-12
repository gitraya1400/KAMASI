# SIAGA OPS: Ultimate Guide

**Jalur cepat dan terukur untuk menindaklanjuti rekomendasi mitigasi bencana geologi**
MAGMA API Hackathon 2026 · Penyelenggara: PVMBG, Badan Geologi, Kementerian ESDM
Status dokumen: rancangan matang, **belum diuji terhadap API langsung**. Hal yang belum diverifikasi ditandai **[CEK]**.
Diperbarui 11 Des 2026: menambah inti sistem (Bagian 4), peran (Bagian 6), jenis tindakan dan dasar skor (Bagian 7), serta daftar data dan sumbernya (Bagian 12).
Diperbarui 12 Des 2026: pembagian tim (Bagian 14) disesuaikan dengan kode di `kamasi/`.

---

## Cara Membaca Dokumen Ini

| Kalau Anda ingin... | Baca |
|---|---|
| Paham ide dalam 2 menit | Bagian 1 |
| Paham inti sistem dan alurnya | Bagian 4 |
| Tahu fitur apa saja | Bagian 5 |
| Tahu peran tiap pengguna | Bagian 6 |
| Tahu dasar tindakan dan perhitungan skor | Bagian 7 |
| Tahu bagaimana keefektifan dibuktikan tanpa uji lapangan | Bagian 9 |
| Menyiapkan demo | Bagian 10 |
| Tahu data apa yang dibutuhkan dan dari mana | Bagian 12 |
| Membagi kerja tim | Bagian 14 |
| Mengisi formulir pendaftaran | Bagian 18 |

---

## 1. Ringkasan Satu Halaman

**Masalah.** PVMBG mengeluarkan rekomendasi mitigasi. Rekomendasi itu hanya berguna bila sampai ke daerah dan ditindaklanjuti dengan cepat. Belum ada cara terukur untuk melihat **kapan rekomendasi sampai, dipahami, dan ditindaklanjuti**, dan relawan serta komunitas sering bergerak lebih dulu tanpa terhubung ke pemerintah.

**Solusi.** SIAGA OPS adalah jalur komunikasi dua arah antara ESDM (PVMBG dan Pos Pengamatan Gunung Api), pemerintah daerah, serta relawan dan komunitas.

```
 TURUN   Rekomendasi resmi MAGMA  ->  kontak daerah  ->  konfirmasi  ->  eskalasi bila terlambat
 NAIK    Laporan lapangan relawan ->  verifikasi      ->  pemda       ->  kolaborasi
 UKUR    Dasbor waktu komunikasi dan tindak lanjut untuk ESDM
```

**Dua sub-topik yang dijawab**
1. Sistem informasi untuk pemerintah daerah, komunitas, relawan, dan pemangku kepentingan lainnya.
2. Sistem pendukung pengambilan keputusan dalam mitigasi bencana.

**Pembeda utama**
- Pengguna utamanya ESDM, dan ukurannya terhubung ke indikator resmi Badan Geologi (Indeks Mitigasi Bencana Geologi).
- Fokus pada **kecepatan dan keterukuran tindak lanjut**, bukan peta atau notifikasi massal untuk warga (sudah ada).
- Keefektifan dibuktikan lewat **uji data** terhadap kejadian lampau dan dokumen resmi, bukan lewat klaim.
- Skor prioritas hanya **satu langkah** (mengurutkan). Inti sistem adalah jalur cepat dan pelacak tindak lanjut (Bagian 4).

**Yang tidak dilakukan:** menerbitkan peringatan, mengubah status, memprediksi bencana, mengelola logistik bantuan.

---

## 2. Latar Belakang

### 2.1 Gempa Flores, NTT (15 Agustus 2026)
*(Semua angka bertanggal. Periksa ulang ke sumber primer sebelum masuk slide.)*

- Gempa utama M7,7 mengguncang Flores pada 15 Agustus 2026. Pusatnya sekitar 30 km di laut Mbay, Nagekeo (8,41 LS, 121,39 BT).
- Badan Geologi melaporkan gempa memicu longsoran di tiga gunung: Ebulobo, Kelimutu, dan Anak Ranakah, tanpa indikasi perubahan aktivitas vulkanik.
- Per 30 Agustus: 95.567 rumah rusak, dengan 27.414 rusak berat yang membutuhkan hunian sementara atau relokasi. Pengungsi per kabupaten antara lain Manggarai 50.556 dan Nagekeo 50.574.
- Per 2 Oktober: 22.383 warga masih mengungsi.
- Korban meninggal beragam menurut tanggal dan definisi (48 langsung per BNPB; 111 per 30 Agustus; 142 per 16 September).
- **[CEK]** Data terbaru setelah 2 Oktober belum diambil. Jangan menulis "masih belum pulih" tanpa data terbaru.

### 2.2 Marapi, Sumatera Barat
- 3 Desember 2023: PVMBG sudah mengeluarkan enam rekomendasi kepada masyarakat dan pemda; temuan Ombudsman Sumbar soal pembukaan jalur saat status Waspada. **[CEK sumber primer]**
- Mei 2024: banjir lahar dingin.

### 2.3 Konteks umum
- Pernyataan Ombudsman (4 Nov 2026) menyebut kesiapan pemda yang rendah, warga dan relawan yang biasanya bergerak lebih dulu, dan mobilisasi sumber daya yang lambat pada hari-hari awal. Artikel itu bersifat umum (bukan spesifik bencana geologi, tanpa angka), jadi dipakai sebagai konteks, bukan bukti.
- Menteri ESDM terdahulu menegaskan pengamatan "tidak akan ada artinya" bila sosialisasi tidak ditindaklanjuti pimpinan daerah.

### 2.4 Hubungan langsung dengan ESDM
Badan Geologi bertugas pada vulkanologi dan **mitigasi bencana geologi**, termasuk memberikan rekomendasi kepada pemda (misalnya rekomendasi relokasi dan saran teknis setelah gerakan tanah). Kepala Badan Geologi menyatakan MAGMA diarahkan agar informasi mendorong tindakan yang lebih cepat dan tepat, dan API dibuka agar pihak lain dapat memakai datanya. **SIAGA OPS adalah contoh pemakai API itu.**

---

## 3. Posisi terhadap yang Sudah Ada

| Yang sudah ada | Keterangan | Sikap SIAGA OPS |
|---|---|---|
| MAGMA: aplikasi, peta, status, rekomendasi, Geohazard Location Awareness, CCTV, seismogram, riwayat, API, CAP | Peluncuran versi baru 22 Okt 2026 | Memakai, tidak menduplikasi |
| **Notifikasi di aplikasi MAGMA** | Pengguna mengatur notifikasi menurut potensi bahaya di daerahnya. Mekanisme pemicu **[CEK]**. | Tidak membuat notifikasi massal |
| SMS blast Badan Geologi dengan Kominfo | Tahun **[CEK]** | Tidak menduplikasi |
| Lapor Bencana (SRS) | Pelaporan kejadian oleh masyarakat | Laporan relawan kami terstruktur, diverifikasi, dan dihubungkan ke pemda |
| InaRISK (BNPB) | Analisis risiko: ancaman, kerentanan, kapasitas | Dipakai sebagai **pembanding**, bukan dasar |
| Aplikasi peserta lain | Ada repositori publik yang berfokus pada pantau lokasi dan push untuk warga | Ruang itu ramai; kami berbeda di jalur operasional |

**Ruang yang diambil:** komunikasi operasional dan tindak lanjut rekomendasi antara ESDM, pemda, dan relawan, dengan konfirmasi dan pengukuran.

---

## 4. Konsep dan Alur

### 4.1 Inti sistem: bukan hanya skor risiko

SIAGA OPS adalah **jalur cepat dan pelacak tindak lanjut**. Skor prioritas hanya satu dari lima langkah, dan fungsinya mengurutkan.

```
 1 TERIMA        Data resmi MAGMA masuk otomatis (status, VAR, VEN, CAP, gerakan tanah)
       |
       v
 2 TERJEMAHKAN   Rekomendasi resmi dipecah menjadi butir tindakan dan dipetakan ke wilayah
                 (teks resmi tetap utuh, tidak diubah)
       |
       v
 3 URUTKAN       Skor prioritas: wilayah mana didahulukan (Bagian 7.4)
       |
       v
 4 TERUSKAN      Kartu tindak lanjut ke kontak terdaftar di pemda
                 -> pemda konfirmasi: sudah / belum / kendala
       |
       v
 5 LACAK         Belum dikonfirmasi -> pengingat -> eskalasi
                 Laporan relawan terstruktur naik ke dasbor ESDM dan pemda
```
Waktu dicatat di tiap tahap: **T0** rekomendasi terbit, **T1** diterima, **T2** tindak lanjut pertama, **T3** selesai.

**Masalah yang dibantu diselesaikan**

| Masalah | Yang dilakukan sistem | Sub-topik |
|---|---|---|
| Rekomendasi pusat sampai ke daerah lewat jalur berlapis dan lambat | Meneruskan langsung ke kontak yang tepat dengan format siap pakai | Sistem informasi untuk pemda, komunitas, relawan |
| Tidak jelas rekomendasi sudah ditindaklanjuti atau belum | Mencatat T1-T3 dan menampilkan yang tertunda | Sistem pendukung keputusan |
| Banyak butir dan banyak wilayah, tidak jelas mana yang didahulukan | Skor prioritas dengan dasar yang dapat ditelusuri | Sistem pendukung keputusan |
| Relawan turun lebih dulu tanpa terhubung ke pemerintah | Format laporan baku dan daftar kebutuhan yang dibuka pemda | Sistem informasi untuk pemda, komunitas, relawan |
| ESDM tidak punya gambaran cepat soal kemajuan tindak lanjut di daerah | Dasbor waktu komunikasi dan status per wilayah | Sistem pendukung keputusan |

**Empat pertanyaan yang dibantu dijawab sistem** (keputusannya tetap di PVMBG dan pemda):
1. Apa yang resmi diminta?
2. Siapa yang harus bertindak?
3. Sudah dikonfirmasi atau belum?
4. Mana yang didahulukan?

**Yang terukur dan yang hipotesis**
- **Terukur lewat data:** kecepatan alur (M4), ketepatan pemetaan wilayah (M2), ketepatan ekstraksi butir (M3), kesesuaian urutan dengan dampak kejadian lampau (M1), jeda struktural yang dihapus (M5).
- **Hipotesis, butuh pilot:** pemda benar-benar bergerak lebih cepat dan pemulihan lebih cepat.

**Kalimat satu baris:** "SIAGA OPS memangkas waktu dari terbitnya rekomendasi PVMBG sampai tindak lanjut terkonfirmasi di daerah, dan menghubungkan relawan ke jalur resmi, dengan seluruh isi tindakan bersumber dari rekomendasi resmi."

Bagian yang paling mudah ditiru adalah skor. Nilai pembeda ada di langkah 4 dan 5 (pelacakan dan kolaborasi), jadi itu yang menjadi inti demo.

### 4.2 Alur dan waktu

```
        ESDM  (PVMBG pusat, Pos PGA / pengamat)
          |  rekomendasi resmi di MAGMA (CAP, status, VAR, gerakan tanah, kajian gempa)
          v
   [T0 terbit]
          |
          v
   SIAGA OPS membentuk LEMBAR REKOMENDASI dan memetakan ke wilayah serta kontak daerah
          |
          v
   Pemerintah Daerah (kab/kota, kecamatan, desa)
   [T1 diterima] -> [T2 tindak lanjut pertama] -> [T3 selesai]
          ^                      |                    |
          |                      v                    v
   verifikasi (Pos PGA / pemda)  Penugasan kolaborasi   Eskalasi bila lewat batas waktu
          ^                      |
          |                      v
   Laporan lapangan  <---   Relawan dan Komunitas
          |
          v
   DASBOR WAKTU KOMUNIKASI (ESDM)  +  audit log
```

**Prinsip:**
- Sistem **tidak menerbitkan atau mengubah status**.
- Laporan relawan bukan informasi resmi sampai diverifikasi. Hal yang tampak berbahaya diteruskan ke Pos PGA atau PVMBG untuk dievaluasi.
- Setiap tindakan manusia (konfirmasi, penugasan, verifikasi) tercatat di audit log.

---

## 5. Katalog Fitur

### Fitur wajib (P0)

#### ⭐ F1. Lembar Rekomendasi Otomatis
- **Apa:** setiap kejadian atau perubahan status dari MAGMA menjadi satu lembar: status, teks rekomendasi resmi (disalin apa adanya), wilayah terdampak, dan waktu terbit (T0).
- **Untuk:** ESDM, Pemda.
- **Mengapa penting:** satu rujukan yang jelas dan berstempel waktu.
- **Data:** `volcano/var`, `list/status-date`, `ven`, `ground-movement`, `earthquake-tsunami`, `cap/feed`.
- **Ukuran:** akurasi ekstraksi rekomendasi dan pemetaan wilayah (Bagian 9).

#### ⭐ F2. Penerusan dan Konfirmasi
- **Apa:** lembar dikirim ke kontak resmi daerah yang terdaftar. Penerima mengonfirmasi **diterima**, **dipahami**, **ditindaklanjuti**. Ada penghitung waktu dan eskalasi bila lewat batas waktu (batas dikonfigurasi, bukan ditetapkan tim).
- **Untuk:** Pemda, ESDM.
- **Mengapa penting:** inti pemangkasan waktu komunikasi.
- **Ukuran:** latensi pipeline, T1-T3 yang tercatat otomatis.

#### ⭐ F3. Laporan Lapangan Terstruktur
- **Apa:** relawan dan komunitas mengisi lokasi, kondisi, kebutuhan, dan foto. Status awal "belum terverifikasi" sampai diverifikasi Pos PGA atau pemda.
- **Untuk:** Relawan, Komunitas, verifikator.
- **Mengapa penting:** informasi relawan, yang sering lebih dulu tiba, menjadi dapat dipakai pemerintah.

#### ⭐ F4. Papan Prioritas Tindak Lanjut
- **Apa:** urutan wilayah yang perlu ditindaklanjuti lebih dulu, dengan skor transparan dan alasan yang dapat dibaca (Bagian 7). **Mengurutkan perhatian, bukan mengerahkan tim.**
- **Untuk:** Pemda, ESDM.
- **Ukuran:** uji mundur terhadap dampak sebenarnya (Bagian 9).

#### ⭐ F5. Kolaborasi Pemerintah-Relawan
- **Apa:** pemda membuka daftar kebutuhan dan melihat laporan terverifikasi; relawan menyatakan kesediaan; **pemda yang menerima atau menolak**, lalu memantau progres. Setelah pemda menyetujui penugasan, pemda dapat mengirim **pesan penugasan/koordinasi WhatsApp terarah** ke relawan sesuai wilayah kerjanya (berisi rekomendasi resmi A, tugas spesifik dari pemda di luar zona terlarang, dan tautan lapor F3).
- **Untuk:** Pemda, Relawan, Komunitas.
- **Mengapa penting:** mengubah "relawan duluan" menjadi kolaborasi yang terkoordinasi dan aman.

#### ⭐ F6. Dasbor Waktu Komunikasi
- **Apa:** T0 sampai T3 per daerah, progres tahapan tiap wilayah, durasi masing-masing tahap (`T0→T1`, `T0→T2`, `T0→T3`), peringkat wilayah yang **cepat tanggap** vs **terlambat** (melewati batas waktu $\tau$), daftar wilayah yang sudah selesai (T3), median waktu respons, serta baseline jeda terbit MAGMA.
- **Untuk:** ESDM (lintas wilayah) dan Pemda (wilayah kerjanya).
- **Mengapa penting:** memberi ESDM ukuran diseminasi dan tindak lanjut yang terukur per wilayah, terkait komponen IMBG. *(Catatan: peringkat diukur dari konfirmasi T1–T3 di sistem, berlabel SIMULASI pada demo).*

#### F7. Ringkasan Keputusan (satu halaman)
- **Apa:** dokumen otomatis untuk rapat koordinasi daerah: rekomendasi resmi, wilayah prioritas, laporan terverifikasi, usulan tindakan.
- **Catatan:** mempercepat keputusan awal; keputusan anggaran dan status tanggap darurat tetap di tangan pemda.

### Jika waktu cukup (P1)
- Audit log yang dapat dilihat admin dan ekspor laporan (CSV atau PDF).
- Bukti visual: gambar helicorder pada lembar kejadian.
- Mode Snapshot (basis data lokal) bila kredensial MAGMA nonaktif.

### Ditunda atau tidak dilakukan
Prediksi bencana, penerbitan peringatan, peta publik, notifikasi massal warga, logistik bantuan, rute evakuasi, bot WhatsApp interaktif dua arah (pesan WA keluar hanya untuk penugasan relawan yang disetujui pemda di F5).

---

## 6. Pengguna dan Peran

Tiga peran pengguna. Admin teknis hanya mengelola sistem.

| Peran | Siapa | Tugas di alur | Yang diputuskan | Yang tidak dilakukan | Fitur |
|---|---|---|---|---|---|
| **ESDM** | PVMBG pusat; Pos PGA (gunung api) atau tim PVMBG (gerakan tanah, gempa) **[CEK keikutsertaan Pos PGA]** | Menerbitkan rekomendasi di MAGMA (di luar sistem ini); memantau dasbor T0-T3; memverifikasi laporan teknis geologi; memberi penjelasan teknis bila daerah bertanya | Status dan isi rekomendasi (di luar sistem); laporan teknis terverifikasi atau tidak | Tidak memerintah evakuasi atau mengerahkan tim daerah lewat sistem; sistem tidak mengubah status | F1, F3 (verifikasi), F4, F6 |
| **Pemerintah Daerah** | Pemda kabupaten/kota, kecamatan, desa, termasuk BPBD; kontak terdaftar yang ditunjuk pemda | Menerima kartu tindak lanjut; konfirmasi T1-T3; menetapkan tindak lanjut; membuka daftar kebutuhan; menerima/menolak tawaran relawan serta mengirim penugasan WhatsApp ke relawan di wilayah kerjanya | Tindak lanjut lokal, pengerahan, evakuasi, logistik, anggaran, status keadaan darurat bencana (UU 24/2007 & PP 21/2008) | Tidak mengubah teks rekomendasi resmi | F1, F2, F4, F5, F7 |
| **Relawan dan Komunitas** | Relawan terdaftar dan komunitas lokal | Mengirim laporan terstruktur; menerima penugasan dari pemda (termasuk via WhatsApp wilayah kerja); membantu sebarkan rekomendasi resmi (A); memperbarui progres | Ikut atau tidak ikut menanggapi penugasan | Tidak masuk zona yang dilarang rekomendasi; laporan belum resmi sampai diverifikasi; tidak menerbitkan peringatan | F3, F5 |
| *Admin teknis* | Tim penyelenggara sistem | Mendaftarkan kontak, mengatur batas waktu eskalasi atas arahan ESDM atau pemda | Tidak ada keputusan substantif | Tidak melihat atau mengubah isi rekomendasi | Pengelolaan |

### Siapa melakukan apa di tiap tahap

| Tahap | ESDM | Pemda | Relawan dan Komunitas | Sistem |
|---|---|---|---|---|
| **T0** Rekomendasi terbit | PVMBG menerbitkan di MAGMA | n/a | n/a | Menangkap, membentuk lembar, memetakan wilayah, menghitung urutan |
| **T1** Diterima | Memantau | Konfirmasi diterima dan dipahami | n/a | Mengirim kartu, mencatat waktu |
| **T2** Tindak lanjut pertama | Memantau; penjelasan teknis bila diminta | Menetapkan dan menjalankan tindakan (misalnya sosialisasi, pembatasan akses) | Membantu menyebarkan informasi resmi bila diminta pemda | Eskalasi bila lewat batas waktu |
| **T3** Selesai | Melihat ringkasan | Melaporkan selesai | Melaporkan progres | Menutup kartu dan menyimpan jejak |
| **Laporan lapangan** (kapan saja) | Memverifikasi | Menerima laporan terverifikasi; memutuskan respons | Mengirim laporan | Menandai belum terverifikasi lalu terverifikasi |

**Kontak terdaftar** adalah kontak resmi yang didaftarkan menurut wilayah dan jenis bahaya yang menjadi tanggung jawabnya. Pendaftaran dilakukan atau disetujui admin atas permintaan pemda, bukan publik umum. "Berlangganan" artinya kontak memilih wilayah dan bahaya yang diterima dalam batas wilayahnya. **Untuk hackathon, kontak berupa data contoh berlabel SIMULASI** (tanpa nama atau nomor sungguhan).

Semua peran wajib login dengan kendali akses berdasarkan wilayah. Tidak ada tampilan publik atau peran pemangku kepentingan tambahan.

---

## 7. Dasar Keputusan

Dasar keputusan terdiri dari tiga hal yang dipisahkan: **apa tindakannya** (bersumber resmi, 7.2 dan 7.3), **mana yang didahulukan** (skor, 7.4), dan **siapa yang menanganinya** (7.5).

### 7.1 Dasar resmi (bukan mengikuti InaRISK)
| Sumber | Dipakai untuk | Status baca |
|---|---|---|
| **Indeks Mitigasi Bencana Geologi (IMBG)**: sistem pemantauan 16%, pemetaan 23%, **sosialisasi dan diseminasi 19%**, **rekomendasi teknis 42%**. Realisasi 2025: 83,89 (target 74). | Kerangka nilai: sistem menghasilkan indikator pendukung untuk dua komponen terbesar. **Tidak menghitung atau menggantikan IMBG.** | Laporan Kinerja Badan Geologi 2025 (dibaca) |
| **Permen ESDM No. 15 Tahun 2011** (*Pedoman Mitigasi Bencana Gunungapi, Gerakan Tanah, Gempabumi, dan Tsunami*) | Pintu ancaman, empat tingkat aktivitas gunung api (**Normal, Waspada, Siaga, Awas** — tanpa angka romawi "Level I-IV"), tabel tindakan tingkat × KRB (Lampiran I bagian III.A.5), asas mitigasi (*koordinatif, cepat, tepat, kebersamaan*), kelas guncangan gempa, dan peta bulanan gerakan tanah. **Pasal 4 mencabut Kepmen ESDM No. 1054 K/12/MPE/2000.** | Teks resmi di peraturan.go.id & jdih.esdm.go.id (sudah dibaca) |
| **Permen ESDM No. 11 Tahun 2016** (*Penetapan Kawasan Rawan Bencana Geologi*) | Klasifikasi **KRB III (Tinggi), II (Menengah), I (Rendah)** dan tata cara penetapan oleh Menteri ESDM atas usulan Kepala Badan Geologi. Kriteria risiko resmi memakai kawasan rawan, kerentanan, dan kapasitas — maka skor sistem disebut **prioritas tindak lanjut**, bukan "risiko". | Teks resmi (sudah dibaca) |
| **UU No. 24 Tahun 2007** (Pasal 50-51) & **PP No. 21 Tahun 2008** (Pasal 23-25) | Pembagian kewenangan: penetapan **status keadaan darurat bencana** dan sistem komando pengerahan dipegang pemerintah/pemda (Presiden/Gubernur/Bupati/Wali Kota) dengan pelaksana BNPB/BPBD. Dasar prinsip **"SIAGA tidak memerintah, SIAGA mempercepat dan melacak."** | Ringkasan regulasi resmi (sudah dicek) |
| Kajian PVMBG pasca gempa; tsunami ada di BMKG | Konteks gempa | Dari laporan resmi per kejadian |
| *Catatan dokumen belum tersedia:* Prosedur tetap tingkat aktivitas gunungapi & kriteria peta risiko oleh Kepala Badan Geologi | Rujukan batas teknis lanjutan | Belum dimiliki; perlu diminta ke panitia atau PVMBG |

> **Catatan tentang T0-T3 dan batas waktu ($\tau$):** Pelacakan **T0-T3** dan batas waktu eskalasi ($\tau$) tidak tercantum di Permen ESDM 15/2011 maupun 11/2016. Keduanya adalah **kerangka operasional usulan tim** untuk mengukur asas *cepat* dan *koordinatif* serta mendukung komponen IMBG; $\tau$ harus dikonfigurasi oleh ESDM atau pemda (berlabel *asumsi simulasi* di demo).

### 7.2 Jenis tindakan dan dasarnya

**Baseline tindakan resmi gunung api: Tingkat Aktivitas × Zona KRB** (Permen ESDM No. 15 Tahun 2011, Lampiran I bagian III.A.5). Tabel ini menjadi acuan **baseline resmi (tipe A)** mendampingi teks rekomendasi per kejadian dari MAGMA (yang tetap menjadi rujukan utama):

| Tingkat | KRB I | KRB II | KRB III |
|---|---|---|---|
| **Normal** | Aktivitas biasa | Aktivitas biasa | Aktivitas biasa, patuhi aturan pemda |
| **Waspada** | Waspada | Waspada | Tidak beraktivitas di sekitar kawah |
| **Siaga** | Tidak beraktivitas di lembah sungai berhulu di puncak | Mulai siap mengungsi, tunggu perintah pemda | Tidak boleh beraktivitas, mulai siap mengungsi |
| **Awas** | Segera mengungsi atas perintah pemda | Segera mengungsi atas perintah pemda | Tidak boleh beraktivitas, segera mengungsi |

*(Koreksi: pernyataan bahwa "pada Siaga, KRB III dan II dikosongkan" atau radius 10 km tidak berasal dari Permen 15/2011, melainkan dari rekomendasi spesifik gunung tertentu atau prosedur tetap).*

Taksonomi di bawah adalah **klasifikasi usulan tim** untuk merapikan kalimat resmi. Bukan daftar tindakan baku ESDM.

| # | Jenis tindakan | Contoh isi (dari rekomendasi resmi) | Pelaksana umum |
|---|---|---|---|
| 1 | Pembatasan aktivitas | Larangan mendekati kawah, puncak, atau jalur wisata dalam radius rekomendasi | Pemda, pengelola wisata |
| 2 | Siap mengungsi / evakuasi zona | Mulai siap mengungsi atau segera mengungsi atas perintah pemda (sesuai matriks tingkat × KRB & lembah sungai berhulu puncak) | Pemda/BPBD |
| 3 | Penyampaian informasi ke warga | Meneruskan status dan rekomendasi resmi ke desa terdampak | Pemda, aparat desa, relawan atas koordinasi pemda |
| 4 | Kesiapsiagaan | Masker, jalur evakuasi, waspada lahar saat hujan | Pemda, komunitas |
| 5 | Pemantauan dan verifikasi teknis | Pengecekan lapangan geologi | Pos PGA atau tim PVMBG |
| 6 | Relokasi atau penataan ruang | Rekomendasi relokasi dari Badan Geologi | Pemda, dengan rekomendasi teknis ESDM |
| 7 | Konfirmasi balik | Menyatakan T1-T3 atau kendala | Pemda |

**Dasar per bahaya**

| Bahaya | Dasar tindakan | Catatan |
|---|---|---|
| Gunung api | Tingkat **Normal, Waspada, Siaga, Awas** (Permen ESDM 15/2011), rekomendasi teknis per kejadian di MAGMA, zona KRB I-III (Permen ESDM 11/2016) | Jalur wisata/pendaki dan lembah sungai berhulu puncak wajib diperhatikan |
| Gerakan tanah | Peta tumpang susun curah hujan dan zona kerentanan bulanan yang disampaikan ke pemda + rekomendasi teknis per kejadian | Relokasi permukiman adalah wewenang pemda atas rekomendasi teknis ESDM |
| Gempa bumi | Kajian PVMBG pasca kejadian; kawasan rawan dibagi 4 kelas menurut intensitas guncangan (Tinggi > VII MMI atau PGA > 0,34 g) | Tidak ada "tingkat aktivitas" setara gunung api; tsunami ada di BMKG |

**Aturan keputusan di sistem**
1. **Tindakan A (resmi):** teks rekomendasi MAGMA disalin apa adanya (dengan nomor dan tanggal) beserta acuan matriks Permen 15/2011.
2. **Tindakan B (usulan tim):** hanya daftar periksa yang dipicu **klausa eksplisit pada A** (lihat 7.3).
3. **Tanpa dasar resmi, tanpa tindakan.** Sistem menampilkan "belum ada rekomendasi resmi" dan tidak mengarang saran.
4. **Yang diputuskan sistem hanya tiga hal:** rekomendasi mana yang berlaku untuk wilayah mana (diuji lewat M2), urutan prioritas tindak lanjut (7.4), dan siapa yang belum konfirmasi (T1-T3).

### 7.3 Dua jenis rekomendasi (agar tidak terasa karangan)
| | Isi | Dasar |
|---|---|---|
| **A. Rekomendasi resmi** | Teks PVMBG apa adanya + acuan matriks Permen 15/2011 | Data MAGMA & Permen ESDM 15/2011 |
| **B. Usulan tim (daftar periksa)** | Daftar periksa operasional untuk menjalankan A | Aturan tetap dari klausa A. **Tidak memakai AI untuk mengarang tindakan.** |

**Lima aturan wajib untuk B:**
1. **Pemicu eksplisit:** butir B hanya boleh muncul jika ada fakta atau kalimat spesifik di A yang memicunya.
2. **Tidak menambah angka baru:** B tidak boleh memuat radius, ambang, atau batas waktu yang tidak ada di A.
3. **Tidak menambah kewajiban baru:** B hanya berupa daftar periksa untuk menjalankan A.
4. **Hanya di dalam kartu:** B **tidak pernah dikirim sebagai notifikasi** (termasuk WhatsApp relawan), dan selalu berlabel **"Usulan tim, bukan rekomendasi PVMBG"**.
5. **Struktur kartu lima unsur** (Mileti & Sorensen, 1990): setiap kartu wajib memuat **(1) bahaya**, **(2) panduan tindakan**, **(3) lokasi**, **(4) waktu berlaku**, dan **(5) sumber resmi**.

**Tambahan khusus per bahaya:**
- **Gunung api:** wajib memasukkan **pendaki, jalur wisata, dan sungai berhulu di puncak** ke dalam daftar periksa B bila A memuat larangan radius/kawah/lahar (dasar: Brown dkk., 2017 — banyak korban wisatawan berada dekat puncak saat erupsi kecil).
- **Gerakan tanah:** **jangan menyebut hasil sebagai "risiko kuantitatif"** (Corominas dkk., 2014 mencatat keterbatasan data mencegah penentuan probabilitas kegagalan lereng secara kuantitatif di banyak wilayah). Gunakan istilah **"prioritas tindak lanjut"**.
- **Uji B:** minta 2-3 ahli (PVMBG atau BPBD) menilai tiap butir B apakah tertelusur ke A dan tidak menyesatkan; laporkan persentasenya sebagai pelengkap M3.

### 7.4 Skor prioritas tindak lanjut

Prinsip revisi: memisahkan **sumbu paparan/prioritas ($R$)** tanpa bobot yang harus ditebak dari **sumbu keterlambatan ($L$)** dan **penanda laporan relawan ($V$)**. Dengan cara ini tidak ada rata-rata $Z$ yang turun saat penduduk di zona aman bertambah, tidak ada pembalikan urutan akibat normalisasi *min-max* antar wilayah, dan tidak ada bobot tebakan (seperti ROC 0,52/0,27/0,15/0,06).

```
Sumbu 1 (Prioritas paparan):  R = Pintu × norm_tetap( ln(1 + X) )
                              X = Σ_k (P_k × s_k)   [+ pengunjung jalur wisata bila datanya ada]
Sumbu 2 (Keterlambatan):      L = min(1, (sekarang - T0) / tau)   bila belum ada T2, selain itu 0
Penanda lapangan:             V = ada laporan terverifikasi (Ya / Tidak) — bukan suku skor
Pengurutan antrean:           Urutkan menurut tingkat R (Tinggi, Sedang, Rendah),
                              lalu di dalam tiap tingkat urutkan menurut L terbesar.
```

**Penjelasan tiap komponen:**

| Komponen | Definisi & Perhitungan | Dasar & Catatan |
|---|---|---|
| **Pintu** | `1` bila ada rekomendasi aktif (gunung api Waspada/Siaga/Awas, atau rekomendasi gerakan tanah/kajian gempa dalam jendela aktif), selain itu `0`. | Permen ESDM 15/2011. Tanpa rekomendasi aktif, wilayah tidak masuk antrean. |
| **X (Paparan berbobot zona)** | `X = Σ_k (P_k × s_k)`, dengan $P_k$ jumlah penduduk (WorldPop) pada kelas zona $k$. **Monoton:** menambah penduduk di zona mana pun tidak pernah menurunkan $R$. | Menghilangkan paradoks rata-rata $Z$. |
| **Nilai zona $s_k$** | • **Gunung api:** kelas KRB (`KRB III = 1`, `KRB II = 0,67`, `KRB I = 0,33`).<br>• **Gempa bumi:** kelas intensitas guncangan dari peta guncangan (berdasarkan Permen 15/2011 & Jaiswal & Wald, 2010), dikalibrasi dari data dampak.<br>• **Gerakan tanah:** kelas potensi dari rekomendasi bulanan. | Kelas KRB dari Permen ESDM 11/2016; nilai numerik $s_k$ adalah konvensi tim yang diuji sensitivitasnya (misal 1 / 0,5 / 0,25). |
| **Normalisasi tetap (`norm_tetap`)** | Skala `ln(1 + X)` menggunakan **jangkar batas tetap** (misal patokan batas penduduk tetap), bukan *min-max* antar wilayah yang sedang dibandingkan. | Mencegah pembalikan peringkat saat daftar wilayah berubah. |
| **Tingkat $R$** | Dibagi menjadi 3 tingkat (Tinggi, Sedang, Rendah) berdasarkan ambang kuantil/jangkar tetap. | Mengurutkan perhatian tanpa menebak bobot antar kriteria. |
| **Keterlambatan $L$** | `min(1, (sekarang - T0) / tau)` bila belum ada T2. Hanya dipakai untuk memicu pengingat, eskalasi, dan pengurutan di dalam tingkat $R$ yang sama. | $\tau$ ditetapkan ESDM/pemda (asumsi berlabel di demo). ESDM dapat menjelaskan bahwa eskalasi bukan "skor risiko". |
| **Penanda $V$** | Status biner **Ada laporan terverifikasi (Ya/Tidak)**. Tidak dimasukkan ke rumus skor agar daerah dengan banyak relawan tidak otomatis dianggap lebih berbahaya. | Memisahkan aktivitas relawan dari tingkat bahaya. |

*(Catatan: bila tim kelak tetap ingin menggabungkan $R$ dan $L$ menjadi satu angka, gunakan SMAA — Lahdelma & Salminen, 2001; Tervonen & Lahdelma, 2007 — dengan kendala urutan bobot $w_1 \ge w_2$, bukan menebak bobot tunggal).*

**Uji sensitivitas:** dilakukan terhadap variasi skala $s_k$ (misal 1 / 0,5 / 0,25), jangkar normalisasi tetap, dan ambang tingkat $R$ (Gacitua dkk., 2026).

**Keterbatasan:**
- Belum ada literatur yang memvalidasi pengurutan tindak lanjut rekomendasi PVMBG secara langsung; struktur ini adalah kontribusi desain tim yang diuji lewat M1-M6.
- Nilai $s_k$ untuk gempa bumi dan gerakan tanah belum memiliki sumber standar dan perlu dikalibrasi dari data dampak.
- $L$ dan $V$ tidak dapat diuji mundur pada M1 karena hanya terbentuk saat sistem beroperasi.
- Estimasi penduduk WorldPop adalah model (bukan sensus); sebutkan versi, tahun, dan atribusi.

### 7.5 Dari skor ke tindakan

Antrean mengurutkan perhatian menurut **tingkat $R$ (Tinggi $\rightarrow$ Sedang $\rightarrow$ Rendah)**, lalu di dalam tiap tingkat berdasarkan **$L$ terbesar**. Kewenangan pengerahan, evakuasi, dan penetapan status darurat tetap di **Pemda/BPBD** (UU 24/2007 & PP 21/2008), sedangkan penilaian teknis di **PVMBG**.

| Kondisi antrean | Yang dipicu sistem | Pelaksana |
|---|---|---|
| **Tingkat $R$ Tinggi** & belum ada T2 | Pengingat segera ke kontak; eskalasi berdasarkan $L$ & $\tau$; ditandai di dasbor ESDM | Pemda bertindak; ESDM memantau |
| **Tingkat $R$ Tinggi** & sudah T2 | Tetap dipantau hingga T3 atau ada laporan terverifikasi | Pemda; relawan melapor |
| **Tingkat $R$ Sedang / Rendah** | Pengingat standar bila $L$ mendekati atau melewati $\tau$ | Pemda |

**Pembagian tanggung jawab menurut tindakan**

| Tindakan | Pelaksana | Peran SIAGA OPS |
|---|---|---|
| Rekomendasi teknis (pembatasan, pengosongan zona) | **Pemda**, dengan pengawasan Pos PGA/PVMBG | Meneruskan, meminta konfirmasi T1-T3, memicu eskalasi bila $L$ melewati batas |
| Pengecekan lapangan teknis | **Pos PGA atau tim PVMBG** | Menyodorkan laporan relawan sebagai bahan, bukan pengganti verifikasi |
| Penyebaran informasi & penugasan relawan (termasuk WhatsApp) | **Pemda/BPBD** & aparat desa | Menyediakan teks resmi (A) dan kanal kirim penugasan relawan berdasar wilayah kerja |
| Bantuan, evakuasi, logistik | **Pemda/BPBD** | Tidak ikut menentukan; hanya menampilkan prioritas tindak lanjut |
| Laporan kondisi lapangan | **Relawan** | Format laporan baku (F3) dan label status verifikasi |

**Batas relawan:** boleh melapor dengan format baku, membantu menyebarkan rekomendasi resmi (A), dan menjalankan tugas aman yang disetujui pemda; **dilarang memasuki zona yang dilarang rekomendasi**. Pesan WhatsApp penugasan hanya dikirim atas persetujuan pemda, hanya memuat rekomendasi resmi (A) dan tugas aman dari pemda (bukan usulan B).

**Kartu tindak lanjut:** memuat 5 unsur wajib (bahaya, panduan tindakan A + usulan B berlabel, lokasi, waktu berlaku/T0, sumber resmi), penanggung jawab pemda, status T1-T3, dan penanda $V$.

**Kalimat yang dihindari:** "sistem menentukan tim mana yang turun" atau "sistem menghitung risiko kuantitatif". **Kalimat yang dipakai:** "SIAGA tidak memerintah; SIAGA mempercepat, mengurutkan prioritas tindak lanjut, dan melacak konfirmasi."

---

## 8. Notifikasi dan Peringatan

| | Boleh? | Cara |
|---|---|---|
| Meneruskan rekomendasi resmi MAGMA ke kontak terdaftar | Ya | Polling feed CAP, status, gerakan tanah, kajian gempa |
| Konfirmasi dan eskalasi | Ya | Dalam aplikasi; kanal sederhana opsional (misalnya Telegram atau email) |
| Notifikasi massal untuk warga | Tidak | Sudah ada di MAGMA |
| Menerbitkan, menaikkan, atau menurunkan status | **Tidak** | Hak PVMBG |
| Peringatan tsunami | Tidak | Rujuk ke BMKG |

Catatan teknis: MAGMA tidak menyediakan push atau webhook menurut dokumentasi, jadi sistem melakukan polling. Cakupan CAP yang terlihat hanya letusan (VEN) dan notifikasi penerbangan (VONA). Isi poligon atau kode wilayah pada CAP **[CEK]**. Data gempa MAGMA berupa kajian tertentu, bukan katalog waktu nyata.

---

## 9. Pengukuran Keefektifan Tanpa Uji Lapangan

**Prinsip:** bukti berupa akurasi dan penghematan waktu terhadap data resmi dan kejadian lampau. Dampak nyata di lapangan dinyatakan sebagai hipotesis yang diuji lewat pilot.

| # | Yang diukur | Dibandingkan dengan | Data |
|---|---|---|---|
| **M1** | **Akurasi prioritas (uji mundur).** Skor $R$ dihitung hanya dari data sebelum kejadian. | Kebenaran dasar: **jumlah rumah rusak** per kabupaten (bukan pengungsi, karena pengungsi dipengaruhi kebijakan). Pembanding wajib: **urutkan menurut jumlah penduduk saja**, jarak ke episentrum, dan indeks InaRISK. Gunakan uji permutasi atau Kendall tau (dengan $n = 8\text{–}10$ kabupaten, klaim hanya sah jika $R$ mengalahkan pembanding penduduk saja). Untuk gempa, pakai **peta kekuatan guncangan** (USGS/Jaiswal & Wald) sebagai pengganti zona KRB dan jarak episentrum sebagai pembanding. | BMKG, USGS ShakeMap, WorldPop, data BNPB, InaRISK |
| **M2** | **Ketepatan pemetaan wilayah** | Wilayah yang disebut PVMBG dalam laporan resmi (presisi dan recall) | Riwayat VAR dan VEN |
| **M3** | **Akurasi ekstraksi rekomendasi & validasi B** (radius, larangan, tindakan, serta uji 2-3 ahli PVMBG/BPBD atas ketelusuran butir B) | Set uji emas 80-100 kalimat yang dilabeli tim + persentase butir B yang dinilai tertelusur & tidak menyesatkan | Riwayat VAR |
| **M4** | **Latensi pipeline** | Putar ulang kejadian historis: waktu dari terbit di MAGMA sampai lembar siap (p50, p95) | Riwayat CAP dan VEN |
| **M5** | **Jeda struktural yang dapat dipangkas** | Kadens penyampaian yang terdokumentasi: laporan mingguan ke camat dan lurah, rekomendasi gerakan tanah awal bulan. Rata-rata menunggu ≈ setengah siklus (±3,5 hari untuk mingguan, ±15 hari untuk bulanan). Simulasi Monte Carlo dengan sensitivitas. | Dokumen ESDM |
| **M6** | **Baseline jeda MAGMA** (kejadian ke terbit) | Dirinya sendiri sebagai angka acuan | API MAGMA **[CEK field waktu]** |

**Yang dapat diklaim**
- Skor prioritas lebih baik dari pembanding sederhana pada kejadian lampau (M1).
- Sistem mereproduksi isi dan wilayah laporan resmi dengan akurasi sekian (M2, M3).
- Alur memangkas jeda penyampaian dari hari menjadi menit, dengan rentang asumsi yang transparan (M4, M5).

**Yang tidak dapat diklaim**
- Bahwa pemda benar-benar bertindak lebih cepat atau pemulihan lebih cepat. Itu hipotesis yang diuji lewat pilot.
- M1 dengan sekitar 8-10 kabupaten tidak membuktikan model benar; ia menunjukkan skor tidak menyesatkan dibanding pembanding sederhana.
- M5 adalah batas atas, karena daerah mungkin sudah menerima lewat kanal lain.

**Protokol pilot (diserahkan, tidak dijalankan sekarang):** alat mencatat T1-T3 otomatis, sehingga hasil pertama muncul begitu ada pengguna sungguhan.

**Mata rantai dampak (agar klaim jujur):**
1. Rekomendasi sampai lebih cepat dan terkonfirmasi: **terukur (M4, M5)**.
2. Daerah bertindak lebih cepat: **hipotesis**.
3. Keputusan pemulihan (lokasi hunian, relokasi) tidak tertunda ketidakjelasan bahaya geologi: **hipotesis**.
4. Warga kembali normal: **di luar kendali sistem**.

---

## 10. Demo (±5 Menit)

| Langkah | Ditampilkan | Status |
|---|---|---|
| 1 | Latar: Flores 2026 (atau Marapi), bertanggal dan bersumber | Nyata |
| 2 | Kejadian MAGMA menjadi lembar rekomendasi dengan T0 | **Nyata** (bila datanya ada) |
| 3 | Lembar masuk ke kontak daerah lalu dikonfirmasi | **Simulasi** (alur berfungsi sungguhan) |
| 4 | Laporan relawan masuk, diverifikasi, ditugaskan | **Simulasi** |
| 5 | Papan prioritas dan usulan tindakan | Hitungan nyata dari data nyata |
| 6 | Dasbor waktu komunikasi dan hasil pengukuran M1-M6 | Hasil uji data (nyata) + label SIMULASI |

**Aturan:** setiap elemen bisa ditunjuk sumbernya, dan label **NYATA / ESTIMASI / SIMULASI** terlihat jelas. Siapkan video cadangan.

**Kasus demo:** gempa Flores bila MAGMA memuat kajian gempa dan laporan longsor Kelimutu dan Ebulobo. Bila tidak, gunakan Marapi. **[CEK hari 1]**

---

## 11. Arsitektur dan Data

### 11.1 Alur
```
MAGMA API (CAP feed, status, VAR, VEN, gerakan tanah, area, my-location)
        |  worker terjadwal + pembatas laju + cache
        v
   Basis data (PostgreSQL/PostGIS) <-- WorldPop, kontak terdaftar, laporan lapangan
        |
        v
   Pembentuk lembar -> penerusan + konfirmasi + eskalasi
        |                              |
        v                              v
   Papan prioritas             Dasbor waktu komunikasi (ESDM)
        |
   audit_log (siapa, apa, sebelum, sesudah, kapan)
```

### 11.2 Tabel utama (ringkas)
`kejadian`, `rekomendasi` (teks asli + sumber + waktu), `lembar`, `kontak`, `pengiriman`, `konfirmasi` (T1-T3), `laporan_lapangan`, `tugas`, `skor_snapshot`, `audit_log`.

### 11.3 Usulan teknologi
Backend FastAPI, PostgreSQL + PostGIS, penjadwal APScheduler, antarmuka React + MapLibre, kanal dalam aplikasi (+ Telegram opsional). Semua komponen open source.

### 11.4 Peta endpoint MAGMA ke peran
| Endpoint | Peran |
|---|---|
| `POST /api/login/stakeholder` | Token. 1 login berhasil per jam. Simpan di server. |
| `volcano/list`, `list/status`, `list/status-date` | Level aktivitas; deteksi perubahan (pemicu T0) |
| `volcano/var` (+`/:code`, `/:code/:noticenumber`, `filter`) | Teks rekomendasi resmi; waktu terbit; riwayat sejak 2015-05-01 |
| `volcano/ven` (+`latest`, `filter`), `cap/ven/:uuid` | Kejadian letusan |
| `volcano/vona`, `cap/vona/*` | Konteks notifikasi penerbangan |
| `ground-movement` (+`latest`, `filter`) | Kejadian gerakan tanah |
| `earthquake-tsunami` | Konteks kajian gempa (bukan waktu nyata) |
| `press-release` | Klarifikasi dan siaran resmi |
| `geohazard-dashboard/*`, `home/esdm` | Konteks tren |
| `area/provinces`, `cities`, `districts` | Gazetteer wilayah |
| `public/geohazard/my-location?lat=&lng=` | Kelas zona per titik |
| `map-layer/wms`, `layers` | Poligon zona (nama layer **[CEK]**) |
| `public/cap/feed` | Pemicu waktu nyata (polling 60 detik) |
| `volcano/helicorder`, `helicorder/:scnl/detail` | Bukti visual; URL jangan di-cache lama |

### 11.5 Jadwal worker dan anggaran panggilan
| Job | Interval |
|---|---|
| Feed CAP | 60 detik |
| Data terkini (VEN, gerakan tanah, kajian gempa) | 5 menit |
| Status gunung | 15 menit |
| VAR | 60 menit |
| Referensi dan area | sekali + mingguan |

Perkiraan kasar ±2.700 panggilan per hari, di bawah batas 5.000 per hari (60 per menit). Sisakan anggaran untuk sampel `my-location`. Hormati 429 `Retry-After`, polling minimal 3 detik, sebuah pemutus sirkuit bila gagal berulang.

Catatan data: seismik di VAR berupa teks (`laporan_terakhir.gempa.deskripsi`), bukan angka; `gempa.grafik` kosong; tidak ada endpoint waveform mentah.

### 11.6 Peta Halaman, Peran, dan Kebutuhan Antarmuka

Setiap peran hanya mengakses halaman dan aksi sesuai kewenangannya (kendali akses berbasis peran dan wilayah):

| Halaman | Peran yang Mengakses | Fitur Tercakup | Kebutuhan (Requirement) Utama |
|---|---|---|---|
| **1. Login / Pemilih Peran** | Semua peran | Autentikasi & Demo | • Login berbasis peran (ESDM, Pemda, Relawan, Admin) dan cakupan wilayah kerja.<br>• Khusus demo hackathon: pemilih peran cepat berlabel `SIMULASI`. |
| **2. Peta & Antrean Prioritas** | **ESDM** *(lihat semua wilayah)*,<br>**Pemda** *(wilayahnya + aksi)* | **F1, F2, F4, F7** | • Peta internal berwarna menurut **tingkat prioritas $R$** (Tinggi/Sedang/Rendah) + badge status T1–T3, keterlambatan $\tau$, dan penanda $V$.<br>• Panel samping **antrean terurut** (tingkat $R$, lalu $L$ terbesar).<br>• Klik wilayah membuka **Drawer/Kartu Rekomendasi**: 5 unsur pesan, teks resmi **A**, usulan **B** berlabel, tombol **Konfirmasi T1–T3** *(khusus Pemda)*, dan tombol **Ringkasan 1 Halaman / F7** *(modal cetak/PDF)*. |
| **3. Penugasan Relawan & WA** | **Pemda / BPBD** | **F5** | • Daftar kebutuhan & daftar relawan terfilter per wilayah kerja.<br>• Form buat tugas spesifik & pilih relawan (terima/tolak tawaran).<br>• Generator **pesan WhatsApp terarah** per tugas (isi wajib: teks resmi **A** + tugas aman Pemda + larangan zona + tautan lapor F3; **tanpa** usulan B).<br>• *Guardrail:* blokir/peringatkan jika lokasi tugas masuk zona terlarang rekomendasi. |
| **4. Dasbor Pemantauan & Verifikasi** | **ESDM** *(lintas wilayah + verifikasi teknis)*,<br>**Pemda** *(wilayahnya + verifikasi kebutuhan)* | **F6 + Verifikasi F3** | • **Progres wilayah:** *stepper/progress bar* status `T0 → T1 → T2 → T3` tiap wilayah.<br>• **Durasi & peringkat:** waktu `T0→T1`, `T0→T2`, `T0→T3`; peringkat wilayah **paling cepat tanggap**, **sudah selesai (T3)**, dan **terlambat / eskalasi** ($\tau$).<br>• Metrik median waktu respons & baseline jeda MAGMA.<br>• Panel antrean **verifikasi laporan relawan** (ubah status ke *Terverifikasi* agar $V$ aktif). |
| **5. Portal / Form Relawan** *(Mobile-friendly)* | **Relawan & Komunitas** | **F3 + Tugas F5** | • Daftar tugas aktif yang diberikan Pemda di wilayah kerjanya + teks rekomendasi resmi (**A**) dan batas zona larangan.<br>• Form **Laporan Lapangan Terstruktur (F3)**: lokasi, kondisi, kebutuhan, unggah foto (hapus EXIF) $\rightarrow$ status awal *Belum Terverifikasi*. |
| **6. Pengaturan Admin** *(Opsional / P1)* | **Admin Teknis** | Pengelolaan | • Kelola kontak resmi daerah, wilayah kerja relawan, nilai batas waktu $\tau$, dan lihat audit log. |

---

Status: **WAJIB** = tanpa ini fitur inti tidak jalan; **PENDUKUNG** = memperkuat; **SIMULASI** = dibuat tim dan diberi label.

### A. Data MAGMA (API V2)
| # | Data | Dipakai untuk | Endpoint | Status dan catatan |
|---|---|---|---|---|
| A1 | Status dan perubahan level gunung api | Pemicu T0, Pintu | `volcano/list/status`, `list/status-date` | WAJIB. Polling 15 menit |
| A2 | Laporan aktivitas (VAR): teks rekomendasi, waktu terbit, riwayat sejak 2015-05-01 | Isi tindakan A, T0, M2, M3 | `volcano/var` (+`/:code`, `filter`) | WAJIB. Format teks tidak seragam **[CEK keterbacaan]** |
| A3 | Kejadian letusan (VEN) | Kejadian, M4 | `volcano/ven`, `cap/ven/:uuid` | WAJIB |
| A4 | CAP feed (VEN dan VONA) | Pemicu hampir waktu nyata, replay M4 | `public/cap/feed` | WAJIB. Poligon atau kode wilayah **[CEK]** |
| A5 | VONA | Konteks | `volcano/vona`, `cap/vona/*` | PENDUKUNG |
| A6 | Gerakan tanah | Kejadian dan rekomendasi | `ground-movement` | PENDUKUNG. Lokasi memadai **[CEK]** |
| A7 | Kajian gempa dan tsunami | Konteks gempa | `earthquake-tsunami` | PENDUKUNG. Hanya kajian dan gempa dirasakan; Flores ada atau tidak **[CEK]** |
| A8 | Siaran pers | Klarifikasi resmi | `press-release` | PENDUKUNG |
| A9 | Wilayah administrasi (provinsi, kab/kota, kecamatan) | Pemetaan wilayah dan kontak | `area/provinces`, `cities`, `districts` | WAJIB |
| A10 | Kelas zona per titik | Z | `public/geohazard/my-location?lat=&lng=` | WAJIB. Batas 5.000 permintaan per hari |
| A11 | Poligon zona | Z lebih hemat panggilan | `map-layer/wms`, `layers` | PENDUKUNG. Nama layer **[CEK]** |
| A12 | Gambar helicorder | Bukti visual (P1) | `volcano/helicorder`, `helicorder/:scnl/detail` | PENDUKUNG. URL jangan di-cache lama |
| A13 | Tren dasbor | Konteks | `geohazard-dashboard/*`, `home/esdm` | PENDUKUNG |

### B. Penduduk dan batas wilayah
| # | Data | Dipakai untuk | Sumber | Status dan catatan |
|---|---|---|---|---|
| B1 | Penduduk grid 100 m, *constrained*, Indonesia | E | WorldPop Global 2015-2030 (rilis R2024B atau R2025A); unduh dari data.worldpop.org atau HDX | WAJIB. CC BY 4.0, cantumkan atribusi; estimasi model dengan total nasional disesuaikan estimasi PBB; catat versi dan tahun; data umur **[CEK]** |
| B2 | Poligon batas kabupaten/kota | Agregasi penduduk dan dampak (M1) | Pilih satu: GADM, geoBoundaries, OpenStreetMap, atau data resmi BIG | WAJIB untuk M1. **[CEK lisensi dan tingkat]**; catat versi |

### C. Dokumen regulasi dan indikator
| # | Data | Dipakai untuk | Sumber | Status dan catatan |
|---|---|---|---|---|
| C1 | Permen ESDM No. 15 Tahun 2011 (pedoman mitigasi geologi; mencabut Kepmen 1054/2000) | Dasar Pintu, tingkat aktivitas, matriks KRB, kelas guncangan | JDIH Kementerian ESDM atau peraturan.go.id | Sudah dibaca |
| C2 | Permen ESDM No. 11 Tahun 2016 (KRB geologi) | Dasar kelas KRB III/II/I dan pembedaan istilah prioritas vs risiko | Idem | Sudah dibaca |
| C3 | UU No. 24 Tahun 2007 & PP No. 21 Tahun 2008 | Kewenangan penetapan status darurat & komando BNPB/BPBD | BPK / BPHN | Sudah dicek |
| C4 | Laporan Kinerja Badan Geologi 2025 (IMBG) | Kerangka nilai | geologi.esdm.go.id (Bagian 20) | Sudah dibaca |
| C5 | Album Mitigasi Bencana Geologi 2025 | Konteks | geologi.esdm.go.id (Bagian 20) | PENDUKUNG |
| C6 | Kadens penyampaian: laporan harian dan mingguan Pos PGA, rekomendasi bulanan gerakan tanah | M5 | Siaran ESDM (Bagian 20) | WAJIB untuk M5; bila tidak ada angka, tampilkan sebagai asumsi |

### D. Data uji mundur dan pembanding (M1, M6)
| # | Data | Dipakai untuk | Sumber | Status dan catatan |
|---|---|---|---|---|
| D1 | Dampak per kabupaten Flores 2026: **rumah rusak** (utama untuk M1), korban | Kebenaran dasar M1 | BNPB (laporan situasi, DIBI) **[CEK akses]**; sementara pemberitaan di Bagian 2 | WAJIB untuk M1. Pakai satu definisi dan satu tanggal (hindari jumlah pengungsi sebagai kebenaran dasar) |
| D2 | Peta guncangan (ShakeMap) & parameter gempa | Pengganti zona untuk gempa; episentrum sebagai pembanding | BMKG / USGS **[CEK akses]** | WAJIB untuk M1 gempa |
| D3 | Indeks risiko pembanding | Pembanding M1 | InaRISK (BNPB) **[CEK akses data per kabupaten]** | PENDUKUNG |
| D4 | Waktu kejadian dan waktu terbit di MAGMA | Baseline M6 | Field di VAR dan VEN **[CEK]** | PENDUKUNG |

### E. Data yang dibuat sistem atau tim
| # | Data | Dipakai untuk | Asal | Status dan catatan |
|---|---|---|---|---|
| E1 | Kontak terdaftar | Penerusan lembar | Aslinya dari pemda, disetujui admin | **SIMULASI** untuk hackathon: data contoh tanpa nama atau nomor sungguhan |
| E2 | Konfirmasi T1-T3 dan audit log | Dasbor, pengukuran | Dihasilkan sistem | WAJIB |
| E3 | Laporan lapangan | F3 | Relawan; di demo berupa contoh | SIMULASI di demo. Foto: hapus EXIF, wajib persetujuan |
| E4 | Set uji emas ekstraksi (80-100 klausa berlabel) | M3 | Dilabeli tim dari VAR | WAJIB untuk M3 |
| E5 | Snapshot skor | Audit dan M1 | Dihasilkan sistem | WAJIB |

### Urutan pengambilan
- **Hari 1:** A1, A2, A4, A9, A10, B1 (lihat Bagian 17).
- **Minggu pertama:** D1, D2, B2, C1-C3 (baca primer), E4.
- **Setelah alur utama jalan:** A5-A8, A11-A13, D3, D4.

### Yang sengaja tidak dipakai
Data pribadi warga, lokasi pengguna secara terus-menerus, waveform seismik mentah (tidak tersedia di API), dan media sosial.

---

## 13. Kepatuhan terhadap Klien (ESDM)

**Kewenangan dan merek**
- Tanpa logo PVMBG, Badan Geologi, ESDM, atau BPS yang memberi kesan layanan resmi.
- Setiap tampilan bencana memuat "MAGMA Indonesia, PVMBG", waktu pembaruan, dan "bukan kanal peringatan resmi".
- Status dan rekomendasi disalin persis. Skor berlabel "usulan, bukan penilaian resmi PVMBG". Laporan relawan berlabel "belum terverifikasi".

**API**
- Login maksimal 1 kali per jam. Kredensial hanya di server (`.env.example`, riwayat git bersih).
- Hanya endpoint dari dokumentasi resmi. Tanpa scanning atau fuzzing.
- Cache disertai waktu pembaruan; data kedaluwarsa ditandai.
- Bila menemukan kerentanan secara tidak sengaja, laporkan tertutup ke panitia.

**Narasi**
- Bingkai sebagai memperkuat jalur dan tindak lanjut, bukan mengkritik lembaga atau pemda. Jangan memakai kritik anggaran atau wacana penggabungan lembaga.
- IMBG disebut sebagai kerangka nilai, bukan menilai capaian ESDM.

**Privasi dan keamanan**
- Laporan lapangan memuat lokasi dan foto: wajib login, persetujuan pelapor, unggahan JPEG/PNG dengan batas ukuran, cek magic bytes, hapus EXIF.
- Sanitasi HTML dari teks MAGMA. Demo daring memakai HTTPS. Data simulasi dan estimasi berlabel jelas.

**Keberlanjutan**
- Open source dan modular. Tanyakan lisensi yang diharapkan (misalnya Apache-2.0 atau MIT).
- Dokumen kumpul: README, `docker-compose.yml`, `API_USAGE_MAGMA.md`, `METODOLOGI.md`, `DEPENDENCIES.md` (termasuk lisensi WorldPop dan OSM), `SECURITY_AUDIT.md`, `AI_USAGE.md`, video demo.

---

## 14. Pembagian Tim dan Urutan Kerja

Pembagian untuk **tim 3 orang**, sesuai kode di `kamasi/` (Next.js + PostgreSQL/PostGIS). Tiap orang memegang halaman dan modulnya sendiri agar mudah di-*maintain* dan minim bentrok kode. Setiap orang memegang minimal satu halaman.

| Orang | Halaman | Tanggung jawab | Modul (di `kamasi/src/`, kecuali disebut lain) |
|---|---|---|---|
| **Orang 1 — Backend & Dasbor** | `/dasbor` (F6 + verifikasi F3) | Klien MAGMA API, pipeline pemantauan dan alert, database, login dan kendali akses, aliran data waktu nyata, serta tampilan Dasbor Pemantauan (*progress bar* `T0→T3`, durasi, peringkat, verifikasi laporan) | `lib/magma/`, `lib/pipeline/`, `lib/db/` (skema, seed), `lib/auth.ts`, `lib/security.ts`, `lib/ops/scope.ts`, `lib/ops/escalation.ts`, `lib/ops/dasbor.ts`, `components/dasbor/`. API: `auth/*`, `stream`, `sync`, `pipeline/*`, `volcanoes`, `dasbor`, `proxy/*` |
| **Orang 2 — Login, Peta & Admin** | `/masuk`, `/peta` (F1, F2, F4, F7), `/admin` | Pemilih peran demo, peta prioritas dan antrean terurut, Lembar Rekomendasi (5 unsur, A & B berlabel, konfirmasi T1-T3), modal cetak Ringkasan 1 Halaman, serta pengaturan admin (kontak, akun, batas τ, audit log) | `components/masuk/`, `components/peta/`, `components/admin/`, `lib/ops/admin.ts`, `lib/ops/tau.ts`, `lib/ops/audit.ts`. API: `peta`, `lembar/*`, `konfirmasi/*`, `alerts`, `admin/*` |
| **Orang 3 — Penugasan, Relawan, Data & Skor** | `/penugasan` (F5), `/relawan` (F3) | Penugasan relawan dan generator WhatsApp (`wa.me` + *guardrail* zona larangan), portal dan form laporan relawan; rumus skor $R$ dan $L$, ekstraksi rekomendasi, antrean, WorldPop dan gazetir nasional, sampel zona KRB, uji mundur M1-M6 | `components/penugasan/`, `components/relawan/`, `lib/ops/penugasan.ts`, `lib/ops/wa.ts`, `lib/ops/zona.ts`, `lib/ops/queue.ts`, `lib/siagaops/`, `lib/geo/`, `lib/eval/`, `lib/db/gazetir.ts`, `kamasi/scripts/`, `kamasi/data/`, `kamasi/docs/METODOLOGI.md`. API: `penugasan/*`, `tugas/*`, `relawan`, `laporan/*`, `geo/*`, `evaluasi` |

**Dipakai bersama** (ubah setelah sepakat bertiga): `components/ui/`, `components/layout/Navbar.tsx`, `components/map/`, dan `app/globals.css`. Skema database (`lib/db/schema.ts`) dipegang Orang 1, jadi perubahan skema lewat dia.

**Titik sambung antarorang**
- Dasbor (Orang 1) menampilkan angka milik Orang 3: panel Uji Mundur dan Bukti dari `lib/eval/`, serta laporan relawan yang diverifikasi. Tampilan dipegang Orang 1, angka dan format datanya dipegang Orang 3.
- Peta (Orang 2) menampilkan antrean dan skor dari `lib/ops/queue.ts` dan `lib/siagaops/score.ts` milik Orang 3.

*Aturan kerja tim:* format JSON API yang sudah dipakai halaman lain hanya diubah setelah pemakainya setuju. Komponen bersama (lencana T0–T3, kartu rekomendasi A/B, warna tingkat prioritas) tetap di `components/ui/`.

**Sisa pekerjaan sampai pengumpulan**

| Pekerjaan | Pegang |
|---|---|
| Video demo | Orang 1 |
| Ganti `AUTH_SECRET` dan matikan `DEMO_QUICK_LOGIN` sebelum deploy | Orang 1 |
| Slide presentasi | Orang 2 |
| Label set uji emas M3 (80-100 klausa dari VAR) | Orang 3 dan Orang 2. Dua pelabel agar kesepakatan antarpelabel bisa dihitung; label buatan AI tidak dipakai |
| Pilih lisensi (MIT atau Apache-2.0) | Bertiga |
| Uji alur penuh sebelum kumpul | Bertiga, masing-masing di halamannya |

**Garis potong bila waktu habis:** pertahankan **F1, F2, F4, F6**; F3 dan F5 dibuat versi minimal (formulir dan satu daftar tugas). Dasbor waktu komunikasi jangan dikorbankan.

**Tenggat [CEK]:** dokumen tim menyebut masa pengembangan 10-13 Des dan pengumpulan sebelum 14 Des 2026. Konfirmasi ke panitia.

---

## 15. Pemetaan ke Kriteria Penilaian

| Kriteria | Bobot | Kekuatan | Yang dijaga |
|---|---|---|---|
| Relevansi dan dampak | 25% | Menjawab tindak lanjut rekomendasi; terkait indikator resmi IMBG; kasus Flores 2026 | Angka bertanggal dan bersumber |
| Inovasi dan kreativitas | 20% | Jalur dua arah terukur; pengukuran berbasis data | Bedakan dari notifikasi MAGMA dan aplikasi lain |
| Pemanfaatan API MAGMA | 20% | Banyak endpoint dengan peran jelas; T0 dari data MAGMA | Chip sumber di UI; `API_USAGE_MAGMA.md` |
| Fungsionalitas dan teknis | 20% | Cache, pembatas laju, RBAC, audit log, konfirmasi dan eskalasi | Keamanan unggahan dan rahasia |
| Keberlanjutan | 15% | Open source, modular, selaras indikator ESDM | Dokumentasi dan lisensi |

---

## 16. Risiko dan Mitigasi

| Risiko | Mitigasi |
|---|---|
| Dikira peringatan atau penilaian resmi | Label di setiap tampilan; sistem tidak menerbitkan status |
| Angka demo dikira nyata | Label NYATA / ESTIMASI / SIMULASI |
| Premis "komunikasi lambat" belum bersumber kuat | Pakai M5 dan M6 sebagai bukti terukur; bingkai sebagai hipotesis |
| Klaim terkait IMBG berlebihan | Tulis "indikator pendukung (usulan)"; konfirmasi ke ESDM |
| Data gempa Flores tidak ada di API | Pakai Marapi; Flores hanya sebagai latar |
| Data dampak per kabupaten sulit dikumpulkan (M1) | Gunakan sumber BNPB yang tersedia; laporkan keterbatasan |
| Data gerakan tanah tanpa lokasi memadai | Fokus gunung api |
| Poligon zona tidak tersedia | Sampel titik ke `my-location`; minta nama layer ke panitia |
| Batas 5.000 permintaan per hari | Sampel terarah dan cache |
| WorldPop: versi, lisensi, data umur belum dicek | Cek dulu; tampilkan ESTIMASI |
| Ekstraksi VAR tidak seragam | Uji pada 3 gunung; cadangan data CAP |
| Kredensial mungkin nonaktif | Mode Snapshot |
| Lingkup terlalu besar | Garis potong di Bagian 14 |

---

## 17. Daftar Uji Hari Pertama

1. Panggil `public/cap/feed` beberapa menit: apakah berubah, dan apakah item memuat poligon atau kode wilayah?
2. Ambil Marapi, Talang, Tandikat lewat `var/filter`: apakah ada stempel waktu terbit (T0) dan teks rekomendasi yang bisa diparse?
3. Cek apakah ada kajian gempa Flores, laporan longsor Kelimutu dan Ebulobo, dan statusnya di API.
4. Cek field waktu kejadian dan waktu terbit (untuk M6).
5. Cek `ground-movement` untuk wilayah demo: ada lokasi dan wilayah?
6. Unduh raster WorldPop Indonesia: tahun, versi, lisensi, data umur dan jenis kelamin.
7. Uji sekitar 15 titik di sekitar gunung ke `my-location`.
8. Kumpulkan data dampak per kabupaten Flores dan koordinat episentrum.
9. Instal aplikasi MAGMA dan catat fitur serta pengaturan notifikasinya.
10. Tanya panitia: nama layer WMS, lisensi yang diharapkan, tenggat, status kredensial, dan apakah IMBG boleh dirujuk.
11. Minta prosedur tetap tingkat aktivitas gunungapi dan kriteria peta risiko Kepala Badan Geologi ke panitia/PVMBG (jika tersedia).
12. Ambil 3-5 rekomendasi nyata dari MAGMA dan cocokkan dengan taksonomi tindakan (Bagian 7.2) serta uji 5 aturan usulan B (Bagian 7.3).
13. Hitung ulang contoh skor prioritas $R$ dan uji sensitivitas $s_k$ (Bagian 7.4) dengan kode.

---

## 18. Draf Deskripsi Pendaftaran

**SIAGA OPS** adalah sistem informasi dan pendukung keputusan yang mempercepat dan mengukur tindak lanjut rekomendasi mitigasi bencana geologi antara ESDM (PVMBG dan Pos Pengamatan Gunung Api), pemerintah daerah, serta relawan dan komunitas. Rekomendasi resmi dari MAGMA Indonesia diteruskan otomatis ke kontak daerah yang terdaftar, dengan konfirmasi diterima, dipahami, dan ditindaklanjuti, serta eskalasi bila terlambat. Relawan dan komunitas yang sering tiba lebih dulu di lapangan dapat mengirim laporan terstruktur yang diverifikasi dan dihubungkan dengan pemerintah untuk kolaborasi. Sistem menyusun usulan prioritas tindak lanjut berdasarkan klasifikasi resmi, estimasi paparan penduduk, dan laporan terverifikasi, dengan skor transparan yang diuji terhadap dampak kejadian lampau seperti gempa Flores 2026. Dasbor waktu komunikasi memberi ESDM ukuran yang jelas tentang kecepatan diseminasi dan tindak lanjut rekomendasi. SIAGA OPS bukan kanal peringatan resmi dan tidak menerbitkan atau mengubah status bencana.

---

## 19. Glosarium Singkat

| Istilah | Arti |
|---|---|
| T0 | Waktu rekomendasi terbit di MAGMA |
| T1 / T2 / T3 | Diterima / tindak lanjut pertama / selesai |
| Lembar | Satu paket rekomendasi untuk satu kejadian |
| Kontak terdaftar | Kontak resmi daerah yang didaftarkan per wilayah dan bahaya |
| IMBG | Indeks Mitigasi Bencana Geologi (indikator kinerja Badan Geologi) |
| KRB | Kawasan Rawan Bencana |
| VAR / VEN / VONA | Laporan aktivitas gunung api / pemberitahuan letusan / pemberitahuan penerbangan |
| CAP | Common Alerting Protocol |
| Pos PGA | Pos Pengamatan Gunung Api |
| Uji mundur | Menguji skor terhadap kejadian lampau memakai hanya data sebelum kejadian |
| Pintu | Syarat awal skor: ada rekomendasi resmi aktif (1) atau tidak (0) |
| MCDA | *Multi-criteria decision analysis*, analisis keputusan berkriteria banyak |
| Rank-order centroid | Cara menurunkan bobot dari urutan kepentingan kriteria |
| Kartu tindak lanjut | Tampilan satu rekomendasi: teks resmi, butir tindakan, wilayah, penanggung jawab, status T1-T3 |

---

## 20. Sumber Rujukan (periksa ulang sebelum dikutip)

**Indikator dan kebijakan**
- Laporan Kinerja Badan Geologi 2025 (IMBG): geologi.esdm.go.id/storage/publikasi/MU7O2Z6gSMxxfpUAhti1nN7CnDCvFT3dKZfjo1TX.pdf
- Album Mitigasi Bencana Geologi 2025: geologi.esdm.go.id/storage/publikasi/N8uWyBRJ8EfmHQ9blUHVaKkbDtSytvIcV4VaOJbQ.pdf
- ESDM: "Pos PGA Pintu Utama Informasi Gunungapi di Indonesia"; "Minimalkan Korban, Badan Geologi Lakukan Langkah-Langkah Mitigasi Bencana Geologi" (4 Agustus 2022); "Badan Geologi Minta Semua Pihak Patuhi Rekomendasi PVMBG"; "Menteri ESDM Imbau Para Kepala Daerah..."; "Pangkas Was-Was Lewat SMS Blast"; "MAGMA Indonesia Versi Terbaru Diluncurkan" (22 Oktober 2026).
- Aplikasi MAGMA Indonesia (Google Play dan App Store): pengaturan notifikasi.

**Kasus**
- Flores 2026: CNBC Indonesia (7 Sep 2026), NU Online (2 Okt dan 16 Sep 2026), Periskop (24 Agu 2026), Cakradunia (30 Agu 2026), Kompas Pekanbaru (30 Agu 2026), Media Indonesia (16 Agu 2026, longsor tiga gunung), Metro TV (15 Agu 2026, episentrum), Mongabay (18 dan 24 Agu 2026).
- Ombudsman tentang respons pemda: Liputan6 (4 Nov 2026).

**Teknis**
- Dokumentasi MAGMA OPEN API V2 (Postman, koleksi 8106830).
- WorldPop (data penduduk grid); BMKG (episentrum); BNPB (dampak per kabupaten).

**Regulasi resmi (sudah dicek):**
- Permen ESDM No. 15 Tahun 2011 tentang Pedoman Mitigasi Bencana Gunungapi, Gerakan Tanah, Gempabumi, dan Tsunami (peraturan.go.id & jdih.esdm.go.id; Pasal 4 mencabut Kepmen ESDM No. 1054 K/12/MPE/2000).
- Permen ESDM No. 11 Tahun 2016 tentang Penetapan Kawasan Rawan Bencana Geologi (peraturan.go.id & jdih.esdm.go.id).
- UU No. 24 Tahun 2007 tentang Penanggulangan Bencana (Pasal 50-51) dan PP No. 21 Tahun 2008 tentang Penyelenggaraan Penanggulangan Bencana (Pasal 23-25).

**Rujukan ilmiah utama (terverifikasi):**
- **Gunung api (korban & wisatawan):** Brown, Jenkins, Sparks, Odbert, Auker (2017), *J. Applied Volcanology* 6:15 (korban tercatat hingga 170 km, hampir separuh insiden dalam 10 km, dan wisatawan korban dekat puncak — dasar memasukkan pendaki, jalur wisata, dan sungai berhulu). *(Baca isi penuh untuk angka jarak sebelum dikutip di slide).*
- **Gempa bumi (paparan guncangan):** Jaiswal & Wald (2010), *Earthquake Spectra* 26(4):1017-1037 (korban dihitung dari penduduk terpapar per tingkat guncangan dikali laju kematian tingkat itu — dasar memakai peta guncangan, bukan jarak episentrum).
- **Gerakan tanah (batas kuantitatif):** Corominas dkk. (2014), *Bull. Eng. Geol. Environ.* 73:209-263 (pembeda *susceptibility*, *hazard*, dan *risk*, serta alasan tidak menyebut hasil sebagai "risiko kuantitatif"). *(Baca isi penuh sebelum dikutip di slide).*
- **Komunikasi level gunung api:** Fearnley & Beaven (2018), *Bull. Volcanology* 80:46 (kredibilitas, relevansi, legitimasi lintas batas ilmuwan dan pengambil keputusan — dasar pemisahan A dan B). *(Baca isi penuh sebelum dikutip di slide).*
- **Isi pesan peringatan:** Mileti & Sorensen (1990), ORNL; Sorensen (2000), *Natural Hazards Review* 1(2):119-125 (5 unsur pesan peringatan: bahaya, tindakan, lokasi, waktu, sumber). *(Nomor laporan ORNL belum dicek).*
- **Kritik MCDA & uji sensitivitas:** Gacitua dkk. (2026), *ISPRS Int. J. Geo-Inf.* 15(6):245 (kritik bobot ahli tanpa uji sensitivitas & validasi minim — dasar uji sensitivitas dan M1).
- **Pendukung & opsional:** Leyk dkk. (2019), *ESSD* 11:1385-1409 (kesesuaian data penduduk grid); WorldPop Global2 R2024B/R2025A & Tatem (2017), *Scientific Data* (PMC5283062). Jika kelak menggabungkan $R$ dan $L$ ke skor tunggal: SMAA oleh Lahdelma & Salminen (2001), *Operations Research* 49(3):444-454 dan Tervonen & Lahdelma (2007), *EJOR* 178(2):500-513; serta ROC oleh Barron & **Barrett** (1996), *Management Science* 42(11):1515-1523 *(bukan Barron & Barron)*. Domain analog non-geologi (opsional): Abdullah dkk. (2021), *Water* 13(10):1358; de Brito & Evers (2016), *NHESS* 16:1019.
