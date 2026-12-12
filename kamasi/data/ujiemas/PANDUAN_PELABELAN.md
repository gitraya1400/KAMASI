# Panduan pelabelan set uji emas (M3)

Berkas `kandidat_klausa.csv` berisi 100 klausa rekomendasi resmi dari laporan VAR (snapshot MAGMA 12 Des 2026). Berkas ini sengaja tidak memuat tebakan sistem, supaya label tidak terpengaruh.

## Cara mengisi

1. Dua anggota tim melabeli secara terpisah, masing-masing pada salinan berkas.
2. Isi tiga kolom berikut:
   - `label_kategori`: satu angka 1–7, yaitu jenis tindakan **utama** klausa (tabel di bawah).
   - `label_radius_km`: radius larangan yang tertulis, dalam km (500 m → `0.5`).
     - Hanya untuk kata "radius".
     - Kosongkan bila tidak ada radius.
     - Jarak sektoral ("sejauh 13 km ke arah …") tidak dihitung sebagai radius; catat di kolom `catatan`.
   - `dilabeli_oleh`: inisial pelabel.
3. Setelah keduanya selesai:
   - Bandingkan hasil kedua pelabel dan catat persentase kesepakatan.
   - Selesaikan perbedaan lewat diskusi.
   - Simpan hasil akhir sebagai `label_final.csv`.
4. Impor hasil akhir: `node --env-file=.env.local --import ./tests/register.mjs scripts/impor-uji-emas.ts data/ujiemas/label_final.csv`

Hasil impor langsung tampil di Dasbor ESDM → Bukti.

| Angka | Jenis tindakan | Contoh isi klausa |
|---|---|---|
| 1 | Pembatasan aktivitas | Tidak beraktivitas dalam radius …, tidak mendaki, tidak mendekati kawah |
| 2 | Siap mengungsi / evakuasi zona | Mengungsi, mengosongkan kawasan |
| 3 | Penyampaian informasi ke warga | Tetap tenang, tidak terpancing isu, mengikuti arahan pemda/BPBD |
| 4 | Kesiapsiagaan | Masker saat hujan abu, waspada lahar saat hujan |
| 5 | Pemantauan dan verifikasi teknis | Koordinasi dengan Pos PGA/PVMBG, evaluasi |
| 6 | Relokasi atau penataan ruang | Relokasi, penataan lereng, drainase, bangunan tahan gempa |
| 7 | Konfirmasi balik | (jarang muncul di teks resmi; pakai bila klausa meminta pemda melapor balik) |

## Yang diukur sistem

| Ukuran | Kapan dianggap benar |
|---|---|
| Kategori kena | Kategori label tim termasuk kategori yang dipicu ekstraktor untuk klausa itu |
| Radius tepat | Radius yang dibaca ekstraktor sama dengan label (keduanya kosong juga dihitung tepat) |

Label buatan AI **tidak boleh** dipakai sebagai label tim.
