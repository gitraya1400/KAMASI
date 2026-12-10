# Laporan Audit Keamanan & Dependensi (`docs/SECURITY_AUDIT.md`)

## 1. Hasil Pemindaian Dependensi (`npm audit`)
- **Tanggal Pemeriksaan:** 10 Desember 2026
- **Perintah:** `npm audit`
- **Hasil:** `found 0 vulnerabilities` (0 critical, 0 high, 0 moderate, 0 low).
- *Catatan:* Sebelumnya terdeteksi kerentanan pada `zod <4.6.6` (GHSA-mrhx-c7xc-m3w5), telah diperbaiki dengan pembaruan ke `zod@4.6.7`.

## 2. Daftar Kontrol Keamanan Aplikasi (Pasal 7 Ketentuan Teknis)
1. **Proteksi Kredensial & Rahasia:**
   - `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, `AUTH_SECRET`, dan `PHONE_PEPPER` hanya dimuat di sisi server (`src/lib/env.ts` dengan guard `typeof window !== 'undefined'`).
   - `.env*` dikecualikan di `.gitignore`, sementara `.env.example` tersedia tanpa nilai rahasia.
2. **Akses API MAGMA Server-Only & Rate Limit:**
   - Login guard membatasi `POST /api/login/stakeholder` maksimal 1×/jam dan menyimpan token secara persisten di database.
   - Rate limiter membatasi panggilan `/api/v2/**` maksimal 40 req/menit dan 4.500 req/hari dengan *circuit breaker* otomatis pada HTTP 429/5xx.
3. **Autentikasi, RBAC, & Unggahan Berkas:**
   - Seluruh endpoint staf (`/api/hilir/checkins` GET/PATCH, `/api/hilir/upload` GET/POST, `/api/sync` POST) mewajibkan cookie sesi bertanda tangan HMAC-SHA256 (`HttpOnly`, `SameSite=Lax`) dan pengecekan `Origin`.
   - Unggahan gambar divalidasi ukuran (`≤ 5 MB`) dan **magic bytes** (`JPEG` / `PNG`), diberi nama UUID acak, dan disimpan di direktori `uploads/` di luar webroot `public/`.
4. **Sanitasi Input & Anti-SSRF / Anti-XSS:**
   - Input API divalidasi dengan `zod`.
   - Konten HTML dari `press-release` dan kajian MAGMA dibersihkan ke teks aman (`stripHtmlToText`) dan dirender via React JSX tanpa `dangerouslySetInnerHTML`.
   - Proxy media (`/api/proxy/media`) hanya mengizinkan protokol HTTPS ke host resmi PVMBG/MAGMA (`vsi.esdm.go.id`, `magma.esdm.go.id`, `magma.vsi.esdm.go.id`).
