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
      className={`border-t border-slate-800/90 text-slate-400 ${
        compact ? "pt-2 mt-2 text-[11px]" : "pt-3 mt-3 text-xs"
      } flex flex-wrap items-center justify-between gap-2`}
    >
      <div>
        <span className="font-medium text-slate-300">Sumber: MAGMA Indonesia, PVMBG</span>
        <span className="mx-1.5">•</span>
        <span>Diperbarui: {updatedAtWib}</span>
        {dataMode === "snapshot" && (
          <span className="ml-2 inline-block rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 border border-amber-500/30">
            Mode Snapshot
          </span>
        )}
        {extraNote && <span className="block text-[11px] text-amber-300/90 mt-0.5">{extraNote}</span>}
      </div>
      <span className="text-[11px] text-slate-400">
        Kamasi bukan kanal peringatan resmi PVMBG.
      </span>
    </div>
  );
}
