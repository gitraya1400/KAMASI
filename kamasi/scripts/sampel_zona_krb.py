"""Sebaran penduduk per kelas KRB gunung api untuk kecamatan di sekitar 69 gunung api.

MAGMA tidak menyediakan poligon KRB yang bisa diunduh; yang tersedia adalah kelas zona per titik
(`/api/public/geohazard/my-location`). Skrip ini mengambil titik sampel di permukiman tiap kecamatan,
proporsional terhadap penduduk WorldPop, lalu menanyakan kelas zonanya ke MAGMA.

Tiga langkah (dari folder kamasi/):
    python scripts/sampel_zona_krb.py rencana data/raw/idn_admin_boundaries.gdb   # titik sampel
    python scripts/sampel_zona_krb.py ambil                                        # panggil MAGMA (bisa dilanjutkan)
    python scripts/sampel_zona_krb.py rangkum                                      # penduduk per kelas KRB

Jumlah titik per kecamatan menurut jarak pusat penduduk ke gunung api terdekat:
    <= 10 km: 5 titik, 10-20 km: 3 titik, 20-30 km: 1 titik. Kecamatan > 30 km tidak disampel.
Titik dipilih secara sistematis proporsional penduduk (kuantil (i + 0,5) / K dari penduduk kumulatif
piksel di dalam poligon), jadi tiap titik mewakili 1/K penduduk kecamatan dan hasilnya bisa diulang.
Bagian penduduk di kelas KRB = bagian titik yang jatuh di kelas itu (ESTIMASI).
"""
import csv
import glob
import json
import math
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

GAZ = "data/gazetteer"
KEC_CSV = os.path.join(GAZ, "indonesia_kecamatan.csv")
RENCANA = os.path.join(GAZ, "zona_titik_sampel.csv")
HASIL = os.path.join(GAZ, "zona_sampel_magma.jsonl")
PAPARAN = os.path.join(GAZ, "indonesia_paparan.csv")
WP_DIR = "data/worldpop"
SNAPSHOT = "data/snapshot/magma_snapshot.json"
MAGMA = "https://vsi.esdm.go.id/data/api/public/geohazard/my-location"
JEDA_DTK = 1.2
BATAS_HARIAN = 3200  # di bawah kuota MAGMA 5.000/hari, sisakan untuk aplikasi


def jumlah_titik(jarak_km):
    if jarak_km <= 10:
        return 5
    if jarak_km <= 20:
        return 3
    if jarak_km <= 30:
        return 1
    return 0


def rencana(gdb):
    import geopandas as gpd
    import numpy as np
    import rasterio
    from rasterio.features import geometry_mask
    from rasterio.merge import merge

    kec = {r["kec_code"]: r for r in csv.DictReader(open(KEC_CSV, encoding="utf-8"))}
    target = {k: jumlah_titik(float(r["jarak_gunung_km"])) for k, r in kec.items()}
    target = {k: n for k, n in target.items() if n > 0 and int(kec[k]["penduduk"]) > 0}
    poly = gpd.read_file(gdb, layer="idn_admin3", engine="pyogrio", columns=["adm3_srcid"])
    poly["kode"] = poly["adm3_srcid"].str[2:]
    poly = poly[poly["kode"].isin(target)].set_index("kode")
    srcs = [rasterio.open(p) for p in sorted(glob.glob(os.path.join(WP_DIR, "idn_pop_2026_100m_bagian*.tif")))]
    nodata = srcs[0].nodata
    rows = []
    try:
        for kode, k in sorted(target.items()):
            geom = poly.loc[kode].geometry
            b = geom.bounds
            ikut = [s for s in srcs if not (s.bounds.right < b[0] or s.bounds.left > b[2] or s.bounds.top < b[1] or s.bounds.bottom > b[3])]
            arr, tr = merge(ikut, bounds=b, nodata=nodata)
            data = arr[0]
            inside = ~geometry_mask([geom], out_shape=data.shape, transform=tr, all_touched=False)
            valid = inside & np.isfinite(data) & (data != nodata) & (data > 0)
            r_idx, c_idx = np.nonzero(valid)
            if len(r_idx) == 0:
                continue
            w = data[valid].astype(np.float64)
            cum = np.cumsum(w)
            total = cum[-1]
            for i in range(k):
                j = int(np.searchsorted(cum, (i + 0.5) / k * total))
                j = min(j, len(w) - 1)
                lon = tr.c + (c_idx[j] + 0.5) * tr.a
                lat = tr.f + (r_idx[j] + 0.5) * tr.e
                rows.append({"kec_code": kode, "i": i, "k": k, "lat": round(lat, 4), "lng": round(lon, 4)})
    finally:
        for s in srcs:
            s.close()
    with open(RENCANA, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["kec_code", "i", "k", "lat", "lng"])
        w.writeheader()
        w.writerows(rows)
    print(f"{len(rows)} titik untuk {len(set(r['kec_code'] for r in rows))} kecamatan -> {RENCANA}")


