"""Potong raster WorldPop Indonesia (100 m) menjadi 6 GeoTIFF < 50 MB agar bisa dipush ke GitHub.

Pemakaian (dari folder kamasi/):
    python scripts/potong_worldpop.py idn_pop_2026_CN_100m_R2025A_v1.tif data/worldpop

Batas potong mengikuti blok 512 x 512 piksel berkas asli, jadi tiap piksel masuk tepat ke satu
potongan. Nilai piksel tidak diubah (float32, NoData -99999); hanya dikompres ulang dengan
setelan yang sama (LZW, predictor 2, tile 512). Hasilnya diperiksa: jumlah penduduk dan jumlah
piksel berisi dari semua potongan harus sama dengan berkas asli. Ringkasan ditulis ke manifest.json.
"""
import hashlib
import json
import math
import os
import sys

import numpy as np
import rasterio
from rasterio.windows import Window

BLOK = 512
# (nama, kolom blok awal, kolom blok akhir, baris blok awal, baris blok akhir); None = sampai tepi
POTONGAN = [
    ("bagian1", 0, 26, 0, 16),
    ("bagian2", 0, 26, 16, None),
    ("bagian3", 26, 37, 0, None),
    ("bagian4", 37, 50, 0, None),
    ("bagian5", 50, 71, 0, None),
    ("bagian6", 71, None, 0, None),
]
SUMBER_URL = (
    "https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/2026/IDN/v1/100m/"
    "constrained/idn_pop_2026_CN_100m_R2025A_v1.tif"
)
BATAS_MB = 50


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def jumlahkan(arr, nodata):
    valid = np.isfinite(arr) & (arr != nodata)
    return float(arr[valid].sum(dtype=np.float64)), int(valid.sum())


def main(src_path, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    hasil = []
    with rasterio.open(src_path) as src:
        W, H, nodata = src.width, src.height, src.nodata
        profil = src.profile.copy()
        profil.update(compress="lzw", predictor=2, tiled=True, blockxsize=BLOK, blockysize=BLOK, BIGTIFF="NO")
        tag_asli = src.tags()
        total_luas = 0
        for nama, c0, c1, r0, r1 in POTONGAN:
            x0, y0 = c0 * BLOK, r0 * BLOK
            x1 = W if c1 is None else min(c1 * BLOK, W)
            y1 = H if r1 is None else min(r1 * BLOK, H)
            win = Window(x0, y0, x1 - x0, y1 - y0)
            total_luas += win.width * win.height
            out_path = os.path.join(out_dir, f"idn_pop_2026_100m_{nama}.tif")
            p = profil.copy()
            p.update(width=win.width, height=win.height, transform=src.window_transform(win))
            pop, n_valid = 0.0, 0
            with rasterio.open(out_path, "w", **p) as dst:
                dst.update_tags(**tag_asli)
                dst.update_tags(
                    SUMBER=SUMBER_URL,
                    LISENSI="CC BY 4.0, WorldPop (www.worldpop.org)",
                    POTONGAN=f"{nama}: kolom {x0}-{x1}, baris {y0}-{y1} dari berkas asli {W}x{H}",
                )
                for yy in range(0, win.height, BLOK):
                    h = min(BLOK, win.height - yy)
                    data = src.read(1, window=Window(x0, y0 + yy, win.width, h))
                    s, n = jumlahkan(data, nodata)
                    pop += s
                    n_valid += n
                    dst.write(data, 1, window=Window(0, yy, win.width, h))
            # Baca ulang potongan yang sudah ditulis untuk memastikan isinya sama
            pop2, n2 = 0.0, 0
            with rasterio.open(out_path) as chk:
                for _, w in chk.block_windows(1):
                    s, n = jumlahkan(chk.read(1, window=w), nodata)
                    pop2 += s
                    n2 += n
                b = chk.bounds
            ukuran = os.path.getsize(out_path)
            cocok = n2 == n_valid and math.isclose(pop2, pop, rel_tol=0, abs_tol=1e-3)
            hasil.append({
                "berkas": os.path.basename(out_path),
                "bujur": [round(b.left, 4), round(b.right, 4)],
                "lintang": [round(b.bottom, 4), round(b.top, 4)],
                "piksel": [win.width, win.height],
                "piksel_berisi": n_valid,
                "penduduk": round(pop, 1),
                "ukuran_byte": ukuran,
                "sha256": sha256(out_path),
                "baca_ulang_cocok": cocok,
            })
            print(f"{nama}: {ukuran/1e6:.1f} MB, {pop:,.0f} jiwa, {n_valid:,} piksel berisi, baca ulang {'cocok' if cocok else 'TIDAK COCOK'}", flush=True)

    total_pop = sum(r["penduduk"] for r in hasil)
    manifest = {
        "sumber": {
            "dataset": "WorldPop Global2 R2025A v1, Indonesia, tahun 2026, constrained, 100 m (3 detik busur)",
            "url": SUMBER_URL,
            "lisensi": "CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)",
            "atribusi": "WorldPop (www.worldpop.org), University of Southampton",
            "berkas_asli": os.path.basename(src_path),
            "ukuran_asli_byte": os.path.getsize(src_path),
            "sha256_asli": sha256(src_path),
            "label": "ESTIMASI (hasil model WorldPop, bukan sensus)",
        },
        "satuan_piksel": "jumlah orang per piksel; NoData -99999 = bukan permukiman",
        "piksel_asli": [W, H],
        "potongan_menutup_seluruh_raster": total_luas == W * H,
        "total_penduduk": round(total_pop, 1),
        "total_piksel_berisi": sum(r["piksel_berisi"] for r in hasil),
        "potongan": hasil,
    }
    with open(os.path.join(out_dir, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    besar = [r["berkas"] for r in hasil if r["ukuran_byte"] >= BATAS_MB * 1_000_000]
    print(f"TOTAL: {total_pop:,.0f} jiwa; menutup seluruh raster: {total_luas == W * H}; "
          f"semua baca ulang cocok: {all(r['baca_ulang_cocok'] for r in hasil)}; "
          f">= {BATAS_MB} MB: {besar or 'tidak ada'}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("pakai: python scripts/potong_worldpop.py <raster_asli.tif> <folder_keluaran>")
    main(sys.argv[1], sys.argv[2])
