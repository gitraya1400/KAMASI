"use client";

import {
  BellRing,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  PhoneOff,
  RotateCcw,
  Siren,
  TriangleAlert,
} from "lucide-react";
import type { QueueItem, Stage } from "@/lib/ops/queue";
import { BrandIcon, HAZARD_BRAND_ICON, LateBar, StageStepper } from "@/components/ui/bits";
import { TIER_VISUAL, fmtDur } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import { Lambang } from "@/components/admin/Lambang";

const STAGE_DESC: Record<Stage, string> = {
  T0: "Rekomendasi terbit · menunggu diterima",
  T1: "Diterima Pemda · menunggu tindak lanjut",
  T2: "Tindak lanjut awal berjalan",
  T3: "Penanganan selesai",
};

function stageLabel(stage: Stage): string {
  return STAGE_DESC[stage];
}

export default function QueueList({
  items,
  selectedKey,
  onSelect,
  showEventLabel = false,
  hasActiveFilter = false,
  onResetFilter,
}: {
  items: QueueItem[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  /** Tampilkan nama kejadian pada tiap kartu bila sedang menampilkan lebih dari 1 lembar aktif */
  showEventLabel?: boolean;
  hasActiveFilter?: boolean;
  onResetFilter?: () => void;
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-52 flex-col items-center justify-center gap-2.5 px-4 text-center text-[#64748B]">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F1F5F9] text-[#64748B]">
          <Eye className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-semibold text-[#334155]">
            {hasActiveFilter ? "Tidak ada wilayah sesuai filter" : "Belum ada wilayah dalam antrean"}
          </p>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {hasActiveFilter
              ? "Coba ubah filter atau kata kunci pencarian."
              : "Wilayah akan muncul saat ada rekomendasi aktif."}
          </p>
        </div>
        {hasActiveFilter && onResetFilter && (
          <button
            type="button"
            onClick={onResetFilter}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#17365D] transition hover:border-[#2563A6] hover:bg-[#EAF3FA]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset filter
          </button>
        )}
      </div>
    );
  }

  // Hitung jumlah per tingkat agar header grup informatif
  const tierCounts = items.reduce<Record<string, number>>((acc, it) => {
    acc[it.tier] = (acc[it.tier] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <ul className="space-y-2 p-3">
      {items.map((it, idx) => {
        const tv = TIER_VISUAL[it.tier];
        const header = idx === 0 || items[idx - 1].tier !== it.tier;
        const selected = it.key === selectedKey;
        const d = it.dispatch;
        const done = it.stage === "T2" || it.stage === "T3";
        const finished = it.stage === "T3";

        const badges: Array<{
          key: string;
          label: string;
          icon: typeof Eye;
          bg: string;
          fg: string;
        }> = [];
        if (it.v) {
          badges.push({
            key: "v",
            label: it.vCount > 1 ? `Laporan (V) ×${it.vCount}` : "Laporan (V)",
            icon: Eye,
            bg: "#DBEAFE",
            fg: "#1E40AF",
          });
        }
        if (d?.escalatedAt && !d.t2) {
          badges.push({
            key: "esc",
            label: "Dieskalasi",
            icon: Siren,
            bg: "#FEE2E2",
            fg: "#B91C1C",
          });
        } else if (d?.pengingatAt && !d.t2) {
          badges.push({
            key: "rem",
            label: "Pengingat terkirim",
            icon: BellRing,
            bg: "#FEF3C7",
            fg: "#92400E",
          });
        }
        if (d?.kendala && !d.t2) {
          badges.push({
            key: "kendala",
            label: "Ada kendala",
            icon: TriangleAlert,
            bg: "#FEF3C7",
            fg: "#92400E",
          });
        }
        if (!d) {
          badges.push({
            key: "nocontact",
            label: "Kontak belum diatur",
            icon: PhoneOff,
            bg: "#F1F5F9",
            fg: "#475569",
          });
        }

        return (
          <li key={it.key}>
            {header && (
              <div className="mb-1.5 mt-2.5 flex items-center justify-between px-0.5 first:mt-0">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: tv.color }} />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    Prioritas {tv.label}
                  </span>
                </div>
                <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#475569]">
                  {tierCounts[it.tier]}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => onSelect(it.key)}
              className={`group flex w-full flex-col gap-2 rounded-xl border px-3.5 py-2.5 text-left transition ${
                selected
                  ? "border-[#17365D] bg-[#F8FBFF] ring-2 ring-[#17365D]/15"
                  : "border-[#E2E8F0] bg-white hover:border-[#94A3B8] hover:bg-[#FAFBFD]"
              }`}
            >
              {/* Baris 1: Nama wilayah + status waktu */}
              <div className="flex w-full items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-[#0F172A] group-hover:text-[#17365D]">
                        {it.kecName}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#64748B]">
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <Lambang kode={it.kabCode} nama={it.kabName} size={16} />
                        <span className="truncate">{shortKabName(it.kabName)}</span>
                      </span>
                      {showEventLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 truncate font-medium text-[#475569]">
                            <BrandIcon name={HAZARD_BRAND_ICON[it.hazard] ?? "gunungApi"} size={14} />
                            <span className="truncate max-w-[140px]">
                              {it.lembarTitle.replace(/^\[SIMULASI\]\s*/, "")}
                            </span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {finished ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F6EF] px-2 py-0.5 text-[11px] font-bold text-[#0F8A5F]">
                        <CheckCircle2 className="h-3 w-3" />
                        Selesai
                      </span>
                    ) : it.overdue ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#B91C1C]">
                        <Clock className="h-3 w-3" />
                        Lewat · {fmtDur(it.minutesSinceT0)}
                      </span>
                    ) : done ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF3FA] px-2 py-0.5 text-[11px] font-bold text-[#17365D]">
                        Ditindak
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#475569]">
                        <Clock className="h-3 w-3 text-[#64748B]" />
                        {fmtDur(it.minutesSinceT0)}
                      </span>
                    )}
                    <ChevronRight className="h-4 w-4 text-[#CBD5E1] transition group-hover:translate-x-0.5 group-hover:text-[#2563A6]" />
                  </div>
                </div>

                {/* Baris 2: Tahap saat ini + stepper ringkas (bar waktu tipis hanya jika belum T2) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className="font-semibold"
                      style={{ color: finished ? "#0F8A5F" : it.overdue ? "#B91C1C" : "#64748B" }}
                    >
                      {stageLabel(it.stage)}
                    </span>
                    <StageStepper stage={it.stage} overdue={it.overdue} size="sm" />
                  </div>
                  {!done && <LateBar L={it.L} done={false} className="h-1" />}
                </div>

                {/* Baris 3: Penanda tambahan berlabel jelas */}
                {badges.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {badges.map((b) => {
                      const Icon = b.icon;
                      return (
                        <span
                          key={b.key}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold"
                          style={{ backgroundColor: b.bg, color: b.fg }}
                        >
                          <Icon className="h-3 w-3 shrink-0" />
                          {b.label}
                        </span>
                      );
                    })}
                  </div>
                )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
