# Metodologi SIAGA OPS

SIAGA OPS mengurutkan dan melacak **tindak lanjut** rekomendasi resmi PVMBG. Sistem ini tidak menilai risiko, tidak menerbitkan status, dan tidak memerintah. Dokumen ini menjelaskan cara kerja tiap angka di layar, cara mengujinya, dan hasilnya apa adanya, termasuk yang belum berhasil.

> Label di layar: **NYATA** (data MAGMA/sumber resmi), **ESTIMASI** (diturunkan tim dari data publik), **SIMULASI** (dibuat tim untuk demo). Semua konstanta yang ditulis "konvensi tim" bukan angka resmi dan diuji sensitivitasnya.

Kode rujukan: [`src/lib/siagaops/score.ts`](../src/lib/siagaops/score.ts), [`extractor.ts`](../src/lib/siagaops/extractor.ts), [`matrix.ts`](../src/lib/siagaops/matrix.ts), [`src/lib/ops/`](../src/lib/ops/), [`src/lib/eval/`](../src/lib/eval/).

---

## 1. Dari rekomendasi resmi ke lembar (T0)

| Langkah | Yang terjadi | Kode |
|---|---|---|
| Ambil | Worker memanggil API MAGMA (status 15 mnt, VEN/VONA/gempa/gerakan tanah 5 mnt, VAR 60 mnt, CAP 60 dtk) | `lib/pipeline/jobs.ts` |
| Deteksi | Perubahan tingkat gunung api, VEN baru, atau rekomendasi gerakan tanah baru menjadi **kejadian**. Riwayat lama tidak ikut: VEN > 48 jam, kajian gempa > 7 hari, gerakan tanah > 14 hari (batas tim, SIMULASI) | `lib/pipeline/changeDetector.ts` |
| Lembar | Satu kejadian → satu **lembar**: teks resmi (A) disalin apa adanya beserta nomor dan waktu; **T0** = waktu lembar terbentuk | idem |
| Teruskan | Lembar dikirim ke **kontak daerah** yang terdaftar untuk wilayah dan jenis bahaya itu | `lib/ops/escalation.ts` |
| Konfirmasi | Pemda menekan T1 (diterima), T2 (ditindaklanjuti, wajib penanggung jawab), T3 (selesai), atau mencatat kendala | `api/konfirmasi/[id]` |
| Pengingat & eskalasi | Selama T2 belum ada: **pengingat** saat L ≥ 0,25 (tingkat Tinggi) atau L ≥ 0,5 (lainnya), sekali per pengiriman; **eskalasi** ke kontak jenjang di atasnya saat L ≥ 1 (τ lewat). Dicek tiap 60 detik, tercatat di jejak audit sebagai aksi sistem | `lib/ops/escalation.ts` |

T0–T3 dan τ **bukan** bagian Permen ESDM 15/2011 atau 11/2016. Keduanya kerangka operasional usulan tim untuk mengukur asas *cepat* dan *koordinatif*. Nilai τ di demo berlabel SIMULASI (Gunung api 1 jam, Gerakan tanah 2 jam, Gempa 1 jam; Tanah Datar 30 menit atas arahan Pemda) dan dapat diubah Admin.

## 2. Dua jenis rekomendasi: A dan B

| | Isi | Dasar |
|---|---|---|
| **A. Rekomendasi resmi** | Teks PVMBG apa adanya + baris matriks tingkat × KRB Permen ESDM 15/2011 (Lampiran I bagian III.A.5) | MAGMA, Permen 15/2011 |
| **B. Usulan tim** | Daftar periksa operasional untuk menjalankan A. Berlabel "Usulan tim, bukan rekomendasi PVMBG" | Aturan tetap, **tanpa AI** |

Aturan pembentukan B (dicek otomatis, lihat §5.3):

1. **Pemicu eksplisit.** Butir B hanya mengutip istilah yang ada di A, atau di baris matriks untuk tingkat yang berlaku.
2. **Tanpa angka baru.** Radius disalin persis dari A. B tidak membuat ambang atau batas waktu sendiri.
3. **Tanpa kewajiban baru.** Setiap butir diawali kata kerja daftar periksa: *Periksa, Pastikan, Teruskan, Catat, Lakukan konfirmasi*. "Siap mengungsi" hanya muncul bila A menyebutnya, atau tingkat Siaga/Awas (matriks).
4. **Hanya di kartu.** B tidak pernah ikut pesan WhatsApp. Server menolak pesan yang memuat teks B.
5. **Kartu lima unsur** (Mileti & Sorensen, 1990): bahaya, panduan tindakan, lokasi, waktu berlaku, sumber resmi.

