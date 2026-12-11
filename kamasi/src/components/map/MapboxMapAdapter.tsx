"use client";

import type { GeohazardMapProps } from "@/components/map/types";

export default function MapboxMapAdapter({
  heightClassName = "h-[540px]",
  volcanoes,
  selectedCoord,
  onCoordinatePick,
}: GeohazardMapProps) {
  const hasToken = Boolean(process.env.NEXT_PUBLIC_MAPBOX_TOKEN);

  return (
    <div
      className={`w-full ${heightClassName} rounded-2xl border border-dashed border-[#F5C29B] bg-[#FFF8F3] p-6 flex flex-col items-center justify-center text-center`}
    >
      <div className="max-w-md space-y-3">
        <span className="inline-block rounded-full bg-[#FFF1E6] px-3 py-1 text-xs font-semibold text-[#C85312] border border-[#F6C8A6]">
          Mapbox Adapter (Siap Migrasi)
        </span>
        <h3 className="text-base font-semibold text-[#141417]">
          Mode Mapbox aktif, {hasToken ? "menunggu instalasi paket mapbox-gl" : "NEXT_PUBLIC_MAPBOX_TOKEN belum diisi"}
        </h3>
        <p className="text-xs text-[#64646E] leading-relaxed">
          Kontrak data ({volcanoes.length} marker gunung api, layer WMS <code>/api/proxy/wms</code>, dan event klik
          koordinat) sudah terhubung ke interface <code>GeohazardMapProps</code>. Untuk kepatuhan open source, gunakan{" "}
          <code>NEXT_PUBLIC_MAP_PROVIDER=leaflet</code>.
        </p>
        {onCoordinatePick && (
          <button
            type="button"
            onClick={() => onCoordinatePick(-0.381, 100.473)}
            className="rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-[#27272A] border border-[#E6E4DF] hover:border-[#D45D18]"
          >
            Uji Callback Koordinat Marapi ({selectedCoord ? `${selectedCoord.lat}, ${selectedCoord.lng}` : "-0.381, 100.473"})
          </button>
        )}
      </div>
    </div>
  );
}
