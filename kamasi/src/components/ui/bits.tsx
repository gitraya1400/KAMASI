"use client";

import type { ReactNode } from "react";
import { Check, type LucideIcon } from "lucide-react";
import type { Stage } from "@/lib/ops/queue";
import type { Tier } from "@/lib/siagaops/score";
import { LATE_COLOR, PROGRESS_COLOR, STAGES, STAGE_INDEX, TIER_VISUAL } from "@/components/ui/tokens";

export function Chip({
  children,
  color = "#334155",
  soft = "#F7F9FC",
  icon: Icon,
  title,
  className = "",
}: {
  children: ReactNode;
  color?: string;
  soft?: string;
  icon?: LucideIcon;
  title?: string;
  className?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${className}`}
      style={{ color, backgroundColor: soft }}
    >
      {Icon && <Icon className="h-3.5 w-3.5" />}
      {children}
    </span>
  );
}

export function SimChip() {
  return (
    <Chip color="#92400E" soft="#FEF3C7" title="Data contoh untuk demonstrasi">
      SIMULASI
    </Chip>
  );
}

export function TierBadge({ tier, size = "md" }: { tier: Tier; size?: "sm" | "md" | "lg" }) {
  const v = TIER_VISUAL[tier];
  const cls = size === "lg" ? "px-3 py-1 text-sm" : size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-extrabold uppercase tracking-wide ${cls}`} style={{ color: "#fff", backgroundColor: v.color }}>
      {v.label}
    </span>
  );
}

/** Stepper T0→T3: titik terisi hijau sampai tahap tercapai; merah bila terlambat. */
export function StageStepper({
  stage,
  overdue = false,
  showLabels = false,
  size = "md",
  sub,
}: {
  stage: Stage;
  overdue?: boolean;
  showLabels?: boolean;
  size?: "sm" | "md";
  /** teks kecil di bawah label tiap tahap (mis. jam), sejajar dengan titiknya */
  sub?: string[];
}) {
  const idx = STAGE_INDEX[stage];
  const dot = size === "sm" ? "h-3 w-3" : "h-5 w-5";
  return (
    <div className="flex items-center">
      {STAGES.map((s, i) => {
        const reached = i <= idx;
        const isNext = i === idx + 1;
        const color = reached ? PROGRESS_COLOR : isNext && overdue ? LATE_COLOR : "#D4D4D8";
        return (
          <div key={s.id} className="flex items-center">
            <div className="flex flex-col items-center">
              <div
                className={`${dot} flex items-center justify-center rounded-full ${isNext && overdue ? "animate-pulse" : ""}`}
                style={{
                  backgroundColor: reached ? color : "#fff",
                  border: `2px solid ${color}`,
                }}
                title={s.label}
              >
                {reached && size === "md" && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
              </div>
              {showLabels && (
                <span className="mt-1 text-[11px] font-semibold" style={{ color: reached ? "#14532D" : isNext && overdue ? LATE_COLOR : "#A1A1AA" }}>
                  {s.short}
                </span>
              )}
              {sub && <span className="text-[11px] font-semibold tabular-nums text-[#52525B]">{sub[i] ?? ""}</span>}
            </div>
            {i < STAGES.length - 1 && (
              <div
                className={`${size === "sm" ? "mx-0.5 h-0.5 w-3" : "mx-1 h-1 w-6 sm:w-8"} ${showLabels ? (sub ? "mb-9" : "mb-5") : ""} rounded`}
                style={{ backgroundColor: i < idx ? PROGRESS_COLOR : "#E4E4E7" }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Batang waktu menuju τ. Penuh & merah = lewat batas waktu. */
export function LateBar({ L, done = false, className = "" }: { L: number; done?: boolean; className?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, L)) * 100);
  const color = done ? PROGRESS_COLOR : L >= 1 ? LATE_COLOR : L >= 0.5 ? "#E99A27" : "#94A3B8";
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] ${className}`} title={done ? "Sudah ditindaklanjuti" : `${pct}% dari batas waktu`}>
      <div className="h-full rounded-full transition-all" style={{ width: done ? "100%" : `${pct}%`, backgroundColor: color }} />
    </div>
  );
}

export function KpiTile({
  value,
  label,
  color,
  icon: Icon,
  active = false,
  onClick,
}: {
  value: number | string;
  label: string;
  color: string;
  icon?: LucideIcon;
  active?: boolean;
  onClick?: () => void;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`flex min-w-[140px] flex-1 items-center gap-3 rounded-xl border bg-white px-3.5 py-3 text-left transition ${
        onClick ? "hover:bg-[#F7F9FC]" : ""
      }`}
      style={{ borderColor: active ? color : "#E2E8F0", boxShadow: active ? `0 0 0 2px ${color}33` : undefined }}
    >
      {Icon && (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: color + "1A", color }}>
          <Icon className="h-5 w-5" />
        </div>
      )}
      <div className="min-w-0 leading-tight">
        <div className="text-2xl font-bold tabular-nums" style={{ color }}>
          {value}
        </div>
        <div className="text-xs font-medium text-[#64748B]">{label}</div>
      </div>
    </Comp>
  );
}

export function SourceChip({ number, url }: { number?: string | null; url?: string | null }) {
  const body = (
    <>
      MAGMA Indonesia, PVMBG{number ? ` · ${number}` : ""}
    </>
  );
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#EAF3FA] px-2.5 py-0.5 text-xs font-semibold text-[#17365D] hover:bg-[#DBEAFE]">
      {body} ↗
    </a>
  ) : (
    <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-[#F7F9FC] px-2.5 py-0.5 text-xs font-semibold text-[#334155]">{body}</span>
  );
}
