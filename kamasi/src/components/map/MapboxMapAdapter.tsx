"use client";

import type { GeohazardMapProps } from "@/components/map/types";

/**
 * Adapter stub untuk migrasi masa depan ke Mapbox GL JS.
 * Cukup pasang `mapbox-gl`, set `NEXT_PUBLIC_MAP_PROVIDER=mapbox` dan
 * `NEXT_PUBLIC_MAPBOX_TOKEN` di environment tanpa mengubah komponen halaman/dashboard.
 *
 * Catatan Kepatuhan Lomba (Pasal 10): selama kompetisi gunakan adapter Leaflet+OSM
 * (100% open source) atau MapLibre GL JS (BSD) kecuali ada izin tertulis panitia untuk Mapbox.
 */
export default function MapboxMapAdapter({
  heightClassName = "h-[460px]",
  volcanoes,
  selectedCoord,
  onCoordinatePick,
}: GeohazardMapProps) {
  const hasToken = Boolean(process.env.NEXT_PUBLIC_MAPBOX_TOKEN);

  return (
    <div
      className={`w-full ${heightClassName} rounded-xl border border-dashed border-amber-500/50 bg-slate-900/90 p-6 flex flex-col items-center justify-center text-center`}
    >
      <div className="max-w-md space-y-3">
        <span className="inline-block rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300 border border-amber-500/30">
          Mapbox Adapter (Siap Migrasi)
        </span>
        <h3 className="text-base font-semibold text-slate-100">
          Mode Mapbox aktif, {hasToken ? "menunggu instalasi paket mapbox-gl" : "NEXT_PUBLIC_MAPBOX_TOKEN belum diisi"}
        </h3>
        <p className="text-xs text-slate-400 leading-relaxed">
          Kontrak data ({volcanoes.length} marker gunung api, layer WMS <code>/api/proxy/wms</code>, dan event klik koordinat)
          sudah terhubung ke interface <code>GeohazardMapProps</code>. Untuk demo lokal atau kepatuhan lisensi open source,
          kembalikan <code>NEXT_PUBLIC_MAP_PROVIDER=leaflet</code>.
        </p>
        {onCoordinatePick && (
          <button
            type="button"
            onClick={() => onCoordinatePick(-0.381, 100.473)}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-200 border border-slate-700 hover:bg-slate-700"
          >
            Uji Callback Koordinat Marapi ({selectedCoord ? `${selectedCoord.lat}, ${selectedCoord.lng}` : "-0.381, 100.473"})
          </button>
        )}
      </div>
    </div>
  );
}
