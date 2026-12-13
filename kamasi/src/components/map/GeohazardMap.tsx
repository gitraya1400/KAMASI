"use client";

import dynamic from "next/dynamic";
import type { GeohazardMapProps } from "@/components/map/types";

const MapboxMap = dynamic(() => import("@/components/map/MapboxMapAdapter"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[540px] w-full items-center justify-center rounded-2xl border border-[#E2E8F0] bg-[#EAF1F7] text-xs text-[#64748B]">
      Memuat peta Mapbox...
    </div>
  ),
});

export default function GeohazardMap(props: GeohazardMapProps) {
  return <MapboxMap {...props} />;
}
