import React from "react";

interface Props {
  updatedAtWib: string;
  dataMode?: "live" | "snapshot";
  extraNote?: string;
  compact?: boolean;
}

export default function HazardAttributionFooter({
  updatedAtWib,
  dataMode = "snapshot",
  extraNote,
  compact = false,
}: Props) {
  return (
    <div
      className={`border-t border-[#EAE7E1] text-[#64646E] ${
        compact ? "pt-2.5 mt-2.5 text-[11px]" : "pt-3 mt-3 text-xs"
      } flex flex-wrap items-center justify-between gap-2`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold text-[#27272A]">Sumber: MAGMA Indonesia, PVMBG</span>
        <span className="text-[#C4C4CC]">•</span>
        <span>Diperbarui: {updatedAtWib}</span>
        {dataMode === "snapshot" && (
          <span className="inline-block rounded-md border border-[#F6C8A6] bg-[#FFF1E6] px-1.5 py-0.5 text-[10px] font-semibold text-[#C85312]">
            Mode Snapshot
          </span>
        )}
        {extraNote && <span className="block w-full text-[11px] text-[#C85312] mt-0.5">{extraNote}</span>}
      </div>
      <span className="text-[11px] text-[#787882]">
        SIAGA OPS bukan kanal peringatan resmi dan tidak menerbitkan atau mengubah status bencana.
      </span>
    </div>
  );
}
