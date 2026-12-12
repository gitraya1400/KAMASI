# Gazetir nasional dan paparan penduduk

Wilayah seluruh Indonesia memakai **kode BPS**: provinsi 2 digit, kab/kota 4 digit, kecamatan 7 digit. Berkas di folder ini dimuat ke database saat seed (`src/lib/db/gazetir.ts`). Aplikasi tidak memanggil MAGMA untuk membacanya, jadi mode snapshot tetap berjalan tanpa internet.

| Berkas | Isi | Label | Dibuat oleh |
|---|---|---|---|
| `indonesia_provinsi.csv` | 34 provinsi: kode, nama, titik wakil, penduduk | — | `scripts/bangun_gazetir_nasional.py` |
| `indonesia_kabkota.csv` | 514 kab/kota | — | idem |
| `indonesia_kecamatan.csv` | 7.061 kecamatan: titik wakil, pusat penduduk, luas, penduduk, gunung api terdekat dan jaraknya | Penduduk: ESTIMASI | idem |
| `gunungapi_penduduk_radius.csv` | Penduduk kumulatif dalam radius 0,5–30 km dari kawah 69 gunung api | ESTIMASI | idem |
| `gazetir_nasional_meta.json` | Sumber, checksum, dan hasil pemeriksaan | — | idem |
| `zona_titik_sampel.csv` | Titik sampel di permukiman kecamatan sekitar gunung api | — | `scripts/sampel_zona_krb.py rencana` |
| `zona_sampel_magma.jsonl` | Jawaban MAGMA `my-location` per titik: gunung, kelas KRB, zona gerakan tanah, gempa, tsunami | NYATA per titik | `scripts/sampel_zona_krb.py ambil` |
| `indonesia_paparan.csv` | Penduduk per kelas KRB per kecamatan | ESTIMASI | `scripts/sampel_zona_krb.py rangkum` |

## Sumber

- **Batas wilayah:** Indonesia – Subnational Administrative Boundaries (COD-AB), HDX/OCHA, sumber data BPS, batas 1 April 2020, lisensi CC BY-IGO (https://data.humdata.org/dataset/cod-ab-idn). Unit dengan kode kab berakhiran 88/99 (danau, waduk, hutan) dibuang. Batas 2020 belum memuat 4 provinsi baru di Papua (2022); wilayahnya masih tercatat di bawah Papua dan Papua Barat.
- **Penduduk:** WorldPop Global2 R2025A v1, Indonesia 2026, 100 m (`data/worldpop/`, CC BY 4.0). Penduduk kecamatan = jumlah piksel yang titik tengahnya jatuh di dalam poligon kecamatan. 99,88% penduduk raster terpetakan ke kecamatan; sisanya piksel pesisir di luar poligon.
- **Kelas KRB gunung api:** MAGMA Indonesia, PVMBG, `GET /api/public/geohazard/my-location`.

## Cara menghitung penduduk per kelas KRB

MAGMA tidak menyediakan poligon KRB yang bisa diunduh, jadi kelasnya ditanyakan per titik:

1. Kecamatan yang pusat penduduknya ≤ 30 km dari gunung api (1.202 kecamatan) diberi titik sampel: **5 titik** (≤ 10 km), **3 titik** (10–20 km), **1 titik** (20–30 km). Total 2.902 titik.
2. Titik dipilih sistematis proporsional penduduk: kuantil (i + 0,5)/K dari penduduk kumulatif piksel di dalam poligon. Tiap titik jatuh di piksel berpenghuni dan mewakili 1/K penduduk kecamatan.
3. Penduduk di kelas KRB = penduduk kecamatan × (jumlah titik di kelas itu / K).
4. Nama gunung dari MAGMA dicocokkan ke kode gunung tanpa spasi dan tanda baca. Dua nama berbeda ejaan dipetakan manual: "ILE BOLENG" = Ili Boleng (BOL), "LEWOTOLO" = Ili Lewotolok (LEW). Peta yang sama ada di `src/lib/ops/zona.ts`.

**Hasil pengambilan 12 Des 2026:** 2.902 dari 2.902 titik terjawab (2.911 permintaan, 9 diulang karena jaringan putus). 198 kecamatan di sekitar 55 gunung api punya penduduk di KRB: ±439 ribu jiwa di KRB III, ±1,04 juta di KRB II, ±2,74 juta di KRB I. Kecamatan dengan penduduk KRB III terbanyak berada di sekitar Kelud, Agung, Batur, dan Merapi.

Ini **ESTIMASI**. Dengan 1–5 titik, kecamatan yang hanya sebagian kecil wilayahnya masuk KRB bisa tercatat 0. Kecamatan yang pusat penduduknya > 30 km dari gunung api tidak disampel, padahal aliran lahar bisa lebih jauh di lembah sungai tertentu.

## Membuat ulang

Dari folder `kamasi/`, setelah mengunduh berkas batas ke `data/raw/` (diabaikan git) dan memasang `pip install rasterio geopandas pyogrio`:

```bash
python scripts/bangun_gazetir_nasional.py data/raw/idn_admin_boundaries.gdb data/worldpop data/gazetteer
python scripts/sampel_zona_krb.py rencana data/raw/idn_admin_boundaries.gdb
python scripts/sampel_zona_krb.py ambil      # ±2.900 permintaan MAGMA, bisa dilanjutkan bila terputus
python scripts/sampel_zona_krb.py rangkum
```