def ringkas(data):
    v = data.get("volcano") or {}
    gm = data.get("ground_movement") or {}
    eq = data.get("earthquake") or {}
    ts = data.get("tsunami") or {}
    return {
        "provinsi": data.get("provinsi"),
        "kab_kota": data.get("kab_kota"),
        "gunung": v.get("namobj"),
        "indga": v.get("indga"),
        "gerakan_tanah": gm.get("unsur"),
        "gempa": eq.get("kelas"),
        "tsunami": ts.get("kelas") if isinstance(ts, dict) else None,
    }


def ambil():
    titik = list(csv.DictReader(open(RENCANA, encoding="utf-8")))
    sudah = set()
    if os.path.exists(HASIL):
        for line in open(HASIL, encoding="utf-8"):
            r = json.loads(line)
            if r.get("ok"):
                sudah.add((r["lat"], r["lng"]))
    sisa = [t for t in titik if (float(t["lat"]), float(t["lng"])) not in sudah]
    print(f"{len(titik)} titik, {len(titik) - len(sisa)} sudah, {len(sisa)} sisa", flush=True)
    gagal_beruntun = 0
    dipanggil = 0
    with open(HASIL, "a", encoding="utf-8") as out:
        for n, t in enumerate(sisa, 1):
            if dipanggil >= BATAS_HARIAN:
                print(f"berhenti: batas {BATAS_HARIAN} permintaan per jalan tercapai", flush=True)
                break
            lat, lng = float(t["lat"]), float(t["lng"])
            url = f"{MAGMA}?lat={lat}&lng={lng}"
            req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "siaga-ops-batch/1.0"})
            rec = {"kec_code": t["kec_code"], "i": int(t["i"]), "lat": lat, "lng": lng,
                   "waktu": datetime.now(timezone.utc).isoformat(timespec="seconds")}
            try:
                dipanggil += 1
                with urllib.request.urlopen(req, timeout=20) as resp:
                    body = json.loads(resp.read().decode("utf-8"))
                rec.update(ok=True, **ringkas(body.get("data") or {}))
                gagal_beruntun = 0
            except urllib.error.HTTPError as e:
                rec.update(ok=False, http=e.code)
                if e.code == 403:
                    out.write(json.dumps(rec, ensure_ascii=False) + "\n")
                    print("berhenti: HTTP 403 (ditolak firewall MAGMA)", flush=True)
                    return
                if e.code == 429:
                    tunggu = int(e.headers.get("Retry-After") or 60)
                    print(f"HTTP 429, tunggu {tunggu} dtk", flush=True)
                    time.sleep(tunggu)
                gagal_beruntun += 1
            except Exception as e:  # jaringan/timeout
                rec.update(ok=False, galat=type(e).__name__)
                gagal_beruntun += 1
                # Jaringan putus sesaat: tunggu makin lama sebelum mencoba titik berikutnya
                if gagal_beruntun < 5:
                    time.sleep(15 * gagal_beruntun)
            out.write(json.dumps(rec, ensure_ascii=False) + "\n")
            out.flush()
            if gagal_beruntun >= 5:
                print("berhenti: 5 kegagalan beruntun", flush=True)
                return
            if n % 100 == 0:
                print(f"  {n}/{len(sisa)}", flush=True)
            time.sleep(JEDA_DTK)
    print("selesai", flush=True)


