<div align="center">
  <img src="./docs/guidebook/assets/logo-kompak.png" alt="Logo KOMPAK" width="160" />

  <h1>KOMPAK</h1>
  <h3>Koordinasi Operasional Mitigasi dan Penanganan Aksi Kebencanaan</h3>
  <p>
    <strong>Buku Panduan Resmi Pengguna, Operasional, Metodologi, dan Teknis</strong><br />
    Platform Pendukung Keputusan Tindak Lanjut Peringatan Bencana Geologi Nasional<br />
    Berbasis <strong>MAGMA Open API v2</strong> (PVMBG, Badan Geologi, Kementerian ESDM)
  </p>

  <p>
    <code>Skala Nasional: 34 Provinsi, 514 Kab/Kota, 7.061 Kecamatan, 69 Gunung Api</code><br />
    <code>Next.js 16</code> <code>PostgreSQL 16 + PostGIS</code> <code>Mapbox GL JS</code> <code>MAGMA Open API v2</code>
  </p>
</div>

---

> **Pernyataan Kepatuhan Sumber Resmi:**
> **KOMPAK bukan kanal peringatan resmi** dan tidak menerbitkan atau mengubah status bencana. Seluruh status aktivitas gunung api, teks rekomendasi resmi, laporan letusan, kajian gempa, gerakan tanah, dan visual pemantauan bersumber dari **MAGMA Indonesia, PVMBG (Badan Geologi, Kementerian ESDM)**. Keputusan pengerahan sumber daya, evakuasi, dan penetapan status darurat tetap berada di tangan instansi berwenang dan Pemerintah Daerah.

---

## Daftar Isi

