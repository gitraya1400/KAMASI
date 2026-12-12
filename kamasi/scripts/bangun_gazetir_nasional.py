"""Gazetir nasional + penduduk WorldPop per kecamatan dan per radius gunung api.

Pemakaian (dari folder kamasi/):
    python scripts/bangun_gazetir_nasional.py data/raw/idn_admin_boundaries.gdb data/worldpop data/gazetteer

Masukan
- Batas wilayah BPS (HDX/OCHA COD-AB Indonesia, `idn_admin_boundaries.gdb`, batas 2020-04-01, CC BY-IGO).
  Kode wilayah = kode BPS (kolom `adm*_srcid` tanpa awalan "ID"). Unit bukan wilayah administrasi
  (kode kab berakhiran 88/99: danau, waduk, hutan) dibuang.
- Raster WorldPop 2026 100 m dalam 6 potongan (`data/worldpop/`, lihat README di sana).
- Koordinat 69 gunung api dari snapshot MAGMA (`data/snapshot/magma_snapshot.json`).

Keluaran (folder tujuan)
- indonesia_kecamatan.csv   : satu baris per kecamatan (kode BPS, nama, titik wakil, pusat penduduk, luas, penduduk, gunung terdekat)
- indonesia_kabkota.csv     : satu baris per kab/kota
- indonesia_provinsi.csv    : satu baris per provinsi
- gunungapi_penduduk_radius.csv : penduduk kumulatif dalam radius r km dari kawah tiap gunung api
- gazetir_nasional_meta.json : sumber, checksum, total, dan pemeriksaan

Penduduk = jumlah piksel WorldPop yang titik tengahnya jatuh di dalam poligon (ESTIMASI, hasil model).
"""
import csv
import glob
import hashlib
import json
import math
import os
import sys
import time

import geopandas as gpd
import numpy as np
import rasterio
from rasterio.features import rasterize
from rasterio.merge import merge
from rasterio.windows import Window
from shapely.geometry import box

