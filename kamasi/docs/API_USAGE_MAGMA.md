# Pemanfaatan & Pemetaan API MAGMA di Kamasi

Seluruh panggilan ke API MAGMA dilakukan di server (`src/lib/magma/client.ts`, `src/lib/magma/sync.ts`, `src/app/api/**`) — tidak ada kredensial atau token yang pernah dikirim ke browser.

| Kategori | Endpoint MAGMA | Cara Pakai & Cache | Fitur Kamasi |
|---|---|---|---|
| Auth | `POST /api/login/stakeholder` | Dipanggil maksimal 1×/jam hanya bila token DB kosong/401 | Fondasi semua `/api/v2/**` |
| Gunung Api (Master & Status) | `GET /api/v2/volcano/list`, `/list/status-date` | Disinkronkan terjadwal & disimpan ke tabel `volcanoes` | H1, H2, H6, T1, T3 |
| Laporan Aktivitas Berkala | `GET /api/v2/volcano/var` | Menyimpan rekomendasi verbatim PVMBG ke `var_reports` | H2, T1 |
| Erupsi (VEN) & Penerbangan (VONA) | `GET /api/v2/volcano/ven`, `/vona` | Upsert langsung dari payload list agar hemat kuota | T1, T3, H5 |
| Laporan Khusus | `GET /api/v2/press-release`, `/:route` | Metadata di-fetch dulu; detail HTML diambil selektif untuk klarifikasi hoaks/Sumbar agar tidak menaikkan `hit` secara berlebihan | T1 (klarifikasi hoaks), T3 |
| Gempa & Gerakan Tanah | `GET /api/v2/earthquake-tsunami`, `/ground-movement` | Disimpan di `quake_studies` & `ground_movements` + HTML dibersihkan ke teks aman | H6, T1, T3 |
| Dashboard Ringkas | `GET /api/v2/geohazard-dashboard/{rektek,statistics}` | Disimpan di `kv_cache` | T3 |
| Geospasial | `GET /api/public/geohazard/my-location` | Publik tanpa token, koordinat dibulatkan 4 desimal + cache TTL 7 hari di `mylocation_cache` | H1, H6, L1 |
| Peta WMS | `GET /api/public/geohazard/map-layer/wms` | Diproxy melalui `/api/proxy/wms` (validasi parameter & workspace) | H6 |
| Peringatan Standar CAP | `GET /api/public/cap/feed` | Publik Atom XML sebagai pemicu deteksi VEN/VONA baru | H5, Sync |