1. [Pengenalan Sistem KOMPAK](#1-pengenalan-sistem-kompak)
2. [Peran Pengguna, Maskot, dan Hak Akses](#2-peran-pengguna-maskot-dan-hak-akses)
3. [Panduan Operasional Lengkap per Halaman](#3-panduan-operasional-lengkap-per-halaman)
   - [3.1 Halaman Masuk dan Layar Pemuatan Kepala Tarsius](#31-halaman-masuk-dan-layar-pemuatan-kepala-tarsius)
   - [3.2 Peta Operasional Nasional (ESDM)](#32-peta-operasional-nasional-esdm)
   - [3.3 Pantauan Visual dan Live CCTV Gunung Api](#33-pantauan-visual-dan-live-cctv-gunung-api)
   - [3.4 Konfirmasi Bertahap Pemda dan Rekomendasi 5 Unsur](#34-konfirmasi-bertahap-pemda-dan-rekomendasi-5-unsur)
   - [3.5 Penugasan Relawan, Cek Zona KRB, dan WhatsApp Resmi](#35-penugasan-relawan-cek-zona-krb-dan-whatsapp-resmi)
   - [3.6 Portal Lapangan Relawan dan Pelaporan Kondisi](#36-portal-lapangan-relawan-dan-pelaporan-kondisi)
   - [3.7 Dasbor Progres Wilayah dan Verifikasi Dua Jalur](#37-dasbor-progres-wilayah-dan-verifikasi-dua-jalur)
   - [3.8 Panel Administrasi, Integrasi MAGMA, dan Jejak Audit](#38-panel-administrasi-integrasi-magma-dan-jejak-audit)
4. [Panduan Mode Simulasi Co-Pilot (0 Perubahan Database)](#4-panduan-mode-simulasi-co-pilot-0-perubahan-database)
5. [Arsitektur Teknis, Pipeline Data, dan MAGMA Open API v2](#5-arsitektur-teknis-pipeline-data-dan-magma-open-api-v2)
6. [Metodologi Prioritas, Guardrail Keselamatan, dan Keamanan](#6-metodologi-prioritas-guardrail-keselamatan-dan-keamanan)
7. [Instalasi, Konfigurasi, Pengujian, dan Pemecahan Masalah](#7-instalasi-konfigurasi-pengujian-dan-pemecahan-masalah)

---

## 1. Pengenalan Sistem KOMPAK

### 1.1 Masalah yang Diselesaikan

Saat PVMBG menerbitkan peringatan kenaikan status gunung api, letusan (VEN), gerakan tanah, atau kajian gempa melalui MAGMA Indonesia, tantangan terbesar di lapangan sering terjadi pada fase **tindak lanjut lintas instansi**:

1. **Peringatan tidak langsung diterjemahkan ke prioritas wilayah terdampak:** petugas kesulitan memetakan kecamatan mana yang paling mendesak ditangani berdasarkan paparan penduduk di zona Kawasan Rawan Bencana (KRB).
2. **Konfirmasi daerah tidak terukur:** sulit melacak apakah rekomendasi resmi sudah diterima Pemda, kapan tindak lanjut awal dimulai, siapa penanggung jawabnya, dan wilayah mana yang melewati batas waktu respons.
3. **Risiko kesalahan penugasan relawan:** relawan di lapangan membutuhkan batas larangan radius dan zona KRB yang jelas agar tidak ditugaskan masuk ke zona berbahaya.
4. **Laporan lapangan terpisah dari evaluasi teknis:** temuan warga dan relawan di lapangan perlu diverifikasi secara terpisah oleh ESDM (aspek teknis geologi) dan Pemda (aspek kebutuhan dan logistik).

### 1.2 Kapabilitas Utama KOMPAK

| Pilar | Kemampuan Utama di KOMPAK |
|---|---|
| **Pemantauan Geospasial Nasional** | Peta penuh Mapbox GL JS (*Peta* dan *Satelit*) mencakup 69 gunung api aktif dengan ikon status berlevel (Normal, Waspada, Siaga, Awas), 7.061 kecamatan gazetir BPS, lambang daerah resmi, dan pantauan CCTV/visual MAGMA PVMBG. |
| **Antrean Prioritas Transparan** | Mengurutkan wilayah terdampak berdasarkan skor paparan penduduk KRB (`R`) dan tingkat keterlambatan terhadap batas waktu respons (`L`) dengan penanda laporan terverifikasi (`V`) yang tidak mendistorsi skor bahaya. |
| **Konfirmasi & Eskalasi Otomatis** | Melacak empat tahap tindak lanjut (*Rekomendasi terbit*, *Diterima Pemda*, *Tindak lanjut awal*, *Penanganan selesai*) lengkap dengan pengingat dan eskalasi otomatis ke jenjang di atasnya bila melewati batas waktu. |
| **Keselamatan Tugas Relawan** | Guardrail zona KRB dan radius larangan resmi memblokir tugas di zona berbahaya secara otomatis di server, disertai penyusunan pesan WhatsApp resmi yang dijamin bebas dari usulan non-resmi. |
| **Verifikasi Dua Jalur & Audit** | Laporan lapangan diverifikasi paralel oleh ESDM (teknis) dan Pemda (kebutuhan). Seluruh aksi manusia dan sistem tersimpan di `audit_logs` (*append-only*, tidak dapat diubah atau dihapus). |
| **Co-Pilot Simulasi Tanpa Ubah DB** | Pemandu interaktif bermaskot tarsius yang menjalankan seluruh alur 4 peran (10 langkah) dalam cache browser tanpa menulis satu baris pun ke database PostgreSQL. |

### 1.3 Label Transparansi Sumber Data

Setiap angka dan data di KOMPAK selalu diberi status yang jujur:

| Label | Makna | Contoh |
|---|---|---|
| **NYATA** | Diambil langsung dari MAGMA Indonesia (PVMBG) atau data rujukan resmi | Status 69 gunung api, teks VAR/VEN, foto visual/CCTV, batas BPS, data dampak BNPB |
| **ESTIMASI** | Diturunkan oleh tim dari data publik secara transparan | Perkiraan penduduk per kelas zona KRB per kecamatan, cadangan radius wilayah bila poligon KRB belum tersedia |
| **SIMULASI** | Dibuat untuk keperluan demonstrasi dan pelatihan alur operasional | Akun demo cepat, skenario simulasi kejadian nasional, batas waktu respons bawaan demo, sesi Tur Co-Pilot |

---

## 2. Peran Pengguna, Maskot, dan Hak Akses

KOMPAK dirancang untuk empat peran operasional yang saling terhubung, masing-masing memiliki karakter **Maskot Tarsius** tersendiri agar pengguna langsung mengenali peran yang sedang aktif di halaman masuk, bilah navigasi, dan Co-Pilot.

### 2.1 Daftar Peran dan Maskot

| Maskot | Peran | Cakupan Wilayah | Tanggung Jawab Utama | Halaman Akses |
| :---: |---|---|---|--- |
| <img src="./docs/guidebook/assets/maskot-esdm.webp" alt="Maskot ESDM" width="76" /> | **ESDM** (PVMBG / Pos PGA) | Nasional (seluruh Indonesia) | Memantau seluruh 69 gunung api dan antrean nasional, mengecek CCTV dan visual resmi MAGMA, memverifikasi **aspek teknis** laporan lapangan, memantau progres respons daerah, dan menjalankan simulasi kejadian. | `/peta`, `/dasbor` |
| <img src="./docs/guidebook/assets/maskot-pemda.webp" alt="Maskot Pemda" width="76" /> | **Pemda** (BPBD Kab/Kota & Provinsi) | Kabupaten/Kota sesuai `wilayah_kerja` (atau Provinsi baca-saja untuk tugas) | Menerima rekomendasi wilayah kerjanya, mencatat konfirmasi penerimaan hingga penanganan selesai, membuat tugas lapangan relawan (lolos cek zona KRB), menyusun arahan WhatsApp, dan memverifikasi **kebutuhan lapangan**. | `/peta`, `/penugasan`, `/dasbor` |
| <img src="./docs/guidebook/assets/maskot-relawan.webp" alt="Maskot Relawan" width="76" /> | **Relawan** (Komunitas & TRC) | Kabupaten/Kota sesuai `wilayah_kerja` | Menerima dan menjalankan penugasan aman dari Pemda, membaca kotak larangan dan imbauan resmi PVMBG, memperbarui progres lapangan, serta mengirim laporan kondisi, kebutuhan warga, dan foto lokasi. | `/relawan` |
| <img src="./docs/guidebook/assets/maskot-admin.webp" alt="Maskot Admin" width="76" /> | **Admin** (Pengelola Sistem) | Tata kelola sistem (tanpa data operasional harian) | Mengelola kontak daerah dan rantai eskalasi, mengatur wilayah kerja serta nomor WA akun, menetapkan batas waktu respons, memantau integrasi dan kuota MAGMA API, serta meninjau dan mengekspor jejak audit CSV. | `/admin` |

### 2.2 Matriks Otorisasi Aksi (Ditegakkan di Server)

| Fitur / Aksi | ESDM | Pemda Kab/Kota | Pemda Provinsi | Relawan | Admin |
|---|:---:|:---:|:---:|:---:|:---:|
| Melihat Peta Nasional & semua wilayah | Ya | Wilayah kerja | Se-Provinsi | Tidak | Tidak |
| Melihat Live CCTV & Visual MAGMA gunung api | Ya | Ya | Ya | Ya | Ya |
| Konfirmasi Penerimaan, Tindak Lanjut, Selesai, Kendala | Tidak | Ya (wilayahnya) | Pantau saja | Tidak | Tidak |
| Membuat Tugas Lapangan & Pesan WhatsApp Resmi | Tidak | Ya (wilayahnya) | Pantau saja | Tidak | Tidak |
| Menerima Tugas & Mengirim Laporan Kondisi Lapangan | Tidak | Tidak | Tidak | Ya (wilayahnya) | Tidak |
| Verifikasi Laporan Jalur **Teknis** | Ya | Tidak | Tidak | Tidak | Tidak |
| Verifikasi Laporan Jalur **Kebutuhan** | Tidak | Ya (wilayahnya) | Ya (se-Provinsi) | Tidak | Tidak |
| Mengelola Kontak, Wilayah/WA, Batas Waktu, & Jejak Audit | Tidak | Tidak | Tidak | Tidak | Ya |

### 2.3 Akun Demo Simulasi Bawaan

Seluruh akun demo dapat diakses lewat tombol **Akses Cepat (SIMULASI)** di `/masuk` (bila `DEMO_QUICK_LOGIN=true`):

| Peran | Contoh Akun Demo | Email | Cakupan Wilayah |
|---|---|---|---|
| **ESDM** | Tim Mitigasi PVMBG & Pos PGA | `esdm.pvmbg@siagaops.local` | Seluruh Indonesia (34 Provinsi) |
| **Pemda Provinsi** | BPBD Provinsi Sumatera Barat | `pemda.sumbar@siagaops.local` | 19 Kab/Kota se-Sumatera Barat |
| **Pemda Kab/Kota** | BPBD Agam, Bukittinggi & Padang Panjang | `pemda.agam@siagaops.local` | Kab. Agam, Kota Bukittinggi, Kota Padang Panjang |
| **Pemda Kab/Kota** | BPBD Merapi / Lumajang / Lembata / Sangihe / Ternate | `pemda.merapi@siagaops.local` (dan lainnya) | DIY–Jateng, Jatim, NTT, Sulut, Maluku Utara |
| **Relawan** | Rizky Pratama (Relawan Nagari Canduang) | `relawan.agam@siagaops.local` | Kab. Agam, Kota Bukittinggi |
| **Relawan** | Relawan Lereng Merapi / Semeru / Ile Ape / Sangihe / Gamalama | `relawan.merapi@siagaops.local` (dan lainnya) | Sesuai kabupaten masing-masing |
| **Admin** | Admin Teknis KOMPAK | `admin@siagaops.local` | Panel Pengaturan & Jejak Audit |

---

## 3. Panduan Operasional Lengkap per Halaman

Berikut alur koordinasi ujung-ke-ujung yang menghubungkan keempat peran dalam satu siklus penanganan kebencanaan:

```mermaid
flowchart LR
    M["MAGMA Open API v2<br/>(Status, VAR, VEN, Gempa, Gerakan Tanah)"] --> E["1. ESDM (/peta)<br/>Pantau Peta, CCTV & Prioritas Wilayah"]
    E --> P1["2. Pemda (/peta)<br/>Konfirmasi Diterima & Tindak Lanjut Awal"]
    P1 --> P2["3. Pemda (/penugasan)<br/>Buat Tugas Aman KRB & Pesan WA Resmi"]
    P2 --> R["4. Relawan (/relawan)<br/>Jalankan Tugas & Kirim Laporan Lapangan"]
    R --> V["5. ESDM & Pemda (/dasbor)<br/>Verifikasi Teknis + Kebutuhan & Pantau Waktu"]
    V --> A["6. Admin (/admin)<br/>Kontak, Batas Waktu, Integrasi & Audit Log"]
```

---

### 3.1 Halaman Masuk dan Layar Pemuatan Kepala Tarsius

#### Halaman Masuk (`/masuk`)

Halaman masuk dirancang formal, bersih, dan bebas gangguan visual dengan identitas **KOMPAK** di sisi kiri serta formulir masuk instansi di sisi kanan.

![Halaman Masuk KOMPAK](./docs/guidebook/01-login-kompak.png)

**Elemen Utama:**
1. **Formulir Masuk Instansi:** masukkan email dan kata sandi resmi (dilengkapi opsi tampilkan sandi dan pengingat sesi). Percobaan masuk gagal dibatasi otomatis oleh server (maksimal 10 kali per 15 menit).
2. **Akses Cepat (SIMULASI):** empat kartu peran dengan maskot masing-masing (**ESDM**, **Pemda**, **Relawan**, **Admin**). Klik **Pemda** atau **Relawan** untuk memilih wilayah kerja lintas nusantara.
3. **Peluncur Tur Simulasi Co-Pilot:** tombol **Mulai Panduan** dan **Auto-Demo** untuk mencoba seluruh alur lintas 4 peran secara interaktif hanya di cache browser (0 perubahan database).

#### Layar Pemuatan Progress Bar Kepala Tarsius

Setiap kali berpindah halaman atau memuat data operasional/peta, KOMPAK menampilkan layar pemuatan bertema kapsul putih dengan **kepala maskot tarsius** yang meluncur halus di ujung batang progress gradien KOMPAK.

![Layar Pemuatan Kepala Tarsius KOMPAK](./docs/guidebook/12-loading-tarsius.png)

---

### 3.2 Peta Operasional Nasional (ESDM)

Setelah masuk sebagai **ESDM**, petugas diarahkan ke `/peta` dengan tampilan peta penuh (*full-bleed*) Mapbox GL JS dan panel antrean mengambang di sebelah kanan.

![Peta Operasional Nasional ESDM](./docs/guidebook/02-peta-esdm.png)

**Panduan Penggunaan Kontrol Peta:**
1. **Bilah Kontrol Kiri Atas:**
   - **Zoom (`+` / `-`)** untuk memperbesar/memperkecil peta.
   - **Peta / Satelit:** beralih antara gaya peta topografi *Faded* yang tenang dan citra satelit resolusi tinggi.
   - **Fokus aktif:** memusatkan kamera otomatis ke wilayah terdampak yang sedang aktif.
   - **Indonesia:** mengembalikan tampilan ke seluruh Nusantara (dari Sumatera hingga Maluku dan NTT).
   - **Layar penuh:** memperluas peta memenuhi layar monitor posko.
2. **Ikon Gunung Api Berlevel:** 69 gunung api aktif tampil dengan simbol segitiga berbeda sesuai status PVMBG (**Normal** hijau, **Waspada** kuning berdenyut halus, **Siaga** oranye dengan kepulan asap, **Awas** merah menyala dengan efek letusan).
3. **Panel Mengambang Kanan (dapat dilipat agar peta lebih luas):**
   - **Pemilih Kejadian** (dropdown atas), tombol **Muat Ulang**, tombol **Simulasi Kejadian Nasional** (ikon labu khusus ESDM untuk simulasi cepat 6 gunung lintas pulau), dan tombol **Lipat Panel**.
   - **Filter Ringkas:** `Semua`, `Tinggi` (prioritas tinggi), `Lewat` (melewati batas waktu respons), `V` (ada laporan lapangan terverifikasi), dan `Selesai`.
   - **Tab Antrean & Kejadian:** tab *Antrean* mengurutkan kecamatan paling mendesak lengkap dengan lambang kabupaten/kota, status tahapan, dan bilah batas waktu; tab *Kejadian* merangkum setiap lembar aktif beserta tombol **Fokus**, **CCTV**, dan **Cetak**.

---

### 3.3 Pantauan Visual dan Live CCTV Gunung Api

Petugas dapat mengklik langsung ikon gunung api mana pun di peta, atau menekan tombol **CCTV** pada tab *Kejadian*, untuk membuka panel `VolcanoDrawer` di sisi kanan tanpa tumpang tindih dengan kontrol peta.

![Panel Pantauan Visual dan CCTV Gunung Api](./docs/guidebook/03-peta-cctv.png)

**Informasi yang Ditampilkan:**
1. **Header Gunung Api:** status aktivitas (Normal/Waspada/Siaga/Awas), kode gunung, ketinggian (mdpl), serta lambang provinsi dan nama wilayah administratif.
2. **Pantauan Visual & CCTV Gunung Api:**
   - Pada mode **Snapshot**, menampilkan kamera CCTV yang tersimpan dari MAGMA PVMBG (misalnya 3 stasiun kamera untuk G. Awu) serta tombol **Segarkan**.
   - Pada mode **Live (`DATA_MODE=live`)**, menarik feed langsung dari `GET /api/v2/volcano/visual?volcano_code=KODE` secara aman lewat server proxy (`/api/proxy/media`) dengan cache 2 menit.
   - Bila suatu gunung belum memiliki kamera CCTV aktif, sistem otomatis menampilkan foto visual resmi **VEN** atau **VAR** beserta keterangan sumbernya.
3. **Tautan Cepat Antrean:** tombol **Lihat antrean wilayah terdampak** untuk langsung memfokuskan daftar kecamatan milik gunung tersebut.
4. **Laporan Aktivitas Terakhir (VAR):** kutipan pengamatan visual dan **Rekomendasi Resmi PVMBG** lengkap dengan nomor dan tanggal VAR.

---

### 3.4 Konfirmasi Bertahap Pemda dan Rekomendasi 5 Unsur

Saat masuk sebagai **Pemda** (misalnya *BPBD Kab. Agam*), peta otomatis menyorot wilayah kerjanya saja. Mengklik kartu kecamatan membuka **Panel Detail Kecamatan (`LembarDrawer`)**.

![Panel Konfirmasi Pemda dan Rekomendasi 5 Unsur](./docs/guidebook/04-peta-pemda-drawer.png)

**Alur Konfirmasi Bertahap (4 Tahap Operasional):**
1. **Rekomendasi Terbit:** otomatis tercatat saat kejadian terdeteksi dari MAGMA dan dikirim ke kontak daerah.
2. **Konfirmasi Diterima:** Pemda mengonfirmasi bahwa peringatan telah diterima dan dipahami.
3. **Catat Tindak Lanjut Awal:** Pemda mengisi nama/jabatan **penanggung jawab** dan langkah awal lapangan yang dijalankan. Begitu tahap ini tercatat, penghitung keterlambatan batas waktu berhenti.
4. **Tandai Penanganan Selesai:** Pemda mencatat ringkasan hasil akhir setelah seluruh langkah tuntas.
5. **Laporkan Kendala:** tersedia tombol **Kendala** kapan saja bila terdapat hambatan akses, logistik, atau komunikasi di lapangan agar langsung terlihat di dasbor pemantauan ESDM dan Provinsi.

**Kartu Rekomendasi 5 Unsur (Mileti & Sorensen):**
1. **Bahaya:** jenis bencana dan status resmi.
2. **Panduan Tindakan:** radius larangan resmi, matriks KRB Permen ESDM 15/2011, teks rekomendasi resmi PVMBG apa adanya (**A**), serta lipatan **Usulan Daftar Periksa Tim (B)** yang dipisahkan dan berlabel jelas bukan rekomendasi PVMBG.
3. **Lokasi & Perkiraan Paparan:** proporsi estimasi penduduk di KRB III, II, dan I.
4. **Waktu Berlaku** dan **5. Sumber Resmi** (tautan ke portal MAGMA).
6. **Cetak Ringkasan 1 Halaman:** tombol di bagian bawah drawer menghasilkan lembar ringkasan siap cetak/PDF lengkap dengan kop logo **KOMPAK**.

---

### 3.5 Penugasan Relawan, Cek Zona KRB, dan WhatsApp Resmi

Pada menu **Penugasan** (`/penugasan`), **Pemda Kab/Kota** mengoordinasikan relawan di wilayah kerjanya (sementara **Pemda Provinsi** mengaksesnya dalam mode pantau baca-saja).

![Papan Penugasan Relawan Pemda](./docs/guidebook/05-penugasan-pemda.png)

**Fitur Utama:**
1. **4 Kartu KPI Ringkas:** menampilkan *Kebutuhan Menunggu*, *Tugas Aktif*, *Tawaran Masuk*, dan *Petugas Aktif*.
2. **3 Tab Utama:**
   - **Tugas (Papan Kanban 3 Kolom):** mengelompokkan tugas ke kolom *Dibuka*, *Berjalan*, dan *Selesai & Ditutup* dengan indikator kuota titik petugas, lambang daerah, dan hitungan pesan WhatsApp terkirim.
   - **Petugas:** tabel seluruh relawan wilayah kerja lengkap dengan status bertugas/tersedia dan panel profil (`PetugasDrawer`).
   - **Kebutuhan Lapangan:** daftar laporan relawan yang kebutuhannya sudah diverifikasi Pemda, siap diubah menjadi tugas lapangan dengan satu klik (**Jadikan tugas**).
3. **Tombol `+ Buat tugas` dengan Guardrail Zona KRB:** saat Pemda memilih lokasi titik tugas di peta, server langsung memvalidasi koordinat terhadap radius larangan teks resmi dan zona KRB MAGMA:
   - **Blokir (HTTP 422):** titik di dalam radius larangan atau KRB terlarang ditolak otomatis.
   - **Peringatan:** zona waspada/KRB terbatas memerlukan centang pernyataan sudah membaca larangan.
   - **Aman:** tugas langsung aktif di papan Kanban.
4. **Pesan WhatsApp Resmi Terverifikasi:** dari rincian tugas, Pemda dapat menyusun pesan WhatsApp untuk relawan. Server menyusun teks resmi PVMBG, instruksi tugas aman, larangan zona, dan tautan pelaporan, serta **menolak otomatis** bila ada teks usulan tim (B) yang ikut masuk.

---

### 3.6 Portal Lapangan Relawan dan Pelaporan Kondisi

Relawan mengakses `/relawan` dengan tampilan yang ringkas, fokus pada keselamatan lapangan, dan ramah perangkat bergerak.

![Portal Tugas dan Laporan Relawan](./docs/guidebook/06-relawan-portal.png)

**Alur Kerja Relawan:**
1. **Tab Tugas Saya:**
   - Menampilkan kartu tugas aktif lengkap dengan peta lokasi Mapbox, tombol **Buka peta** (Google Maps), kotak merah **DILARANG MASUK** (radius resmi), kotak kuning **WASPADA**, dan lipatan **Rekomendasi resmi PVMBG**.
   - Relawan dapat menerima tugas, menandai mulai berjalan, mengirim catatan progres lapangan, atau menandai tugas selesai.
2. **Tab Lapor Kondisi (atau tombol `+ Lapor kondisi`):**
   - Relawan dapat mengambil koordinat GPS perangkat atau memilih titik tugas/kecamatan.
   - Mengisi ringkasan kondisi aktual, memilih kategori kebutuhan warga (*Masker*, *Air bersih*, *Info ke warga*, *Pantau alur sungai*, dan lainnya), menentukan urgensi (*Rendah*, *Sedang*, *Mendesak*), serta melampirkan foto lapangan (JPEG/PNG maksimal 5 MB, wajib centang persetujuan; metadata EXIF dibersihkan otomatis di server).
3. **Tab Riwayat Laporan:** memantau secara transparan status pemeriksaan setiap laporan pada dua jalur sekaligus (**Pemeriksaan Teknis ESDM** dan **Pemeriksaan Kebutuhan Pemda**).

---

### 3.7 Dasbor Progres Wilayah dan Verifikasi Dua Jalur

Menu **Dasbor** (`/dasbor`) digunakan oleh **ESDM** (skala nasional) dan **Pemda** (skala Provinsi atau Kab/Kota) untuk memantau kinerja respons dan memeriksa laporan relawan.

#### Tab 1: Progres Wilayah

![Dasbor Progres Wilayah KOMPAK](./docs/guidebook/07-dasbor-waktu.png)

Menampilkan empat kartu KPI utama (*Tepat Waktu*, *Melewati Batas*, *Dieskalasi*, *Tanpa Kontak*), panel **Kecepatan Respon** (rata-rata waktu hingga diterima, ditindaklanjuti, dan selesai), **Sebaran Status**, **Peringkat Respon** daerah tercepat/terlambat, serta tabel rincian per kabupaten/kota yang dapat disaring.

#### Tab 2: Verifikasi Laporan

![Dasbor Verifikasi Laporan Lapangan](./docs/guidebook/08-dasbor-verifikasi.png)

Menyajikan alur kerja visual tiga tahap (*1. Laporan Masuk → 2. Periksa → 3. Terverifikasi*) beserta kartu laporan per kecamatan:
- **ESDM** menilai jalur **Pemeriksaan Teknis** (*Setujui*, *Evaluasi PVMBG*, atau *Tolak* dengan catatan). Begitu disetujui, indikator terverifikasi (`V`) langsung aktif di Peta Operasional.
- **Pemda** menilai jalur **Pemeriksaan Kebutuhan** (*Setujui* atau *Tolak*). Kebutuhan yang disetujui otomatis masuk ke tab *Kebutuhan Lapangan* di `/penugasan`.

---

### 3.8 Panel Administrasi, Integrasi MAGMA, dan Jejak Audit

Menu **Admin** (`/admin`) terbagi dalam 5 tab khusus pengelolaan tata kelola sistem:

#### Tab Integrasi Data MAGMA (`/admin?tab=integrasi`)

![Panel Admin Integrasi Data MAGMA](./docs/guidebook/09-admin-integrasi.png)

Menampilkan diagram visual alur data dari **MAGMA Indonesia** (CAP, Letusan/Gempa/Gerakan Tanah, Status Gunung Api, VAR/Rilis Pers, dan Batas BPS) menuju **Basis Data KOMPAK** (PostgreSQL + PostGIS), status pemakaian kuota harian terhadap batas aman `4.500` permintaan/hari, isi basis data, serta jejak data mentah (`magma_raw` ber-hash SHA-256).

#### Tab Kontak Daerah (`/admin?tab=kontak`)

![Panel Admin Kontak Daerah](./docs/guidebook/09b-admin-kontak.png)

Mengelola daftar kontak penerima rekomendasi dan tujuan eskalasi per provinsi/kabupaten lengkap dengan lambang daerah resmi, jenis bahaya yang ditangani, serta pengaman agar kontak yang masih menjadi tujuan eskalasi tidak dapat dinonaktifkan sembarangan. Tersedia pula tab **Wilayah & WA** (cakupan kerja akun & nomor WA relawan) dan tab **Eskalasi** (pengaturan batas waktu respons umum maupun khusus per kabupaten).

#### Tab Jejak Audit (`/admin?tab=audit`)

![Panel Admin Jejak Audit Append-Only](./docs/guidebook/10-admin-audit.png)

Menampilkan seluruh rekaman aksi manusia maupun sistem secara kronologis terbaru di atas, dapat disaring menurut aksi, peran, dan kata kunci, serta diekspor ke **CSV** (aman dari formula injection spreadsheet). Tabel `audit_logs` dijaga oleh trigger database agar bersifat **append-only** (penolakan `UPDATE` dan `DELETE`).

---

## 4. Panduan Mode Simulasi Co-Pilot (0 Perubahan Database)

Untuk keperluan demonstrasi juri, pelatihan petugas, atau orientasi pengguna baru tanpa mengotori database operasional, KOMPAK dilengkapi **Mode Simulasi Co-Pilot Bermaskot Tarsius**.

![Mode Simulasi Co-Pilot di Peta Operasional](./docs/guidebook/11-copilot-tour.png)

### 4.1 Jaminan Keamanan Database Dua Lapis

1. **Lapis Browser (`sessionStorage` + Fetch Interceptor):** selama Mode Co-Pilot aktif, seluruh permintaan pengubah data (`POST`, `PATCH`, `PUT`, `DELETE`) dicegat di browser dan disimpan hanya di `sessionStorage`, lalu digabungkan secara otomatis saat halaman membaca data (`GET`).
2. **Lapis Server (`X-Siaga-Sandbox: 1`):** server memblokir setiap permintaan mutasi yang membawa header sandbox dengan HTTP `409`, serta melewati penulisan `audit_logs` saat perpindahan sesi peran demo. Begitu tombol **Keluar & Reset Cache** diklik, `sessionStorage` dibersihkan dan database PostgreSQL terbukti **0 baris berubah**.

### 4.2 Cara Menjalankan dan Mode Tempo

- **Pemicu:** klik **Mulai Panduan** atau **Auto-Demo** di `/masuk`, atau klik tombol **Tur Co-Pilot** di kanan atas navbar dari halaman mana pun.
- **Mode Pandu (Manual):** klik tombol aksi oranye pada kartu maskot (atau klik tombol asli di layar), lalu tekan **Langkah Berikutnya** sesuai kecepatan presentasi Anda.
- **Mode Auto-Demo:** berjalan otomatis dengan tempo nyaman — **4 detik** jeda baca sebelum aksi dijalankan dan **10 detik** jeda peninjauan hasil per langkah (dilengkapi penghitung mundur `Jeda Auto (10 dtk)` dan tombol jeda kapan saja).
- **Kontrol Tambahan:** daftar lompat cepat 10 langkah, tombol pindah posisi kiri/kanan agar tidak menutupi drawer, dan tombol perkecil menjadi pil ringkas.

### 4.3 Daftar 10 Langkah Alur Co-Pilot Lintas 4 Peran

| No | Babak | Peran & Maskot | Halaman | Aksi Virtual (Cache Browser) |
|:---:|---|---|---|---|
| **1** | Babak 1: Deteksi ESDM | ESDM | `/peta` | Menyimulasikan kenaikan status **G. Marapi (Level III Siaga)** sehingga 3 kecamatan langsung masuk antrean prioritas. |
| **2** | Babak 1: Pantauan Visual | ESDM | `/peta` | Membuka panel **VolcanoDrawer** untuk meninjau kamera CCTV dan laporan visual VAR resmi MAGMA. |
| **3** | Babak 2: Respons Pemda | Pemda Agam | `/peta` | Beralih peran ke BPBD Kab. Agam, membuka Sungai Pua, dan mencatat konfirmasi diterima serta tindak lanjut awal. |
| **4** | Babak 2: Penugasan Relawan | Pemda Agam | `/penugasan` | Membuat tugas lapangan zona aman **KRB I** Sungai Pua dan menugaskan relawan **Rizky Pratama**. |
| **5** | Babak 2: Distribusi Instruksi | Pemda Agam | `/penugasan` | Menyusun dan membuka pratinjau **pesan WhatsApp resmi** tanpa mengirim WA sungguhan. |
| **6** | Babak 3: Aksi Relawan | Relawan Agam | `/relawan` | Beralih ke Rizky Pratama, menerima tugas baru, dan mengubah status penugasan menjadi **Berjalan**. |
| **7** | Babak 3: Laporan Lapangan | Relawan Agam | `/relawan` | Mengirim laporan kondisi hujan abu tipis dan kebutuhan masker (urgensi Mendesak) ke antrean verifikasi. |
| **8** | Babak 4: Verifikasi Silang | ESDM | `/dasbor?tab=verifikasi` | Menyetujui **verifikasi teknis** atas laporan Sungai Pua sehingga indikator `V` menyala di peta. |
| **9** | Babak 4: Evaluasi Kinerja | ESDM | `/dasbor` | Menampilkan dampak langsung konfirmasi daerah pada ringkasan **Progres Wilayah** dan kecepatan respons. |
| **10** | Babak 5: Tata Kelola & Audit | Admin | `/admin?tab=audit` | Menampilkan seluruh rantai aksi simulasi di tabel **Jejak Audit** (hanya di cache), siap direset kembali bersih. |

---

## 5. Arsitektur Teknis, Pipeline Data, dan MAGMA Open API v2

### 5.1 Arsitektur Alur Data Sistem

```mermaid
flowchart LR
    subgraph MAGMA["Sumber Data Resmi"]
        V2["MAGMA Open API v2<br/>(Token Stakeholder)"]
        PUB["MAGMA Public API<br/>(CAP Feed, My-Location, WMS)"]
        SNAP["Snapshot Resmi<br/>(Mode Snapshot Bawaan)"]
    end

    subgraph SERVER["Server Next.js 16 (App Router)"]
        CLIENT["MAGMA Client<br/>(Login <= 1x/jam, Kuota, Circuit Breaker)"]
        WORKER["Pipeline Worker<br/>(CAP 60d, Terbaru 5m, Status 15m, VAR 60m)"]
        ENGINE["Change Detector, Ekstraktor A/B,<br/>Skor R/L/V & Sapuan Eskalasi"]
        SSE["Server-Sent Events (/api/stream)<br/>& Media Proxy Aman"]
    end

    subgraph DATA["PostgreSQL 16 + PostGIS"]
        TBL_M["18 Tabel Data MAGMA<br/>& Provenance SHA-256"]
        TBL_O["12 Tabel Operasional,<br/>Penugasan & Audit Append-Only"]
    end

    subgraph CLIENT_UI["Antarmuka Browser"]
        UI["Peta Mapbox GL JS, Dasbor,<br/>Penugasan, Relawan, Admin & Co-Pilot"]
    end

    V2 --> CLIENT --> WORKER --> TBL_M
    PUB --> WORKER
    SNAP --> TBL_M
    TBL_M --> ENGINE --> TBL_O
    TBL_O --> SSE --> UI
```

### 5.2 Integrasi Endpoint MAGMA Open API v2 dan Perlindungan Kuota

Seluruh pemanggilan ke MAGMA dilakukan **hanya dari server** (kredensial dan token tidak pernah dikirim ke browser).

| Endpoint MAGMA | Fungsi di KOMPAK | Jadwal Polling (Mode Live) | Penyimpanan |
|---|---|---|---|
| `POST /api/login/stakeholder` | Mengambil token akses `/api/v2/**` | Hanya saat kosong/kedaluwarsa (maks. **1x/jam** atomik) | `api_credentials` |
| `GET /api/public/cap/feed` | Deteksi cepat peringatan VEN/VONA baru | Setiap **60 detik** (tanpa memakan kuota v2) | `alert_events`, `kv_cache` |
| `GET /api/v2/volcano/list` | Status terkini 69 gunung api dan perubahan tingkat | Setiap **15 menit** | `volcanoes`, `volcano_status_history` |
| `GET /api/v2/volcano/var` | Teks rekomendasi resmi (**A**), nomor, dan visual VAR | Setiap **60 menit** (dan segera saat tingkat berubah) | `var_reports` |
| `GET /api/v2/volcano/ven?page=1` | Informasi letusan (VEN) terbaru | Setiap **5 menit** (atau segera dipicu CAP) | `vens` |
| `GET /api/v2/volcano/vona?page=1` | Konteks notifikasi penerbangan (VONA) | Setiap **5 menit** | `vonas` |
| `GET /api/v2/ground-movement?page=1` | Rekomendasi teknis gerakan tanah | Setiap **5 menit** | `ground_movements` |
| `GET /api/v2/earthquake-tsunami?page=1` | Kajian gempa bumi dan potensi tsunami | Setiap **5 menit** | `quake_studies` |
| `GET /api/v2/volcano/visual` | Kamera CCTV dan foto visual resmi gunung api | Setiap **60 menit** + *on-demand* cache 2 menit | `visuals` |
| `GET /api/v2/volcano/helicorder` | Grafik seismik gunung api | Setiap **60 menit** | `helicorders` |
| `GET /api/v2/press-release` | Siaran pers resmi PVMBG | Setiap **60 menit** | `press_releases` |
| `GET /api/public/geohazard/my-location` | Cek kelas zona KRB per titik koordinat | Sesuai kebutuhan (pembulatan 4 desimal, cache 7 hari) | `mylocation_cache`, `zone_samples` |
| `GET /api/public/geohazard/map-layer/wms` | Lapisan peta zona KRB | Lewat proxy tervalidasi `/api/proxy/wms` | — |

**Perlindungan Kuota Server (`src/lib/magma/client.ts`):**
- Batas per menit lokal: **40 permintaan/menit** (di bawah batas resmi 60/menit).
- Batas harian lokal: **4.500 permintaan/hari** (di bawah batas resmi 5.000/hari).
- **Pemutus Sirkuit (*Circuit Breaker*):** otomatis menunda permintaan dan menghormati header `Retry-After` saat menerima HTTP `429` atau `5xx` berulang.
- **Mode Snapshot (`DATA_MODE=snapshot`, bawaan):** membaca `data/snapshot/magma_snapshot.json` (69 gunung api, 69 VAR, 15 VEN, 15 VONA, 15 kajian gempa, 15 gerakan tanah, 30 visual CCTV, 20 helicorder, 10 siaran pers) tanpa memanggil API eksternal.

### 5.3 Ringkasan Basis Data (PostgreSQL 16 + PostGIS)

- **18 Tabel Data MAGMA & Referensi:** `api_credentials`, `sync_state`, `volcanoes`, `volcano_status_history`, `var_reports`, `vens`, `vonas`, `press_releases`, `quake_studies`, `ground_movements`, `visuals`, `helicorders`, `kv_cache`, `mylocation_cache`, `magma_raw`, `alert_events`, `admin_areas` (34 provinsi, 514 kab/kota, 7.061 kecamatan kode BPS), dan `zone_samples`.
- **12 Tabel Operasional & Audit:** `ops_users`, `wilayah_kerja`, `wilayah_paparan`, `lembar_rekomendasi`, `kontak_daerah`, `pengaturan_tau`, `pengiriman_konfirmasi`, `laporan_lapangan`, `tugas_relawan`, `penugasan`, `pesan_wa`, `skor_snapshot`, serta `audit_logs` (*append-only* dengan trigger).

---

## 6. Metodologi Prioritas, Guardrail Keselamatan, dan Keamanan

### 6.1 Model Skor Prioritas Tindak Lanjut (R, L, V)

Skor prioritas KOMPAK dirancang untuk mengurutkan **perhatian tindak lanjut operasional**, bukan sebagai model probabilitas risiko bencana:

```text
X = Sigma(P_k * s_k)                          [Paparan penduduk berbobot kelas zona]
R = Pintu * norm_tetap(ln(1 + X))             [Skala 0 sampai 1 dengan jangkar tetap]
L = min(1, (sekarang - waktu_terbit) / batas_waktu)   [0 bila tindak lanjut awal sudah tercatat]
V = Penanda laporan lapangan terverifikasi    [Tampil sebagai lencana, tidak mengubah nilai R]
```

- **Urutan Antrean:** diurutkan dari tingkat prioritas tertinggi (**Tinggi** bila `R >= 0,60`, **Sedang** bila `R >= 0,45`, **Rendah** selainnya), lalu menurut keterlambatan `L` terbesar di dalam masing-masing tingkat.
- **Jangkar Tetap (`1.000` hingga `100.000` jiwa berbobot):** menjamin urutan tidak berbalik (*rank reversal*) saat wilayah baru masuk atau keluar daftar.
- **Penanda `V` terpisah dari `R`:** mencegah daerah yang kebetulan memiliki lebih banyak relawan aktif tampak lebih berbahaya daripada daerah terisolasi.
- **Pengingat & Eskalasi Otomatis (dicek setiap 60 detik):** mengirim pengingat saat `L >= 0,25` (prioritas Tinggi) atau `L >= 0,50` (lainnya), dan meneruskan eskalasi ke kontak jenjang di atasnya saat `L >= 1,0` bila tindak lanjut awal belum tercatat.

### 6.2 Pemisahan Teks Resmi (A) dan Usulan Tim (B)

| Jenis | Sumber | Aturan Keras |
|---|---|---|
| **A. Rekomendasi Resmi** | Teks PVMBG dari MAGMA dan matriks KRB Permen ESDM 15/2011 | Disalin **apa adanya**, boleh tampil di kartu, ringkasan cetak, dan pesan WhatsApp. |
| **B. Usulan Daftar Periksa Tim** | Ekstraktor berbasis aturan deterministik (**tanpa AI generatif**) | Wajib menunjuk klausa pemicu di A, dilarang menambah angka/radius baru, hanya tampil di kartu berlabel *"Usulan tim, bukan rekomendasi PVMBG"*, dan **diblokir server** agar tidak pernah masuk pesan WhatsApp. |

### 6.3 Guardrail Keselamatan Zona KRB untuk Tugas Relawan

| Tingkat Keputusan | Kondisi Pemicu | Perilaku Sistem |
|---|---|---|
| **Blokir** | Koordinat di dalam radius larangan teks resmi; status Awas di KRB mana pun; status Siaga di KRB III; atau KRB III bila dilarang teks resmi | Server menolak penyimpanan (**HTTP 422**) dan mencatat kejadian ke jejak audit. |
| **Peringatan** | Status Siaga di KRB I/II; status Waspada di KRB III; atau zona tidak diketahui tanpa radius | Pemda wajib mencentang persetujuan telah membaca larangan resmi sebelum menyimpan. |
| **Aman** | Di luar seluruh batas larangan di atas | Tugas dapat dibuat; imbauan aliran sungai/lahar tetap tampil sebagai pengingat. |

### 6.4 Ringkasan Kontrol Keamanan

- **Autentikasi & Sesi:** hash kata sandi `scrypt` + salt; cookie sesi bertanda tangan `HMAC-SHA256` (`HttpOnly`, `SameSite=Lax`, `Secure` pada HTTPS); pembatasan login gagal 10x/15 menit.
- **Otorisasi & CSRF:** setiap endpoint memeriksa peran dan cakupan `wilayah_kerja` lewat `requireApi()`; semua permintaan mutasi wajib *same-origin* (HTTP `403` untuk origin asing).
- **Keamanan Berkas Foto Relawan:** validasi *magic bytes* JPEG/PNG (maksimal 5 MB), penghapusan metadata EXIF (termasuk GPS dan informasi perangkat), penamaan acak UUID di luar folder `public/`, dan penyajian berizin lewat `/api/laporan/[id]/foto`.
- **Integritas & Privasi:** proteksi *formula injection* pada ekspor CSV audit, penyamaran nomor telepon di log audit, proxy media hanya mengizinkan HTTPS ke domain resmi MAGMA/PVMBG, serta header keamanan HTTP (`nosniff`, `SAMEORIGIN`, `Permissions-Policy`).

---

## 7. Instalasi, Konfigurasi, Pengujian, dan Pemecahan Masalah

### 7.1 Prasyarat Sistem

- **Node.js** versi `22+` dan `npm`
- **Docker Desktop** (untuk PostgreSQL 16 + PostGIS)
- Token **Mapbox GL JS** (`NEXT_PUBLIC_MAPBOX_TOKEN`) untuk peta interaktif
- *(Opsional untuk mode live)* Kredensial stakeholder MAGMA Open API v2 (`MAGMA_APP_ID`, `MAGMA_SECRET_KEY`)

### 7.2 Konfigurasi Variabel Lingkungan (`kamasi/.env.local`)

Salin dari `kamasi/.env.example` dan sesuaikan nilai berikut (jangan pernah meng-commit `.env.local` ke Git):

| Variabel | Nilai Bawaan / Contoh | Keterangan |
|---|---|---|
| `DATABASE_URL` | `postgresql://kamasi:...@localhost:5433/kamasi` | Koneksi PostgreSQL 16 + PostGIS |
| `DATA_MODE` | `snapshot` atau `live` | `snapshot` memakai data resmi lokal; `live` mengaktifkan polling & CCTV langsung MAGMA |
| `MAGMA_APP_ID` | *(kosong di mode snapshot)* | ID aplikasi stakeholder MAGMA (hanya dibaca server) |
| `MAGMA_SECRET_KEY` | *(kosong di mode snapshot)* | Kunci rahasia stakeholder MAGMA (hanya dibaca server) |
| `NEXT_PUBLIC_MAPBOX_TOKEN` | `pk.ey...` | Token publik Mapbox untuk peta SIGAP dan satelit |
| `AUTH_SECRET` | *(string acak panjang)* | Kunci penandatangan cookie sesi HMAC-SHA256 (wajib diganti di produksi) |
| `PHONE_PEPPER` | *(string acak panjang)* | Pepper penyamaran nomor telepon |
| `DEMO_QUICK_LOGIN` | `true` (demo) / `false` (produksi) | Mengaktifkan atau mematikan tombol Akses Cepat & Tur Co-Pilot |
| `COOKIE_SECURE` | `false` (lokal) / `true` (HTTPS) | Flag `Secure` untuk cookie sesi |

### 7.3 Menjalankan Aplikasi

#### Opsi A: Pengembangan Lokal + Database Docker (Direkomendasikan)

```powershell
# 1. Jalankan PostgreSQL 16 + PostGIS lewat Docker
cd "d:\STIS SEM 6\LOMBA ESDM\kamasi"
docker compose up -d postgres

# 2. Pasang dependensi (cukup sekali atau setelah pull package.json baru)
npm install

# 3. Jalankan server pengembangan (otomatis membuat skema & seed data nasional)
npm run dev
```

Buka browser di `http://localhost:3000`.

#### Opsi B: Menjalankan Penuh dengan Docker Compose

```powershell
cd "d:\STIS SEM 6\LOMBA ESDM\kamasi"
docker compose up -d --build
```

### 7.4 Menjalankan Pengujian dan Verifikasi

```powershell
cd "d:\STIS SEM 6\LOMBA ESDM\kamasi"

# Pemeriksaan tipe TypeScript
npx tsc --noEmit

# Pemeriksaan kualitas kode (ESLint)
npm run lint

# Uji unit (45 kasus uji: prioritas, ekstraktor aturan B, pipeline, uji mundur statistik)
npm test

# Uji ujung-ke-ujung (41 langkah: autentikasi, peran, cakupan wilayah, guardrail zona, audit)
# Pastikan server berjalan di http://localhost:3000 terlebih dahulu
npm run test:e2e
```

### 7.5 Pemecahan Masalah Umum (Troubleshooting)

| Gejala | Penyebab Umum | Solusi Cepat |
|---|---|---|
| `role "kamasi" does not exist` atau gagal koneksi DB | Kontainer PostgreSQL Docker belum menyala atau bentrok dengan Postgres lokal di port `5432` | Jalankan `docker compose up -d postgres` dan pastikan `DATABASE_URL` mengarah ke port `5433`. |
| Peta Mapbox kosong atau gagal memuat ubin | `NEXT_PUBLIC_MAPBOX_TOKEN` belum diisi atau server belum di-restart setelah mengedit `.env.local` | Periksa token di `kamasi/.env.local` lalu restart `npm run dev`. |
| CCTV menampilkan keterangan *"Aktifkan DATA_MODE=live"* | Gunung yang dibuka belum memiliki gambar CCTV di snapshot lokal (baru 12 gunung tersedia di snapshot) | Gunakan `DATA_MODE=live` beserta `MAGMA_APP_ID` dan `MAGMA_SECRET_KEY`, lalu restart server; atau lihat foto visual resmi VAR sebagai rujukan. |
| Mode Simulasi Co-Pilot masih aktif setelah reload | State sandbox memang disimpan di `sessionStorage` agar tahan perpindahan halaman | Klik tombol **Keluar & Reset Cache** pada banner biru paling atas (atau tutup tab browser). |
| Port `3000` sudah dipakai proses lain | Server Next.js sebelumnya masih berjalan di latar belakang | Hentikan proses lama atau buka URL port alternatif yang ditampilkan terminal. |

---

<div align="center">
  <img src="./docs/guidebook/assets/kepala-tarsius.png" alt="Kepala Maskot Tarsius KOMPAK" width="84" /><br />
  <strong>KOMPAK — Koordinasi Operasional Mitigasi dan Penanganan Aksi Kebencanaan</strong><br />
  <sub>Sumber data kebencanaan: MAGMA Indonesia, PVMBG (Badan Geologi, Kementerian ESDM)</sub>
</div>