Tambahan gunung api: bila A memuat larangan radius/kawah/lahar, B wajib menyebut **pendaki, jalur pendakian/wisata, dan lembah sungai berhulu di puncak**. Setiap butir menyimpan `dasar`: teks resmi, matriks Permen, atau aturan gunung api.

## 3. Skor prioritas tindak lanjut (R, L, V)

```
R = Pintu × norm_tetap( ln(1 + X) )        X = Σ_k  P_k × s_k
L = min(1, (sekarang − T0) / τ)            bila belum ada T2; selain itu 0
V = ada laporan relawan terverifikasi      (penanda, bukan bagian rumus)
Antrean: tingkat R (Tinggi → Sedang → Rendah), lalu L terbesar di dalam tiap tingkat
```

| Komponen | Nilai di sistem | Dasar |
|---|---|---|
| **Pintu** | 1 bila ada rekomendasi aktif (gunung api Waspada/Siaga/Awas, atau rekomendasi gerakan tanah/kajian gempa); selain itu wilayah tidak masuk antrean | Permen ESDM 15/2011 |
| **s_k gunung api** | KRB III = 1 · KRB II = 0,67 · KRB I = 0,33 | Kelas dari Permen ESDM 11/2016; angka = konvensi tim |
| **s_k gempa & gerakan tanah** | Tinggi 1 · Menengah 0,67 · Rendah 0,33; bila kelas belum ada dipakai **Menengah** (asumsi berlabel) | Konvensi tim |
| **P_k** | Penduduk per kecamatan per kelas zona | **ESTIMASI** (lihat §6) |
| **norm_tetap** | Jangkar tetap: X = 1.000 → 0, X = 100.000 → 1 (skala log) | Tidak memakai min–max antar wilayah, jadi urutan tidak berbalik saat daftar wilayah berubah |
| **Ambang tingkat** | R ≥ 0,60 Tinggi · R ≥ 0,45 Sedang · lainnya Rendah | Konvensi tim |
| **L** | Dipakai untuk pengingat, eskalasi, dan urutan di dalam tingkat | τ dari `pengaturan_tau` (aturan kabupaten mengalahkan aturan umum) |
| **V** | Tidak menaikkan R, agar wilayah dengan banyak relawan tidak tampak lebih berbahaya | Desain |

Sifat yang dijaga: X **monoton** (menambah penduduk di zona mana pun tidak pernah menurunkan R), dan tidak ada bobot tebakan antar kriteria.

### Uji sensitivitas (data demo saat ini, 13 butir antrean)

Kendall τ-b antara urutan dasar dan urutan dengan parameter lain, serta jumlah butir yang pindah tingkat. Dihitung ulang setiap kali dasbor ESDM dibuka (`/api/peta` → `sensitivity`).

| Variasi | Nilai | Kendall τ-b urutan | Pindah tingkat |
|---|---|---|---|
| Skala s_k | 1 / 0,5 / 0,25 | 0,97 | 4 dari 13 |
| Skala s_k | 1 / 0,8 / 0,6 | 0,94 | 4 dari 13 |
| Jangkar | 500 – 50.000 | 1,00 | 7 dari 13 |
| Jangkar | 2.000 – 200.000 | 1,00 | 6 dari 13 |
| Ambang | 0,65 / 0,50 | 1,00 | 4 dari 13 |
| Ambang | 0,55 / 0,40 | 1,00 | 2 dari 13 |

**Bacaan:** urutan relatif stabil, tetapi **batas tingkat** (Tinggi/Sedang/Rendah) peka terhadap jangkar. Karena itu jangkar dan ambang harus ditetapkan bersama ESDM/pemda sebelum dipakai sungguhan, bukan diambil dari demo ini.

## 4. Guardrail zona untuk tugas relawan

Saat Pemda membuat tugas, titik tugas dicek terhadap teks A dan zona KRB (`lib/ops/zona.ts`):

