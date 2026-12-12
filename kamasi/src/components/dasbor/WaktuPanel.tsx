"use client";

import { useState } from "react";
import { Check, ChevronDown, Hourglass, PhoneOff, Radio, Scale, Siren, Timer, TriangleAlert, Trophy, Zap } from "lucide-react";
import { Chip, SimChip, StageStepper } from "@/components/ui/bits";
import { LATE_COLOR, PROGRESS_COLOR, STAGES, TIER_VISUAL, fmtDur } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import type { DasborPayload, DasborRow, KabSummary } from "@/components/dasbor/types";

// Gradasi hijau (makin tua makin maju) agar tidak tertukar dengan warna tingkat R (merah/kuning/biru)
const STAGE_FILL = ["#8A8A93", "#4CA585", "#22875F", "#0B5E41"];

/** Corong T0→T3: berapa wilayah mencapai tiap tahap + median waktu sejak terbit. */
function StageFunnel({ data }: { data: DasborPayload }) {
  const rows = data.byKab.flatMap((k) => k.rows).filter((r) => r.hasContact);
  const reached = [rows.length, rows.filter((r) => r.d1 !== null).length, rows.filter((r) => r.d2 !== null).length, rows.filter((r) => r.d3 !== null).length];
  const med = [null, data.durations.t1.median, data.durations.t2.median, data.durations.t3.median];
  return (
    <div className="flex items-start justify-between gap-1 rounded-2xl border border-[#E6E4DF] bg-white px-4 py-4 sm:px-6">
      {STAGES.map((s, i) => (
        <div key={s.id} className={`flex items-start ${i < STAGES.length - 1 ? "flex-1" : ""}`}>
          <div className="flex min-w-[72px] flex-col items-center text-center">
            <div
              className="flex h-14 w-14 items-center justify-center rounded-full text-2xl font-extrabold tabular-nums text-white shadow-sm sm:h-16 sm:w-16 sm:text-3xl"
              style={{ backgroundColor: STAGE_FILL[i] }}
            >
              {reached[i]}
            </div>
            <div className="mt-1.5 text-sm font-bold text-[#27272A]">{s.label}</div>
            <div className="text-xs font-semibold tabular-nums text-[#71717A]">{i === 0 ? "terkirim" : med[i] !== null ? `median ${fmtDur(med[i])}` : "–"}</div>
          </div>
          {i < STAGES.length - 1 && (
            <div className="mt-7 h-1.5 flex-1 rounded-full sm:mt-8" style={{ background: `linear-gradient(90deg, ${STAGE_FILL[i]}, ${STAGE_FILL[i + 1]})`, opacity: 0.45 }} />
          )}
        </div>
      ))}
    </div>
  );
}

function MiniTile({ icon: Icon, value, label, color, title }: { icon: typeof Timer; value: string | number; label: string; color: string; title?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#E6E4DF] bg-white px-3 py-2.5" title={title}>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: color + "1A", color }}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="leading-tight">
        <div className="text-2xl font-extrabold tabular-nums" style={{ color }}>
          {value}
        </div>
        <div className="text-xs font-semibold text-[#52525B]">{label}</div>
      </div>
    </div>
  );
}

function StageBar({ k }: { k: KabSummary }) {
  const parts = [
    ...STAGES.map((s, i) => ({ n: k.stages[s.id], color: STAGE_FILL[i], label: s.label })),
    { n: k.noContact, color: "#E4E4E7", label: "Tanpa kontak" },
  ].filter((p) => p.n > 0);
  return (
    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F4F4F5]">
      {parts.map((p) => (
        <div key={p.label} style={{ width: `${(p.n / k.total) * 100}%`, backgroundColor: p.color }} title={`${p.label}: ${p.n}`} />
      ))}
    </div>
  );
}

function DurCell({ label, value, late }: { label: string; value: number | null; late?: boolean }) {
  return (
    <div className="w-14 text-center">
      <div className="text-[10px] font-bold uppercase text-[#A1A1AA]">{label}</div>
      <div className="text-sm font-bold tabular-nums" style={{ color: value === null ? "#D4D4D8" : late ? LATE_COLOR : "#27272A" }}>
        {value === null ? "–" : fmtDur(value)}
      </div>
    </div>
  );
}

