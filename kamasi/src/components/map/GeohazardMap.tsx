"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { GeohazardMapProps, MapProviderId } from "@/components/map/types";

const LeafletMap = dynamic(() => import("@/components/map/LeafletMapAdapter"), {
  ssr: false,
  loading: () => (
    <div className="h-[460px] w-full rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-sm text-slate-400">
      Memuat peta interaktif Leaflet + OpenStreetMap...
    </div>
  ),
});

const MapboxMap = dynamic(() => import("@/components/map/MapboxMapAdapter"), {
  ssr: false,
});

interface WrapperProps extends GeohazardMapProps {
  wmsConfigured?: boolean;
  updatedAtWib?: string;
}

export default function GeohazardMap(props: WrapperProps) {
  const configuredProvider: MapProviderId =
    process.env.NEXT_PUBLIC_MAP_PROVIDER === "mapbox" ? "mapbox" : "leaflet";

  const [showVolcanoes, setShowVolcanoes] = useState(props.showVolcanoes ?? true);
  const [showQuakes, setShowQuakes] = useState(props.showQuakes ?? true);
  const [showGroundMovements, setShowGroundMovements] = useState(props.showGroundMovements ?? true);
  const [showShelters, setShowShelters] = useState(props.showShelters ?? true);
  const [showWms, setShowWms] = useState(false);

  const MapImpl = configuredProvider === "mapbox" ? MapboxMap : LeafletMap;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowVolcanoes((v) => !v)}
            className={`px-2.5 py-1 rounded-full border transition ${
              showVolcanoes
                ? "bg-amber-500/20 border-amber-500/50 text-amber-200"
                : "bg-slate-900 border-slate-700 text-slate-400"
            }`}
          >
            Gunung Api ({props.volcanoes.length})
          </button>
          <button
            type="button"
            onClick={() => setShowQuakes((v) => !v)}
            className={`px-2.5 py-1 rounded-full border transition ${
              showQuakes
                ? "bg-blue-500/20 border-blue-500/50 text-blue-200"
                : "bg-slate-900 border-slate-700 text-slate-400"
            }`}
          >
            Kajian Gempa ({props.quakes?.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setShowGroundMovements((v) => !v)}
            className={`px-2.5 py-1 rounded-full border transition ${
              showGroundMovements
                ? "bg-yellow-700/25 border-yellow-600/50 text-yellow-200"
                : "bg-slate-900 border-slate-700 text-slate-400"
            }`}
          >
            Gerakan Tanah ({props.groundMovements?.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setShowShelters((v) => !v)}
            className={`px-2.5 py-1 rounded-full border transition ${
              showShelters
                ? "bg-teal-500/20 border-teal-500/50 text-teal-200"
                : "bg-slate-900 border-slate-700 text-slate-400"
            }`}
          >
            TES Padang ({props.shelters?.length ?? 0})
          </button>
          {props.wmsConfigured && (
            <button
              type="button"
              onClick={() => setShowWms((v) => !v)}
              className={`px-2.5 py-1 rounded-full border transition ${
                showWms
                  ? "bg-rose-500/20 border-rose-500/50 text-rose-200"
                  : "bg-slate-900 border-slate-700 text-slate-400"
              }`}
            >
              Layer WMS PVMBG
            </button>
          )}
        </div>
        <span className="rounded-md bg-slate-800/90 border border-slate-700 px-2 py-1 text-[11px] text-slate-300">
          Adapter: {configuredProvider === "mapbox" ? "Mapbox" : "Leaflet + OSM"} (Siap migrasi Mapbox)
        </span>
      </div>

      <MapImpl
        {...props}
        showVolcanoes={showVolcanoes}
        showQuakes={showQuakes}
        showGroundMovements={showGroundMovements}
        showShelters={showShelters}
        showWmsLayer={showWms}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 px-1">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Lv I Normal</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Lv II Waspada</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-orange-600 inline-block" /> Lv III Siaga</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" /> Lv IV Awas</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-teal-400 inline-block" /> TES (Non-MAGMA)</span>
        </div>
        <span>Klik peta untuk cek risiko koordinat via <code>my-location</code></span>
      </div>
    </div>
  );
}
