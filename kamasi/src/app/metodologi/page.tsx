import {
  Activity,
  Database,
  FileCheck2,
  GitBranch,
  Layers,
  Map as MapIcon,
  Scale,
  Server,
  ShieldCheck,
} from "lucide-react";

export default function MetodologiPage() {
  const workflowSteps = [
    {
      step: "1 · TERIMA",
      title: "Ingest Otomatis MAGMA",
      desc: "Menarik status gunung api, VAR, VEN, VONA, gerakan tanah, kajian gempa, dan CAP feed melalui proxy server-only + rate limiter.",
    },
    {
      step: "2 · TERJEMAHKAN",
      title: "Lembar A (Resmi) vs B (Usulan)",
      desc: "Teks PVMBG disalin verbatim (A), lalu dipecah secara deterministik tanpa AI menjadi daftar periksa 7 taksonomi berlabel USULAN TIM (B).",
    },
    {
      step: "3 · URUTKAN",
      title: "Skor Prioritas MCDA Ber-Pintu",
      desc: "Tanpa rekomendasi aktif (Pintu=0) tidak ada peringkat. Faktor Z, E, L, V dibobot Rank-Order Centroid + diuji sensitivitas Dirichlet.",
    },
    {
      step: "4 · TERUSKAN",
      title: "Konfirmasi Daerah T0–T3",
      desc: "Kartu tindak lanjut diteruskan ke kontak terdaftar Pemda; penerima mengonfirmasi T1 (diterima), T2 (tindak lanjut), dan T3 (selesai).",
    },
    {
      step: "5 · LACAK",
      title: "Eskalasi & Kolaborasi Relawan",
      desc: "Kartu lewat SLA dieskalasi ke provinsi; laporan relawan diverifikasi ESDM/Pemda lalu ditautkan pada kebutuhan aman di luar zona larangan.",
    },
  ];

  const magmaEndpoints = [
    ["POST /api/login/stakeholder", "Autentikasi server-only (maks 1x/jam), token tersimpan di PostgreSQL."],
    ["GET /api/v2/volcano/list & list/status-date", "Deteksi perubahan status Level I–IV (pemicu T0 & Pintu)."],
    ["GET /api/v2/volcano/var", "Teks rekomendasi resmi PVMBG (Tindakan A verbatim) & riwayat laporan."],
    ["GET /api/v2/volcano/ven & vona", "Kejadian letusan (VEN) & notice penerbangan abu vulkanik (VONA)."],
    ["GET /api/v2/ground-movement & earthquake-tsunami", "Laporan tanggapan gerakan tanah & kajian geologi gempa."],
    ["GET /api/v2/press-release", "Klarifikasi dan siaran pers resmi Badan Geologi / PVMBG."],
    ["GET /api/public/geohazard/my-location", "Lookup kelas zona bahaya per titik (cache 4 desimal)."],
    ["GET /api/public/geohazard/map-layer/wms", "Proxy GeoServer WMS (/api/proxy/wms) + cache aman."],
    ["GET /api/public/cap/feed", "Polling feed CAP v1.2 (interval 60 detik) untuk pemicu nyaris waktu nyata."],
    ["GET /api/v2/volcano/helicorder", "Bukti visual seismogram (P1) melalui proxy media tanpa cache lama."],
  ];

  const regulatoryBasis = [
    ["Indeks Mitigasi Bencana Geologi (IMBG)", "Kerangka nilai: Rekomendasi Teknis (42%) & Sosialisasi/Diseminasi (19%). SIAGA OPS menghasilkan indikator pendukung usulan, tidak menghitung/menggantikan IMBG."],
    ["Permen ESDM No. 15 Tahun 2011", "Empat tingkat aktivitas gunung api (Level I Normal – IV Awas) sebagai dasar Pintu ancaman resmi."],
    ["Permen ESDM No. 11 Tahun 2016", "Klasifikasi Kawasan Rawan Bencana (KRB I, II, III) sebagai struktur faktor Z (skala 1 / 0,67 / 0,33 diuji terhadap 1 / 0,50 / 0,25)."],
    ["Kepmen ESDM No. 1054 Tahun 2000", "Acuan pembagian peran pemda dan pihak terkait dalam mitigasi bencana geologi."],
    ["WorldPop Constrained (CC BY 4.0)", "Estimasi paparan penduduk E yang dinormalkan logaritmik dan selalu ditampilkan dengan label ESTIMASI beserta rentang."],
  ];

  const complianceRows = [
    [
      "Kewenangan & Merek",
      "Tanpa logo PVMBG, Badan Geologi, ESDM, atau BPS. Setiap tampilan memuat 'Sumber: MAGMA Indonesia, PVMBG', waktu WIB, dan pernyataan bukan kanal peringatan resmi.",
    ],
    [
      "Integritas Rekomendasi & Label",
      "Teks PVMBG disalin persis (Tindakan A); daftar periksa diberi label 'Usulan tim, bukan rekomendasi PVMBG' (Tindakan B); seluruh data contoh ditandai SIMULASI / ESTIMASI.",
    ],
    [
      "Keamanan API & Kredensial",
      "Login MAGMA maks 1x/jam, rate limit 40 req/mnt & 4.500 req/hari, circuit breaker, kredensial server-only di .env.local (tidak pernah di frontend atau riwayat git).",
    ],
    [
      "Privasi Laporan Lapangan & Foto",
      "Wajib login RBAC (esdm/pemda/relawan), persetujuan pelapor wajib dicentang, validasi magic bytes JPEG/PNG maks 5 MB, serta penghapusan metadata EXIF otomatis sebelum disimpan.",
    ],
    [
      "Audit Trail & Open Source",
      "Seluruh tindakan manusia (login, konfirmasi T1–T3, eskalasi, verifikasi, kolaborasi) tercatat di tabel audit_logs PostgreSQL. Seluruh stack inti berlisensi terbuka.",
    ],
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6">
      {/* Header */}
      <section className="siaga-hero-card rounded-2xl p-6 text-white">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 px-3 py-1 text-[11px] font-medium">
          <FileCheck2 className="h-3.5 w-3.5" />
          Metodologi, Dasar Regulasi, Arsitektur PostgreSQL/PostGIS &amp; Kepatuhan ESDM
        </div>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
          Arsitektur &amp; Transparansi Metodologi SIAGA OPS
        </h1>
        <p className="mt-2 max-w-4xl text-xs leading-relaxed text-orange-100/85 sm:text-sm">
          SIAGA OPS memangkas dan mengukur jeda waktu antara terbitnya rekomendasi resmi PVMBG (T0) hingga konfirmasi
          tindak lanjut daerah (T1–T3) serta menghubungkan laporan terstruktur relawan ke jalur resmi Pemda &amp; ESDM.
        </p>
      </section>

      {/* 5-Step Core Flow */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-[#F07427]" />
          <h2 className="text-sm font-bold text-white">Alur Inti 5 Langkah SIAGA OPS (Bagian 4)</h2>
        </div>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          {workflowSteps.map((s) => (
            <div key={s.step} className="siaga-panel p-4 flex flex-col">
              <span className="w-fit rounded-md border border-[#E86C24]/40 bg-[#2B1A11] px-2 py-0.5 font-mono text-[10px] font-bold text-[#FF9B5A]">
                {s.step}
              </span>
              <h3 className="mt-2.5 text-xs font-bold text-white">{s.title}</h3>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#9A9AA4]">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Formula MCDA + Regulatory Basis */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="siaga-panel p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-[#F07427]" />
            <h2 className="text-sm font-bold text-white">Formula Skor Prioritas MCDA Ber-Pintu (Bagian 7.4)</h2>
          </div>
          <div className="rounded-xl border border-[#2C2C32] bg-[#0E0E10] p-3 font-mono text-xs text-[#FF9B5A]">
            Skor(wilayah) = Pintu × (0,521·Z + 0,271·E + 0,146·L + 0,063·V)
          </div>
          <ul className="space-y-1.5 text-xs text-[#B4B4BE]">
            <li>• <strong className="text-white">Pintu:</strong> 1 jika ada rekomendasi resmi aktif (Level ≥ II atau GM/Gempa aktif); selain itu 0.</li>
            <li>• <strong className="text-white">Z (Kelas Zona):</strong> Σ(P_k · s_k) / ΣP_k dengan s(KRB III)=1; s(II)=0,67; s(I)=0,33.</li>
            <li>• <strong className="text-white">E (Paparan):</strong> Normalisasi logaritmik ln(1+P) antar wilayah aktif (ESTIMASI WorldPop).</li>
            <li>• <strong className="text-white">L (Lama Belum T2):</strong> min(1, (sekarang − T0) / τ) bila T2 belum tercatat; selain itu 0.</li>
            <li>• <strong className="text-white">V (Verifikasi):</strong> Normalisasi jumlah laporan lapangan terverifikasi yang perlu tindakan.</li>
            <li>• <strong className="text-white">Uji Sensitivitas:</strong> 200 sampel bobot Dirichlet + pembanding bobot sama (0,25) &amp; skala (1; 0,5; 0,25).</li>
          </ul>
        </div>

        <div className="siaga-panel p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#F07427]" />
            <h2 className="text-sm font-bold text-white">Dasar Regulasi &amp; Sumber Data Resmi</h2>
          </div>
          <div className="space-y-2">
            {regulatoryBasis.map(([title, desc]) => (
              <div key={title} className="siaga-subcard p-3 text-xs">
                <div className="font-semibold text-[#FF9B5A]">{title}</div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#A0A0A8]">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* MAGMA Endpoints + PostGIS & Map Adapter */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="siaga-panel p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-[#F07427]" />
            <h2 className="text-sm font-bold text-white">Integrasi Endpoint MAGMA API v2</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#26262A] text-[11px] text-[#8E8E98]">
                  <th className="py-2 pr-3">Endpoint</th>
                  <th className="py-2">Peran di SIAGA OPS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222226]">
                {magmaEndpoints.map(([ep, role]) => (
                  <tr key={ep}>
                    <td className="py-2 pr-3 font-mono text-[11px] text-[#FF9B5A]">{ep}</td>
                    <td className="py-2 text-[11px] text-[#C4C4CC]">{role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4">
          <div className="siaga-panel p-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#F07427]" />
              <h2 className="text-sm font-bold text-white">PostgreSQL 16 + PostGIS 3.4 (Docker)</h2>
            </div>
            <p className="text-xs leading-relaxed text-[#A0A0A8]">
              Seluruh 26 tabel berjalan pada container <code className="text-[#FF9B5A]">postgis/postgis:16-3.4-alpine</code>{" "}
              dengan kolom <code className="text-emerald-300">GEOMETRY(Point, 4326)</code> dan indeks spasial GiST untuk
              kueri KNN gunung api terdekat (<code className="text-white">&lt;-&gt;</code> &amp; <code className="text-white">ST_Distance</code>),
              didukung koneksi pool <code className="text-white">pg</code>, transaksi ACID, advisory lock, dan real-time SSE.
            </p>
            <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#2C2C32] bg-[#1B1B1E] px-2.5 py-1 text-[#D4D4DC]">
                <Activity className="h-3 w-3 text-emerald-400" /> SSE Real-Time EventBus
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#2C2C32] bg-[#1B1B1E] px-2.5 py-1 text-[#D4D4DC]">
                <MapIcon className="h-3 w-3 text-[#F07427]" /> Adapter Peta: Leaflet/OSM → Mapbox Ready
              </span>
            </div>
          </div>

          <div className="siaga-panel p-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-bold text-white">Matriks Kepatuhan Klien ESDM (Bagian 13)</h2>
            </div>
            <div className="space-y-2">
              {complianceRows.map(([k, v]) => (
                <div key={k} className="siaga-subcard p-3 text-xs">
                  <div className="font-semibold text-white">{k}</div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#9A9AA4]">{v}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
