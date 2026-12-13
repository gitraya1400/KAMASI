"use client";

import type { BasemapMode } from "@/components/map/basemap";

interface BasemapToggleProps {
  mode: BasemapMode;
  onChange: (mode: BasemapMode) => void;
  className?: string;
}

export default function BasemapToggle({ mode, onChange, className = "" }: BasemapToggleProps) {
  return (
    <div
      role="group"
      aria-label="Pilih jenis peta dasar"
      className={`inline-flex items-center rounded-xl border border-[#E2E8F0] bg-white/95 p-0.5 shadow-sm backdrop-blur-xs ${className}`}
    >
      <button
        type="button"
        onClick={() => onChange("standard")}
        aria-pressed={mode === "standard"}
        className={`rounded-[10px] px-2.5 py-1.5 text-xs font-bold transition ${
          mode === "standard"
            ? "bg-[#17365D] text-white"
            : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#17365D]"
        }`}
      >
        Peta
      </button>
      <button
        type="button"
        onClick={() => onChange("satellite")}
        aria-pressed={mode === "satellite"}
        className={`rounded-[10px] px-2.5 py-1.5 text-xs font-bold transition ${
          mode === "satellite"
            ? "bg-[#17365D] text-white"
            : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#17365D]"
        }`}
      >
        Satelit
      </button>
    </div>
  );
}
