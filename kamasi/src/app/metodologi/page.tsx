export default function MetodologiPage() {
  const endpoints = [
    ["POST /api/login/stakeholder", "Autentikasi server-only (maks 1x/jam), token disimpan persisten di DB"],
    ["GET /api/v2/volcano/list & list/status-date", "Kamus 69 gunung api, koordinat, tingkat aktivitas & tanggal berlaku"],
    ["GET /api/v2/volcano/var", "Laporan aktivitas berkala (6/24 jam) & teks rekomendasi verbatim PVMBG"],
    ["GET /api/v2/volcano/ven & vona", "Kejadian erupsi (VEN) & notice penerbangan abu vulkanik (VONA)"],
    ["GET /api/v2/press-release & /:route", "Laporan khusus termasuk klarifikasi video hoaks resmi PVMBG"],
    ["GET /api/v2/earthquake-tsunami & ground-movement", "Kajian geologi gempa/tsunami & laporan tanggapan gerakan tanah"],
    ["GET /api/v2/geohazard-dashboard/{rektek,statistics}", "Ringkasan rekomendasi teknis & statistik laporan"],
    ["GET /api/public/geohazard/my-location", "Point-in-polygon lookup zona gunung api, gempa, tsunami, & gerakan tanah (cache 4 desimal)"],
    ["GET /api/public/geohazard/map-layer/wms", "Proxy GeoServer WMS via /api/proxy/wms (version 1.1.1, tiled=true)"],
    ["GET /api/public/cap/feed", "Atom feed publik CAP v1.2 untuk pemantauan VEN/VONA baru"],
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6 text-sm text-slate-300">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-white">Metodologi, Arsitektur Proxy & Kepatuhan Lomba</h1>
        <p className="text-xs text-slate-400">
          Dokumen ringkas tata kelola data Kamasi untuk memastikan transparansi rumus, keamanan API, dan kepatuhan aturan MAGMA API Hackathon 2026.
        </p>
      </div>

      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
        <h2 className="text-base font-bold text-white">1. Arsitektur Proxy Backend & Mode Snapshot</h2>
        <ul className="list-disc pl-5 space-y-1.5 text-xs">
          <li>Seluruh panggilan API MAGMA berjalan <b>eksklusif di sisi server</b> (Next.js Route Handlers & <code>src/lib/magma/client.ts</code>). Token maupun Secret Key tidak pernah dikirim ke browser.</li>
          <li><b>Login Guard:</b> token disimpan di SQLite (<code>api_credentials</code>) dan login dibatasi maksimal 1×/jam.</li>
          <li><b>Rate Limiter & Circuit Breaker:</b> dibatasi ≤ 40 req/menit dan ≤ 4.500 req/hari dengan penundaan otomatis jika menerima HTTP 429/5xx.</li>
          <li><b>Mode Snapshot (<code>DATA_MODE=snapshot</code>):</b> menyimpan salinan data resmi MAGMA di <code>data/snapshot/magma_snapshot.json</code> dan menandai semua tampilan dengan waktu pembaruan agar tetap dapat dinilai secara offline/pasca-kredensial ditutup.</li>
        </ul>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
        <h2 className="text-base font-bold text-white">2. Adapter Peta: Leaflet + OSM sekarang, Siap Migrasi Mapbox</h2>
        <p className="text-xs leading-relaxed">
          Seluruh komponen UI hanya berinteraksi dengan antarmuka <code>GeohazardMapProps</code> di{" "}
          <code>src/components/map/types.ts</code>. Saat ini <code>NEXT_PUBLIC_MAP_PROVIDER=leaflet</code>{" "}
          menggunakan <b>Leaflet (BSD-2) + OpenStreetMap (ODbL)</b> agar 100% open source sesuai Pasal 10 aturan lomba.
          Untuk beralih ke <b>Mapbox</b> di masa depan, cukup lengkapi <code>MapboxMapAdapter.tsx</code>, pasang{" "}
          <code>mapbox-gl</code>, dan set <code>NEXT_PUBLIC_MAP_PROVIDER=mapbox</code> tanpa mengubah kode dashboard maupun API.
        </p>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
        <h2 className="text-base font-bold text-white">3. Rumus Mesin Cek Kabar (T1) & Prioritas Kecamatan (L1–L4)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="rounded-lg bg-slate-950 border border-slate-800 p-3.5 space-y-1.5">
            <div className="font-bold text-amber-300">Cek Kabar Rule-Based (Tanpa LLM Berbayar)</div>
            <p><code>Skor = 0.40 · Lokasi + 0.30 · Waktu + 0.30 · Detail</code></p>
            <p className="text-slate-400">
              Label <b>❌ Bertentangan</b> hanya terbit dari kontradiksi eksplisit (level gunung salah atau cocok laporan klarifikasi hoaks PVMBG). Klaim masa depan masuk kategori <b>ℹ️ Di luar cakupan / prediksi</b>.
            </p>
          </div>
          <div className="rounded-lg bg-slate-950 border border-slate-800 p-3.5 space-y-1.5">
            <div className="font-bold text-emerald-300">Skor Prioritas Tim Sisir & Coverage Gap BPS</div>
            <p><code>Skor = w1·Paparan + w2·DampakVerif + w3·Rentan + w4·Akses + w5·Gap</code></p>
            <p className="text-slate-400">
              Menggabungkan estimasi penduduk terpapar (<code>batas_bawah = penduduk × frac_zona</code>) dengan rasio check-in terverifikasi dan status jalan terputus. Hanya rekomendasi pendukung keputusan admin.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
        <h2 className="text-base font-bold text-white">4. Peta Pemanfaatan Endpoint API MAGMA</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-4">Endpoint MAGMA</th>
                <th className="py-2">Peran dalam Kamasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {endpoints.map(([ep, role]) => (
                <tr key={ep}>
                  <td className="py-2 pr-4 font-mono text-amber-300">{ep}</td>
                  <td className="py-2 text-slate-300">{role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