| Tingkat | Kondisi |
|---|---|
| **Blokir** (tidak bisa disimpan) | Di dalam radius larangan teks A; Awas di KRB mana pun; Siaga di KRB III; KRB III bila A melarangnya |
| **Peringatan** (wajib dicentang "sudah membaca") | Siaga di KRB I/II; Waspada di KRB III; zona tidak diketahui dan A tanpa radius |
| **Aman** | Selain itu. Imbauan lembah/sungai di A tetap ditampilkan sebagai pengingat |

Zona dari cadangan per kecamatan ditandai "± KRB" (perkiraan). Pesan WhatsApp penugasan dibuat server: teks A + tugas aman + larangan zona + tautan lapor, tanpa B.

## 5. Pengukuran keefektifan (M1–M6)

| # | Yang diukur | Status | Hasil singkat |
|---|---|---|---|
| M1 | Akurasi prioritas (uji mundur) | **Dijalankan** | Skor SIAGA **belum** mengalahkan "penduduk saja" (§5.1) |
| M2 | Ketepatan pemetaan wilayah | Belum | — |
| M3 | Ekstraksi rekomendasi & aturan B | **Sebagian** | Aturan B: 7/7 lulus pada 107 teks nyata; set uji emas siap dilabeli tim (§5.3) |
| M4 | Latensi pipeline | Belum diukur sebagai statistik | Jadwal polling tercatat di §1 |
| M5 | Jeda struktural yang dapat dipangkas | Belum | — |
| M6 | Baseline jeda MAGMA | **Siap, belum ada sampel** | §5.4 |

### 5.1 M1 — Uji mundur Gempa Flores, 15 Agustus 2026

**Rancangan (ditetapkan sebelum melihat hasil, tidak diubah sesudahnya):**

- Kejadian: USGS us6000tkt2, Mww 7,8; episentrum −8,336 / 121,345; kedalaman 10 km.
- Satuan: kabupaten terdampak (n = 7).
- Kebenaran dasar: **jumlah rumah rusak** (bukan pengungsi). Utama: penguncian data BNPB per **24 Agustus 2026** (via ANTARA, 27 Agt). Pembanding: versi **22 Agustus** (masih verifikasi).
- Skor SIAGA: X = penduduk SP2020 × s(kelas guncangan); kelas dari MMI USGS PAGER di ibu kota kabupaten (≥ 7 Tinggi, ≥ 6 Menengah, lainnya Rendah). Tiga ibu kota tidak tercantum di PAGER (Borong, Bajawa, Mbay), jadi kelas tiga kabupaten itu dihitung sebagai rentang Menengah–Tinggi (8 kombinasi).
- Pembanding: penduduk saja, jarak ke episentrum (makin dekat makin didahulukan), InaRISK.
- Uji: Kendall τ-b dan **uji permutasi eksak** (7! = 5.040 urutan).

**Data (BNPB 24 Agt, urut kerusakan):**

| # | Kabupaten | Rusak berat | Rusak sedang | Rusak ringan | Total | Penduduk SP2020 | MMI ibu kota |
|---|---|---|---|---|---|---|---|
| 1 | Manggarai Timur | 6.833 | 4.996 | 6.973 | 18.802 | 275.603 | — |
| 2 | Manggarai | 6.360 | 5.196 | 5.552 | 17.108 | 312.855 | 7,6 |
| 3 | Manggarai Barat | 3.732 | 2.014 | 5.067 | 10.813 | 256.317 | 4,9 |
| 4 | Nagekeo | 3.218 | 1.598 | 4.828 | 9.644 | 159.732 | — |
| 5 | Ngada | 2.256 | 2.116 | 5.190 | 9.562 | 165.254 | — |
| 6 | Ende | 1.208 | 1.725 | 4.547 | 7.480 | 270.763 | 7,0 |
| 7 | Sikka | 990 | 892 | 2.621 | 4.503 | 321.953 | 7,1 |

**Hasil (Kendall τ-b; p = peluang urutan acak menyamai atau melampaui):**

