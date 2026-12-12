"use client";

import { BellRing, Eye, PhoneOff, Siren, TriangleAlert } from "lucide-react";
import type { QueueItem } from "@/lib/ops/queue";
import { LateBar, StageStepper } from "@/components/ui/bits";
import { HAZARD_VISUAL, TIER_VISUAL, fmtDur } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";

export default function QueueList({
  items,
  selectedKey,
  onSelect,
}: {
  items: QueueItem[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#D4D0C8] text-[#71717A]">
        <Eye className="h-6 w-6" />
        <span className="text-sm font-semibold">Tidak ada wilayah dalam antrean</span>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {items.map((it, idx) => {
        const tv = TIER_VISUAL[it.tier];
        const hz = HAZARD_VISUAL[it.hazard];
        const header = idx === 0 || items[idx - 1].tier !== it.tier;
        const selected = it.key === selectedKey;
        const d = it.dispatch;
        return (
          <li key={it.key}>
            {header && (
              <div className="mb-1 mt-2 flex items-center gap-2 first:mt-0">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: tv.color }} />
                <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: tv.ink }}>
                  {tv.label}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => onSelect(it.key)}
              className={`group flex w-full items-stretch overflow-hidden rounded-xl border bg-white text-left transition hover:shadow-md ${
                selected ? "ring-2 ring-[#141417]" : ""
              }`}
              style={{ borderColor: it.overdue ? "#FCA5A5" : "#E6E4DF" }}
            >
              <span className="w-1.5 shrink-0" style={{ backgroundColor: tv.color }} />
              <div className="flex min-w-0 flex-1 flex-col gap-2 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <hz.icon className="h-4 w-4 shrink-0" style={{ color: hz.color }} />
                    <span className="truncate text-[15px] font-bold text-[#141417]">{it.kecName}</span>
                    <span className="hidden truncate text-xs text-[#71717A] sm:inline">{shortKabName(it.kabName)}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {it.v && <Eye className="h-4 w-4 text-[#2563EB]" aria-label="Ada laporan terverifikasi" />}
                    {d?.kendala && !d.t2 && <TriangleAlert className="h-4 w-4 text-[#D97706]" aria-label="Ada kendala" />}
                    {d?.escalatedAt && !d.t2 && <Siren className="h-4 w-4 text-[#DC2626]" aria-label="Dieskalasi" />}
                    {d?.pengingatAt && !d.escalatedAt && !d.t2 && <BellRing className="h-4 w-4 text-[#F59E0B]" aria-label="Pengingat terkirim" />}
                    {!d && <PhoneOff className="h-4 w-4 text-[#71717A]" aria-label="Belum ada kontak" />}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <StageStepper stage={it.stage} overdue={it.overdue} size="sm" />
                  <LateBar L={it.L} done={it.stage === "T2" || it.stage === "T3"} className="flex-1" />
                  <span
                    className="w-16 shrink-0 text-right text-xs font-bold tabular-nums"
                    style={{ color: it.overdue ? "#DC2626" : "#52525B" }}
                  >
                    {it.stage === "T2" || it.stage === "T3" ? "✓" : fmtDur(it.minutesSinceT0)}
                  </span>
                </div>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
