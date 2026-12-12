# SIAGA OPS

Jalur cepat tindak lanjut rekomendasi mitigasi bencana geologi, berbasis MAGMA Open API v2 (PVMBG). MAGMA API Hackathon 2026.

Aplikasi ada di folder [`kamasi/`](kamasi/). Mulai dari [`kamasi/README.md`](kamasi/README.md):

```bash
cd kamasi
cp .env.example .env.local
docker compose up --build      # buka http://localhost:3000
```

| Dokumen | |
|---|---|
| [`kamasi/README.md`](kamasi/README.md) | Cara menjalankan, halaman per peran, akun demo |
| [`kamasi/docs/METODOLOGI.md`](kamasi/docs/METODOLOGI.md) | Skor, aturan rekomendasi, pengukuran dan hasilnya |
| [`kamasi/docs/`](kamasi/docs/) | Pemakaian API MAGMA, alur data, keamanan, dependensi, penggunaan AI |

SIAGA OPS bukan kanal peringatan resmi dan tidak menerbitkan atau mengubah status bencana. Sumber data kebencanaan: MAGMA Indonesia, PVMBG (Badan Geologi, Kementerian ESDM).
