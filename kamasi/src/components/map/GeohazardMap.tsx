"use client";

import dynamic from "next/dynamic";
import type { GeohazardMapProps, MapProviderId } from "@/components/map/types";

const LeafletMap = dynamic(() => import("@/components/map/LeafletMapAdapter"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[540px] w-full items-center justify-center rounded-2xl border border-[#E6E4DF] bg-[#EEF1F4] text-xs text-[#64646E]">
      Memuat peta operasional Leaflet + OpenStreetMap...
    </div>
  ),
});

const MapboxMap = dynamic(() => import("@/components/map/MapboxMapAdapter"), {
  ssr: false,
});

export default function GeohazardMap(props: GeohazardMapProps) {
  const configuredProvider: MapProviderId =
    process.env.NEXT_PUBLIC_MAP_PROVIDER === "mapbox" ? "mapbox" : "leaflet";

  const MapImpl = configuredProvider === "mapbox" ? MapboxMap : LeafletMap;

  return <MapImpl {...props} />;
}