| Kebenaran dasar | Ukuran | Skor SIAGA τ (rentang) · p | Penduduk saja τ · p | Jarak τ · p | Putusan |
|---|---|---|---|---|---|
| BNPB 24 Agt | Total rusak | −0,33 (−0,33 s.d. −0,14) · 0,88 | −0,05 · 0,61 | −0,14 · 0,72 | Tidak unggul |
| BNPB 24 Agt | Rusak berat | −0,33 (−0,33 s.d. −0,14) · 0,88 | −0,05 · 0,61 | −0,14 · 0,72 | Tidak unggul |
| BNPB 22 Agt | Total rusak | −0,43 (−0,52 s.d. −0,33) · 0,93 | −0,14 · 0,72 | −0,05 · 0,61 | Tidak unggul |
| BNPB 22 Agt | Rusak berat | −0,14 (−0,24 s.d. −0,05) · 0,72 | +0,14 · 0,39 | −0,14 · 0,72 | Tidak unggul |

**Kesimpulan jujur:** pada kejadian ini skor SIAGA **tidak lebih baik** dari pembanding sederhana, dan tidak ada metode yang bermakna secara statistik. Penyebab yang terlihat dari data:

- MMI hanya diketahui di **satu titik per kabupaten** (ibu kota). Manggarai Barat tercatat MMI 4,9 di Labuan Bajo (pesisir barat, jauh dari episentrum), padahal kerusakannya terbesar ke-3.
- Sikka berpenduduk terbanyak tetapi kerusakannya paling kecil, sehingga variabel penduduk menarik urutan ke arah yang salah.

Langkah perbaikan yang diusulkan (belum dijalankan): penduduk × **grid ShakeMap per kecamatan** alih-alih MMI ibu kota. Ini memerlukan unduhan grid USGS. Pembanding InaRISK belum dijalankan karena skor IRBI 2024 per kabupaten belum diperoleh. M1 dengan n = 7 tidak dapat membuktikan model benar; ia hanya menguji apakah skor menyesatkan dibanding pembanding sederhana. Pada kejadian ini jawabannya: belum terbukti tidak menyesatkan.

Data dan URL tiap angka: [`data/ujimundur/gempa_flores_2026.json`](../data/ujimundur/gempa_flores_2026.json). Dihitung melalui endpoint `GET /api/evaluasi` (ESDM/Admin).

### 5.2 Batas yang tidak dapat diuji mundur

L dan V hanya terbentuk saat sistem beroperasi, sehingga tidak ikut M1. Dampak di lapangan (pemda bertindak lebih cepat, pemulihan lebih cepat) adalah **hipotesis** yang perlu diuji lewat pilot; sistem sudah mencatat T1–T3 otomatis untuk itu.

### 5.3 M3 — Aturan B dan set uji emas

**Pemeriksa otomatis** (`lib/eval/aturanB.ts`, `GET /api/evaluasi`) dijalankan pada seluruh teks resmi di basis data: VAR terbaru tiap gunung, rekomendasi gerakan tanah, kajian gempa, dan teks lembar.

| Aturan | Hasil (12 Des 2026) |
|---|---|
| Pemicu eksplisit di teks resmi | 493/493 butir |
| Tanpa angka baru | 493/493 butir |
| Tanpa kewajiban baru (daftar periksa) | 493/493 butir |
| Hanya di kartu, tidak ikut pesan WA | 107/107 teks |
| Kartu lima unsur lengkap | 7/7 lembar berwilayah (20 lembar tanpa wilayah terdampak tidak dihitung) |
| Pendaki, jalur wisata & lembah sungai (gunung api) | 70/70 teks |
| Tanpa teks resmi, tanpa usulan (teks kosong/tanpa klausa → 0 butir) | 3/3 uji |
| Radius larangan terbaca | 29/29 gunung api ≥ Waspada |

Sebelum ekstraktor ditulis ulang, pada 97 teks snapshot yang sama: pemicu 268/353, daftar periksa 232/353, aturan gunung api 0/68 (versi lama menyebut evakuasi, hujan abu, atau lahar yang tidak ada di A). Uji mutasi (`npm test`) memastikan tiap aturan menangkap pelanggaran buatan.

**Set uji emas:** 100 kandidat klausa VAR dari 65 gunung api ([`data/ujiemas/kandidat_klausa.csv`](../data/ujiemas/kandidat_klausa.csv)), disajikan **tanpa tebakan sistem** agar pelabelan buta. Pelabelan oleh 2 anggota tim mengikuti [`PANDUAN_PELABELAN.md`](../data/ujiemas/PANDUAN_PELABELAN.md); label buatan AI tidak dipakai. **Status: belum dilabeli.** Setelah diimpor (`scripts/impor-uji-emas.ts`), endpoint `GET /api/evaluasi` menampilkan ketepatan kategori dan radius. Penilaian 2–3 ahli PVMBG/BPBD atas butir B belum dilakukan.