function KabCard({ k }: { k: KabSummary }) {
  return (
    <div className="rounded-2xl border border-[#E6E4DF] bg-white" style={{ borderLeft: `5px solid ${k.overdue > 0 ? LATE_COLOR : k.stages.T3 === k.total ? PROGRESS_COLOR : "#E6E4DF"}` }}>
      <div className="flex items-center gap-3 px-4 pb-2 pt-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-base font-extrabold text-[#141417]">{shortKabName(k.kabName)}</span>
            {k.overdue > 0 && (
              <Chip color="#fff" soft={LATE_COLOR} icon={TriangleAlert}>
                {k.overdue} terlambat
              </Chip>
            )}
          </div>
          <StageBar k={k} />
        </div>
        <div className="shrink-0 text-right leading-tight">
          <div className="text-lg font-extrabold tabular-nums text-[#141417]">{k.medianD2 !== null ? fmtDur(k.medianD2) : "–"}</div>
          <div className="text-[10px] font-bold uppercase text-[#A1A1AA]">median tindak</div>
        </div>
      </div>
      <ul className="divide-y divide-[#F4F3EF] border-t border-[#F4F3EF]">
        {k.rows.map((r) => (
          <li key={r.key} className="flex items-center gap-3 px-4 py-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: TIER_VISUAL[r.tier].color }} title={`Tingkat ${TIER_VISUAL[r.tier].label}`} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold text-[#27272A]">{r.kecName}</div>
              {!r.hasContact ? (
                <span className="flex items-center gap-1 text-xs font-semibold text-[#A1A1AA]">
                  <PhoneOff className="h-3 w-3" /> Belum ada kontak
                </span>
              ) : r.escalated && r.d2 === null ? (
                <span className="flex items-center gap-1 text-xs font-semibold text-[#DC2626]">
                  <Siren className="h-3 w-3" /> {r.eskalasiKe ? r.eskalasiKe.replace(/\s*\(eskalasi\)/i, "") : "Eskalasi"}
                </span>
              ) : null}
            </div>
            {r.hasContact && <StageStepper stage={r.stage} overdue={r.overdue} size="sm" />}
            <div className="hidden items-center sm:flex">
              <DurCell label="Terima" value={r.d1} />
              <DurCell label="Tindak" value={r.d2} late={r.lateDone} />
              <DurCell label="Selesai" value={r.d3} />
            </div>
            <div className="w-16 shrink-0 text-right text-xs font-bold tabular-nums" style={{ color: r.overdue ? LATE_COLOR : "#A1A1AA" }}>
              {r.overdue ? fmtDur(r.minutesSinceT0) : ""}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RankCard({
  title,
  icon: Icon,
  color,
  rows,
  value,
  empty,
}: {
  title: string;
  icon: typeof Trophy;
  color: string;
  rows: DasborRow[];
  value: (r: DasborRow) => { text: string; late?: boolean; icon?: typeof Siren };
  empty: string;
}) {
  return (
    <div className="rounded-2xl border border-[#E6E4DF] bg-white">
      <div className="flex items-center gap-2 border-b border-[#F4F3EF] px-4 py-2.5">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ backgroundColor: color + "1A", color }}>
          <Icon className="h-4 w-4" />
        </div>
        <span className="text-sm font-extrabold text-[#141417]">{title}</span>
        <span className="ml-auto text-xs font-bold text-[#A1A1AA]">{rows.length}</span>
      </div>
      {rows.length === 0 ? (
        <div className="px-4 py-4 text-sm font-semibold text-[#A1A1AA]">{empty}</div>
      ) : (
        <ol className="px-2 py-1.5">
          {rows.map((r, i) => {
            const v = value(r);
            return (
              <li key={r.key} className="flex items-center gap-2.5 rounded-xl px-2 py-1.5">
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold"
                  style={{ backgroundColor: i === 0 ? color : "#F4F4F5", color: i === 0 ? "#fff" : "#52525B" }}
                >
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="truncate text-sm font-bold text-[#27272A]">{r.kecName}</div>
                  <div className="truncate text-xs text-[#A1A1AA]">{shortKabName(r.kabName)}</div>
                </div>
                {v.icon && <v.icon className="h-4 w-4 shrink-0 text-[#DC2626]" />}
                <span className="shrink-0 text-base font-extrabold tabular-nums" style={{ color: v.late ? LATE_COLOR : color }}>
                  {v.text}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

function SensitivityFold({ rows }: { rows: NonNullable<DasborPayload["sensitivity"]> }) {
  const [open, setOpen] = useState(false);
  const groupLabel = { skala: "Nilai zona", jangkar: "Jangkar", ambang: "Ambang tingkat" } as const;
  return (
    <div className="rounded-2xl border border-[#E6E4DF] bg-white">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 px-4 py-3">
        <Scale className="h-4 w-4 text-[#52525B]" />
        <span className="text-sm font-extrabold text-[#27272A]">Uji sensitivitas skor</span>
        <span className="text-xs font-semibold text-[#A1A1AA]">urutan antrean bila konvensi diganti</span>
        <ChevronDown className={`ml-auto h-4 w-4 text-[#71717A] transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="border-t border-[#F4F3EF] px-4 py-3">
          <div className="grid grid-cols-[110px_1fr_90px_80px] items-center gap-x-3 gap-y-2 text-sm">
            <span className="text-[10px] font-bold uppercase text-[#A1A1AA]">Diubah</span>
            <span className="text-[10px] font-bold uppercase text-[#A1A1AA]">Kesamaan urutan (Kendall τ)</span>
            <span className="text-[10px] font-bold uppercase text-[#A1A1AA]">Nilai</span>
            <span className="text-right text-[10px] font-bold uppercase text-[#A1A1AA]">Pindah tingkat</span>
            {rows.map((r) => {
              const tau = r.tau ?? 0;
              return (
                <div key={r.id} className="contents">
                  <span className="font-semibold text-[#3F3F46]">{groupLabel[r.group]}</span>
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#F4F4F5]">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(0, tau) * 100}%`, backgroundColor: tau >= 0.9 ? PROGRESS_COLOR : tau >= 0.7 ? "#F59E0B" : LATE_COLOR }} />
                    </div>
                    <span className="w-10 text-right font-bold tabular-nums">{r.tau === null ? "–" : r.tau.toFixed(2).replace(".", ",")}</span>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-[#71717A]">{r.label}</span>
                  <span className="text-right font-bold tabular-nums text-[#27272A]">
                    {r.tierChanged}/{r.total}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function WaktuPanel({ data }: { data: DasborPayload }) {
  const t = data.totals;
  const lag = data.magmaLag;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#52525B]">Terbit sampai selesai</h2>
        <SimChip />
      </div>
      <StageFunnel data={data} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <MiniTile icon={Timer} value={t.denganT2 > 0 ? `${t.dalamTau}/${t.denganT2}` : "–"} label="Ditindak dalam τ" color={PROGRESS_COLOR} />
        <MiniTile icon={Hourglass} value={t.terlambat} label="Terlambat" color={LATE_COLOR} />
        <MiniTile icon={Siren} value={t.eskalasi} label="Dieskalasi" color="#B91C1C" />
        <MiniTile icon={PhoneOff} value={t.tanpaKontak} label="Tanpa kontak" color="#71717A" />
        <MiniTile
          icon={Radio}
          value={lag.n > 0 ? fmtDur(lag.median) : "–"}
          label={lag.n > 0 ? `Jeda MAGMA · ${lag.n} kejadian` : "Jeda MAGMA · belum ada sampel"}
          color="#7C3AED"
          title={`${lag.sumber}. Sampel dikumpulkan saat mode live; bukan penilaian kinerja PVMBG.`}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-2.5">
          {data.byKab.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D4D0C8] px-4 py-10 text-center text-sm font-semibold text-[#71717A]">Belum ada rekomendasi aktif</div>
          ) : (
            data.byKab.map((k) => <KabCard key={k.kabCode} k={k} />)
          )}
        </div>
        <div className="min-w-0 space-y-2.5">
          <RankCard
            title="Cepat tanggap"
            icon={Zap}
            color={PROGRESS_COLOR}
            rows={data.ranking.cepat}
            value={(r) => ({ text: fmtDur(r.d2) })}
            empty="Belum ada tindak lanjut"
          />
          <RankCard title="Sudah selesai" icon={Check} color="#0F766E" rows={data.ranking.selesai} value={(r) => ({ text: fmtDur(r.d3) })} empty="Belum ada yang selesai" />
          <RankCard
            title="Terlambat"
            icon={TriangleAlert}
            color={LATE_COLOR}
            rows={data.ranking.terlambat}
            value={(r) => ({ text: r.overdue ? fmtDur(r.minutesSinceT0) : fmtDur(r.d2), late: true, icon: r.escalated && r.overdue ? Siren : undefined })}
            empty="Tidak ada yang lewat batas waktu"
          />
        </div>
      </div>

      {data.sensitivity && <SensitivityFold rows={data.sensitivity} />}
    </div>
  );
}
