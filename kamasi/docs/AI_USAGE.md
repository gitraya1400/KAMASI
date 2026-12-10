# Penggunaan Asisten Kecerdasan Artifisial (AI)

Sesuai **Bagian 9 Ketentuan Teknis dan Keamanan MAGMA API Hackathon 2026**, berikut daftar asisten AI yang digunakan selama pengembangan aplikasi Kamasi beserta perannya:

| Asisten AI | Kegunaan dalam Proyek | Peninjauan & Tanggung Jawab Tim |
|---|---|---|
| Asisten AI Pengodean (Google Deepmind Antigravity) | Membantu menelaah dokumentasi MAGMA Open API v2, menyusun arsitektur proxy/cache/rate-limiter Next.js, merancang skema database, membuat adapter peta Leaflet (siap Mapbox), mengimplementasikan mesin rule-based Cek Kabar, serta menyusun dokumentasi teknis dan pengujian. | Seluruh kode sumber, alur keamanan, validasi input, aturan kepatuhan atribusi, serta logika perhitungan ditinjau, diuji, dan dipahami oleh seluruh anggota tim untuk dipresentasikan saat demonstrasi. |

*Catatan:* Fitur **Cek Kabar (T1)** di dalam aplikasi Kamasi berjalan 100% **rule-based secara deterministik** di atas basis data MAGMA tanpa memanggil LLM/AI generatif saat runtime, sehingga bebas risiko halusinasi maupun ketergantungan API AI berbayar.