CHUNK = 2048
BUANG_KAB = ("88", "99")  # danau, waduk, hutan: bukan wilayah administrasi
RADIUS_KM = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30]
SNAPSHOT = "data/snapshot/magma_snapshot.json"


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def km_antara(lat1, lon1, lat2, lon2):
    """Haversine, km."""
    r = 6371.0088
    p1, p2 = np.radians(lat1), np.radians(lat2)
    dp, dl = p2 - p1, np.radians(lon2 - lon1)
    a = np.sin(dp / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(dl / 2) ** 2
    return 2 * r * np.arcsin(np.sqrt(a))


def nama_kab(nama):
    n = nama.strip()
    return n.upper() if n.lower().startswith("kota ") else f"KABUPATEN {n.upper()}"


def baca_batas(gdb):
    kec = gpd.read_file(gdb, layer="idn_admin3", engine="pyogrio",
                        columns=["adm3_srcid", "adm3_name", "adm2_srcid", "adm2_name", "adm1_srcid", "adm1_name", "area_sqkm"])
    kab = gpd.read_file(gdb, layer="idn_admin2", engine="pyogrio", columns=["adm2_srcid", "adm2_name", "adm1_srcid", "adm1_name"])
    prov = gpd.read_file(gdb, layer="idn_admin1", engine="pyogrio", columns=["adm1_srcid", "adm1_name"])
    for df in (kec, kab, prov):
        if df.crs is None or df.crs.to_epsg() != 4326:
            df.to_crs(4326, inplace=True)
    kec = kec[~kec["adm2_srcid"].str[-2:].isin(BUANG_KAB)].reset_index(drop=True)
    kab = kab[~kab["adm2_srcid"].str[-2:].isin(BUANG_KAB)].reset_index(drop=True)
    return kec, kab, prov


def zonal(kec, pieces):
    """Jumlah penduduk + pusat penduduk per kecamatan dari potongan WorldPop."""
    n = len(kec)
    label = np.arange(1, n + 1, dtype=np.int32)  # 0 = di luar semua poligon
    geoms = kec.geometry.values
    sidx = kec.sindex
    pop = np.zeros(n + 1)
    px = np.zeros(n + 1)
    py = np.zeros(n + 1)
    total_raster = 0.0
    for path in pieces:
        t0 = time.time()
        with rasterio.open(path) as src:
            nodata = src.nodata
            for r0 in range(0, src.height, CHUNK):
                for c0 in range(0, src.width, CHUNK):
                    w = Window(c0, r0, min(CHUNK, src.width - c0), min(CHUNK, src.height - r0))
                    data = src.read(1, window=w)
                    valid = np.isfinite(data) & (data != nodata)
                    if not valid.any():
                        continue
                    v = data[valid].astype(np.float64)
                    total_raster += v.sum()
                    tr = src.window_transform(w)
                    cand = sidx.query(box(*rasterio.windows.bounds(w, src.transform)), predicate="intersects")
                    if len(cand) == 0:
                        pop[0] += v.sum()
                        continue
                    lab = rasterize(zip(geoms[cand], label[cand]), out_shape=data.shape, transform=tr,
                                    fill=0, dtype="int32", all_touched=False)
                    l = lab[valid]
                    rows, cols = np.nonzero(valid)
                    xs = tr.c + (cols + 0.5) * tr.a
                    ys = tr.f + (rows + 0.5) * tr.e
                    pop += np.bincount(l, weights=v, minlength=n + 1)
                    px += np.bincount(l, weights=v * xs, minlength=n + 1)
                    py += np.bincount(l, weights=v * ys, minlength=n + 1)
        print(f"  {os.path.basename(path)}: {time.time() - t0:.0f} dtk", flush=True)
    return pop, px, py, total_raster


def penduduk_radius(volcanoes, pieces):
    srcs = [rasterio.open(p) for p in pieces]
    try:
        nodata = srcs[0].nodata
        out = []
        rmax = max(RADIUS_KM)
        for v in volcanoes:
            lat, lon = v["lat"], v["lon"]
            dlat = rmax / 111.32 + 0.01
            dlon = rmax / (111.32 * math.cos(math.radians(lat))) + 0.01
            bounds = (lon - dlon, lat - dlat, lon + dlon, lat + dlat)
            terlibat = [s for s in srcs if not (s.bounds.right < bounds[0] or s.bounds.left > bounds[2]
                                                or s.bounds.top < bounds[1] or s.bounds.bottom > bounds[3])]
            if not terlibat:
                out.extend({"code": v["code"], "radius_km": r, "penduduk": 0} for r in RADIUS_KM)
                continue
            arr, tr = merge(terlibat, bounds=bounds, nodata=nodata)
            data = arr[0]
            valid = np.isfinite(data) & (data != nodata)
            rows, cols = np.nonzero(valid)
            xs = tr.c + (cols + 0.5) * tr.a
            ys = tr.f + (rows + 0.5) * tr.e
            d = km_antara(lat, lon, ys, xs)
            vals = data[valid].astype(np.float64)
            for r in RADIUS_KM:
                out.append({"code": v["code"], "radius_km": r, "penduduk": int(round(vals[d <= r].sum()))})
        return out
    finally:
        for s in srcs:
            s.close()


def main(gdb, wp_dir, out_dir):
    t_all = time.time()
    os.makedirs(out_dir, exist_ok=True)
    pieces = sorted(glob.glob(os.path.join(wp_dir, "idn_pop_2026_100m_bagian*.tif")))
    if len(pieces) != 6:
        sys.exit(f"butuh 6 potongan WorldPop di {wp_dir}, ketemu {len(pieces)}")

    print("membaca batas wilayah...", flush=True)
    kec, kab, prov = baca_batas(gdb)
    print(f"  {len(prov)} provinsi, {len(kab)} kab/kota, {len(kec)} kecamatan", flush=True)

    print("menjumlahkan penduduk per kecamatan...", flush=True)
    pop, px, py, total_raster = zonal(kec, pieces)

    snap = json.load(open(SNAPSHOT, encoding="utf-8"))
    volcanoes = [{"code": v["ga_code"], "name": v["ga_nama_gapi"], "lat": float(v["ga_lat_gapi"]), "lon": float(v["ga_lon_gapi"])}
                 for v in snap["volcanoes"]]
    vlat = np.array([v["lat"] for v in volcanoes])
    vlon = np.array([v["lon"] for v in volcanoes])

    rep = kec.geometry.representative_point()
    rows = []
    for i, k in kec.iterrows():
        p = pop[i + 1]
        lat_w, lon_w = rep.iloc[i].y, rep.iloc[i].x
        if p > 0:
            lat_p, lon_p = py[i + 1] / p, px[i + 1] / p
        else:
            lat_p, lon_p = lat_w, lon_w
        d = km_antara(lat_p, lon_p, vlat, vlon)
        j = int(np.argmin(d))
        rows.append({
            "kec_code": k["adm3_srcid"][2:],
            "kec_name": k["adm3_name"].strip(),
            "kab_code": k["adm2_srcid"][2:],
            "kab_name": nama_kab(k["adm2_name"]),
            "prov_code": k["adm1_srcid"][2:],
            "prov_name": k["adm1_name"].strip().upper(),
            "lat": round(lat_w, 5), "lon": round(lon_w, 5),
            "pop_lat": round(lat_p, 5), "pop_lon": round(lon_p, 5),
            "luas_km2": round(float(k["area_sqkm"] or 0), 2),
            "penduduk": int(round(p)),
            "gunung_terdekat": volcanoes[j]["code"],
            "jarak_gunung_km": round(float(d[j]), 2),
        })

    def tulis(nama, data, kolom):
        with open(os.path.join(out_dir, nama), "w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=kolom)
            w.writeheader()
            w.writerows(data)

    tulis("indonesia_kecamatan.csv", rows, list(rows[0].keys()))

    pop_kab, pop_prov = {}, {}
    for r in rows:
        pop_kab[r["kab_code"]] = pop_kab.get(r["kab_code"], 0) + r["penduduk"]
        pop_prov[r["prov_code"]] = pop_prov.get(r["prov_code"], 0) + r["penduduk"]
    kab_rep = kab.geometry.representative_point()
    kab_rows = [{
        "kab_code": k["adm2_srcid"][2:], "kab_name": nama_kab(k["adm2_name"]),
        "prov_code": k["adm1_srcid"][2:], "prov_name": k["adm1_name"].strip().upper(),
        "lat": round(kab_rep.iloc[i].y, 5), "lon": round(kab_rep.iloc[i].x, 5),
        "penduduk": pop_kab.get(k["adm2_srcid"][2:], 0),
    } for i, k in kab.iterrows()]
    tulis("indonesia_kabkota.csv", kab_rows, list(kab_rows[0].keys()))
    prov_rep = prov.geometry.representative_point()
    prov_rows = [{
        "prov_code": p["adm1_srcid"][2:], "prov_name": p["adm1_name"].strip().upper(),
        "lat": round(prov_rep.iloc[i].y, 5), "lon": round(prov_rep.iloc[i].x, 5),
        "penduduk": pop_prov.get(p["adm1_srcid"][2:], 0),
    } for i, p in prov.iterrows()]
    tulis("indonesia_provinsi.csv", prov_rows, list(prov_rows[0].keys()))

    print("menghitung penduduk per radius gunung api...", flush=True)
    rad = penduduk_radius(volcanoes, pieces)
    tulis("gunungapi_penduduk_radius.csv", rad, ["code", "radius_km", "penduduk"])

    gdb_zip = gdb.rstrip("/\\") + ".zip"
    wp_manifest = json.load(open(os.path.join(wp_dir, "manifest.json"), encoding="utf-8"))
    meta = {
        "dibuat_oleh": "scripts/bangun_gazetir_nasional.py",
        "batas_wilayah": {
            "dataset": "Indonesia - Subnational Administrative Boundaries (COD-AB), HDX/OCHA",
            "sumber_data": "Badan Pusat Statistik (BPS)",
            "berlaku_sejak": "2020-04-01",
            "url": "https://data.humdata.org/dataset/cod-ab-idn",
            "lisensi": "CC BY-IGO",
            "berkas": "idn_admin_boundaries.gdb.zip",
            "sha256": sha256(gdb_zip) if os.path.exists(gdb_zip) else None,
            "dibuang": "unit dengan kode kab berakhiran 88/99 (danau, waduk, hutan)",
        },
        "penduduk": {
            "dataset": wp_manifest["sumber"]["dataset"],
            "lisensi": wp_manifest["sumber"]["lisensi"],
            "sha256_asli": wp_manifest["sumber"]["sha256_asli"],
            "label": "ESTIMASI (model WorldPop)",
            "metode": "jumlah piksel yang titik tengahnya di dalam poligon kecamatan",
        },
        "gunung_api": "koordinat 69 gunung dari snapshot MAGMA (data/snapshot/magma_snapshot.json)",
        "jumlah": {"provinsi": len(prov_rows), "kabkota": len(kab_rows), "kecamatan": len(rows)},
        "pemeriksaan": {
            "total_penduduk_raster": round(total_raster),
            "total_penduduk_kecamatan": int(round(pop[1:].sum())),
            "penduduk_di_luar_poligon": int(round(pop[0])),
            "persen_terpetakan": round(100 * pop[1:].sum() / total_raster, 3),
            "kecamatan_tanpa_penduduk": int(sum(1 for r in rows if r["penduduk"] == 0)),
        },
    }
    with open(os.path.join(out_dir, "gazetir_nasional_meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    print(json.dumps(meta["jumlah"]), json.dumps(meta["pemeriksaan"]))
    print(f"selesai dalam {time.time() - t_all:.0f} dtk")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit("pakai: python scripts/bangun_gazetir_nasional.py <batas.gdb> <folder_worldpop> <folder_keluaran>")
    main(sys.argv[1], sys.argv[2], sys.argv[3])
