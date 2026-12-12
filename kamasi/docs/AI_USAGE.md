# Penggunaan Asisten AI

Sesuai Bagian 9 Ketentuan Teknis dan Keamanan MAGMA API Hackathon 2026, berikut asisten AI yang dipakai selama pengembangan SIAGA OPS.

| Asisten | Dipakai untuk | Tanggung jawab tim |
|---|---|---|
| Google DeepMind Antigravity (asisten pengodean) | Tahap awal proyek (versi KAMASI): menelaah dokumentasi MAGMA Open API v2, kerangka proxy/cache/pembatas laju, skema awal, adapter peta | Kode ditinjau dan diuji tim |
| Claude Code (Anthropic, model Claude) | Tahap SIAGA OPS (10–13 Des 2026): penyusunan ulang skema dan akses per peran, alur lembar T0–T3 dan eskalasi, skor R/L/V, ekstraktor usulan B dan pemeriksa aturannya, guardrail zona, halaman per peran, uji unit dan ujung-ke-ujung, ekspor snapshot MAGMA, penelusuran sumber data uji mundur, dan draf dokumentasi | Keputusan desain mengikuti `SIAGA_OPS_ULTIMATE_GUIDE.md` milik tim; hasil diuji lewat `npm test`, `npm run test:e2e`, dan uji manual per fase (`CHECKPOINT.md`) |

## Batas penggunaan AI

- **Tidak ada AI saat aplikasi berjalan.** Ekstraksi rekomendasi, usulan B, skor, guardrail zona, dan pesan WhatsApp semuanya aturan tetap (deterministik). Tidak ada panggilan ke layanan AI dari aplikasi.
- **Label set uji emas (M3) tidak dibuat AI.** Kandidat klausa disajikan tanpa tebakan sistem; pelabelan dilakukan anggota tim (belum selesai per 12 Des 2026).
- **Angka tidak dikarang.** Data uji mundur (USGS, BNPB, BPS) dicatat dengan URL sumber per angka; angka tanpa sumber diberi label SIMULASI atau ESTIMASI.
- Selama tahap Claude Code, nilai kredensial MAGMA tidak ditampilkan ke asisten: `.env.local` hanya diubah pada kunci `DATA_MODE` tanpa membaca isi rahasianya.