### 5.4 M6 — Baseline jeda MAGMA

API MAGMA tidak memuat waktu terbit, sehingga yang diukur adalah **waktu kejadian VEN → pertama tercatat oleh polling SIAGA OPS**, dibaca sebagai batas atas. Hanya VEN yang **terjadi setelah polling live pertama** yang dihitung. Pada polling live pertama (12 Des 2026) terambil 15 VEN lama (71–1.075 menit sebelumnya); itu tumpukan riwayat, bukan jeda, sehingga tidak dihitung. Status saat ini: **belum ada sampel**. Angka ini bukan penilaian kinerja PVMBG.

## 6. Data dan keterbatasan

| Data | Sumber | Label | Catatan |
|---|---|---|---|
| Status, VAR, VEN, VONA, gerakan tanah, kajian gempa, siaran pers | MAGMA Open API v2 (PVMBG) | NYATA | Snapshot 12 Des 2026 06.26 UTC; mode live untuk pembaruan |
| Kelas zona per titik | MAGMA `my-location` | NYATA | Cadangan bila API tidak dipanggil: jawaban MAGMA di titik sampel terdekat (≤ 1,5 km), ditandai "±" |
| Wilayah (34 provinsi, 514 kab/kota, 7.061 kecamatan) | Batas BPS 2020 via HDX/OCHA (CC BY-IGO) | NYATA | Kode BPS. 4 provinsi baru Papua (2022) belum terpisah |
| Penduduk per kecamatan | WorldPop 2026 R2025A 100 m, dijumlahkan per poligon kecamatan | **ESTIMASI** (model) | 99,88% penduduk raster terpetakan |
| Penduduk per kelas KRB | Penduduk kecamatan × bagian titik sampel (1–5 titik, proporsional penduduk) yang jatuh di tiap kelas KRB menurut MAGMA `my-location` | **ESTIMASI** | 1.202 kecamatan ≤ 30 km dari gunung api; lihat `data/gazetteer/README.md` |
| Wilayah terdampak gempa | Radius dari episenter menurut magnitudo | **SIMULASI** (aturan tim) | Bukan model guncangan; ShakeMap belum dipakai |
| Kontak daerah, akun, τ, laporan relawan, tugas | Dibuat tim | SIMULASI | Tanpa nama atau nomor sungguhan |
| Data uji mundur | USGS, BNPB (via media), BPS SP2020 (via Wikipedia, sekunder) | NYATA, bertanggal | Cek ulang ke sumber primer bila dikutip |

**Keterbatasan yang diketahui:**

1. **Paparan penduduk adalah ESTIMASI**: total per kecamatan dari model WorldPop, bukan sensus; bagian per kelas KRB dari 1–5 titik sampel per kecamatan, sehingga kecamatan yang hanya sebagian kecil masuk KRB bisa tercatat 0, dan kecamatan > 30 km dari gunung api tidak disampel.
2. **Jarak sektoral tidak dibaca sebagai radius.** Kalimat seperti "sejauh 13 km ke arah …" atau "perluasan sektoral 3,5 km" belum dipakai guardrail zona; hanya kata "radius". Petugas tetap melihat teks A utuh.
3. **MMI per kabupaten** pada M1 diwakili satu titik (ibu kota).
4. **InaRISK** belum menjadi pembanding M1 (skor per kabupaten belum diperoleh).
5. **s_k gempa dan gerakan tanah** belum punya sumber standar; dipakai kelas Menengah bila kelas belum ada.
6. **M2, M4, M5** belum dijalankan; **set uji emas M3** belum dilabeli.
7. **Satu kejadian uji mundur** (n = 7 kabupaten): kekuatan statistik rendah.

## 7. Batas kewenangan

Penetapan status keadaan darurat, pengerahan, dan evakuasi adalah kewenangan pemerintah daerah/BNPB/BPBD (UU 24/2007, PP 21/2008). Penilaian teknis dan status gunung api adalah kewenangan PVMBG. **SIAGA OPS tidak memerintah; SIAGA OPS mempercepat, mengurutkan prioritas tindak lanjut, dan melacak konfirmasi.** SIAGA OPS bukan kanal peringatan resmi.