def rangkum():
    kec = {r["kec_code"]: r for r in csv.DictReader(open(KEC_CSV, encoding="utf-8"))}
    snap = json.load(open(SNAPSHOT, encoding="utf-8"))
    # Ejaan nama bisa beda spasi ("BURNI TELONG" vs "Bur Ni Telong", "SORIK MARAPI" vs "Sorikmarapi")
    # dan beberapa nama berbeda ("ILE BOLENG" = Ili Boleng, "LEWOTOLO" = Ili Lewotolok); samakan dengan src/lib/ops/zona.ts
    alias = {"ILEBOLENG": "ILIBOLENG", "LEWOTOLO": "ILILEWOTOLOK"}
    kunci = lambda n: (lambda k: alias.get(k, k))("".join(ch for ch in n.upper() if ch.isalnum()))
    nama2kode = {kunci(v["ga_nama_gapi"]): v["ga_code"] for v in snap["volcanoes"]}
    titik = list(csv.DictReader(open(RENCANA, encoding="utf-8")))
    k_per = {}
    for t in titik:
        k_per[t["kec_code"]] = int(t["k"])
    hasil = {}
    for line in open(HASIL, encoding="utf-8"):
        r = json.loads(line)
        if r.get("ok"):
            hasil[(r["kec_code"], r["i"])] = r
    tak_dikenal = set()
    rows = []
    for kode, k in sorted(k_per.items()):
        sampel = [hasil.get((kode, i)) for i in range(k)]
        if any(s is None for s in sampel):
            continue  # belum lengkap, jangan dirangkum setengah
        pop = int(kec[kode]["penduduk"])
        kelas = {1: 0, 2: 0, 3: 0}
        gunung = {}
        for s in sampel:
            ind = int(s.get("indga") or 0)
            if ind in kelas:
                kelas[ind] += 1
                nama = (s.get("gunung") or "").strip().upper()
                kode_g = nama2kode.get(kunci(nama))
                if kode_g is None and nama:
                    tak_dikenal.add(nama)
                if kode_g:
                    gunung[kode_g] = gunung.get(kode_g, 0) + 1
        utama = max(gunung, key=gunung.get) if gunung else None
        s0 = sampel[0]
        rows.append({
            "kec_code": kode,
            "volcano_code": utama or "",
            "penduduk": pop,
            "pop_krb_iii": round(pop * kelas[3] / k),
            "pop_krb_ii": round(pop * kelas[2] / k),
            "pop_krb_i": round(pop * kelas[1] / k),
            "n_sampel": k,
            "n_krb": kelas[1] + kelas[2] + kelas[3],
            "gerakan_tanah": s0.get("gerakan_tanah") or "",
            "gempa": s0.get("gempa") or "",
            "tsunami": s0.get("tsunami") or "",
        })
    with open(PAPARAN, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    print(f"{len(rows)} kecamatan dirangkum ({sum(1 for r in rows if r['n_krb'] > 0)} punya penduduk di KRB) -> {PAPARAN}")
    if tak_dikenal:
        print("nama gunung tidak ada di snapshot:", sorted(tak_dikenal))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "rencana" and len(sys.argv) == 3:
        rencana(sys.argv[2])
    elif cmd == "ambil":
        ambil()
    elif cmd == "rangkum":
        rangkum()
    else:
        sys.exit("pakai: rencana <batas.gdb> | ambil | rangkum")
