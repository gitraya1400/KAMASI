# Penduduk per piksel 100 m (WorldPop, Indonesia 2026)

**Label: ESTIMASI.** Angka ini hasil model WorldPop, bukan sensus.

| | |
|---|---|
| Dataset | WorldPop Global2 R2025A v1, Indonesia, tahun 2026, *constrained*, 3 detik busur (±100 m) |
| Sumber | https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/2026/IDN/v1/100m/constrained/idn_pop_2026_CN_100m_R2025A_v1.tif |
| Lisensi | CC BY 4.0. Atribusi: WorldPop (www.worldpop.org), University of Southampton |
| Isi piksel | Jumlah orang per piksel. NoData `-99999` = bukan permukiman |
| Sistem koordinat | EPSG:4326 (WGS84) |

## Kenapa dipotong

Berkas asli 170 MB, melebihi batas 100 MB per berkas di GitHub. Berkas itu dipotong menjadi 6 GeoTIFF, masing-masing di bawah 50 MB, oleh [`scripts/potong_worldpop.py`](../../scripts/potong_worldpop.py).

- Batas potong mengikuti blok 512 × 512 piksel berkas asli. Tiap piksel masuk tepat ke satu potongan, tanpa tumpang tindih.
- Nilai piksel tidak diubah. Potongan dikompres ulang dengan setelan yang sama (LZW, predictor 2).
- Potongan dibagi menurut bujur, ditambah satu potongan lintang untuk Sumatera, **bukan** menurut batas provinsi. Satu provinsi bisa terbagi di dua potongan.

Batas, jumlah penduduk, jumlah piksel berisi, dan SHA-256 tiap potongan ada di [`manifest.json`](manifest.json), beserta SHA-256 berkas asli.

## Menyatukan kembali

Tanpa menyalin data, dengan GDAL:

```bash
gdalbuildvrt idn_pop_2026_100m.vrt data/worldpop/idn_pop_2026_100m_bagian*.tif
```

Atau dengan Python (rasterio):

```python
import glob, rasterio
from rasterio.merge import merge
srcs = [rasterio.open(p) for p in sorted(glob.glob("data/worldpop/idn_pop_2026_100m_bagian*.tif"))]
mosaik, transform = merge(srcs)
```

## Membuat ulang potongan

Unduh berkas asli dari URL di atas, cocokkan SHA-256-nya dengan `manifest.json`, lalu jalankan dari folder `kamasi/`:

```bash
pip install rasterio
python scripts/potong_worldpop.py idn_pop_2026_CN_100m_R2025A_v1.tif data/worldpop
```
