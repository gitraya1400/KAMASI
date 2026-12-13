"use client";

import { useMemo, useState } from "react";
import {
  BellRing,
  Calendar,
  Clock,
  MapPin,
  PhoneOff,
  Radio,
  Search,
  Timer,
  X,
  type LucideIcon,
} from "lucide-react";
import { Lambang } from "@/components/admin/Lambang";
import { BrandIcon, StageStepper, type BrandIconName } from "@/components/ui/bits";
import { LATE_COLOR, PROGRESS_COLOR, TIER_VISUAL, fmtDur } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import type { DasborPayload, DasborRow, KabSummary } from "@/components/dasbor/types";

type WilayahFilter = "semua" | "terlambat" | "eskalasi" | "selesai";
type TimeFilter = "semua" | "hari_ini" | "tujuh_hari";
type RankTab = "cepat" | "selesai" | "terlambat";

function KpiSummaryCard({
  value,
  label,
  note,
  icon: Icon,
  iconBg,
  iconColor,
  brandIcon,
}: {
  value: string | number;
  label: string;
  note: string;
  icon?: LucideIcon;
  iconBg?: string;
  iconColor?: string;
  brandIcon?: BrandIconName;
}) {
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-3xl font-bold tabular-nums text-[#17365D]">{value}</div>
          <div className="mt-1 text-xs font-bold uppercase tracking-wide text-[#64748B]">{label}</div>
        </div>
        {brandIcon ? (
          <BrandIcon name={brandIcon} size={42} />
        ) : Icon ? (
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
            style={{ backgroundColor: iconBg, color: iconColor }}
          >
            <Icon className="h-5 w-5" />
          </div>
        ) : null}
      </div>
      <div className="mt-3 text-xs font-normal text-[#64748B]">{note}</div>
    </div>
  );
}

/** Kartu Kabupaten/Kota gaya grid proyek (Gambar 3): ringkas, progres jelas, klik untuk rincian kecamatan. */
function KabGridCard({
  k,
  selected,
  onSelect,
}: {
  k: KabSummary;
  selected: boolean;
  onSelect: () => void;
}) {
  const doneCount = k.stages.T3;
  const pctDone = k.total > 0 ? Math.round((doneCount / k.total) * 100) : 0;
  const allDone = k.total > 0 && doneCount === k.total && k.overdue === 0;
  const escalatedCount = k.rows.filter((r) => r.escalated && r.d2 === null).length;
  const status = k.overdue > 0
    ? { label: `${k.overdue} terlambat`, dot: "#DC3F3F", bg: "#FEF2F2", text: "#DC3F3F", bar: "#DC3F3F" }
    : allDone
      ? { label: "Selesai", dot: "#26966F", bg: "#ECFDF5", text: "#15803D", bar: "#26966F" }
      : { label: "Berjalan", dot: "#2563A6", bg: "#EAF3FA", text: "#17365D", bar: "#2563A6" };

  const latestT0 = k.rows.reduce<string | null>((acc, r) => (!acc || r.t0 > acc ? r.t0 : acc), null);
  const dateLabel = latestT0
    ? new Date(latestT0).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
    : "–";

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full flex-col rounded-xl border bg-white p-4 text-left transition ${
        selected ? "border-[#17365D] bg-[#F7F9FC]" : "border-[#E2E8F0] hover:border-[#2563A6]"
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: status.dot }} />
          <Lambang kode={k.kabCode} nama={k.kabName} size={24} />
          <span className="truncate text-sm font-semibold text-[#17365D]">{shortKabName(k.kabName)}</span>
        </div>
        <span className="shrink-0 text-xs font-normal text-[#64748B]">{selected ? "Tutup" : "Rincian"}</span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span
          className="inline-block rounded-md px-2 py-0.5 text-[11px] font-medium"
          style={{ backgroundColor: status.bg, color: status.text }}
        >
          {status.label}
        </span>
        {escalatedCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-md bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium text-[#B45309]">
            <BellRing className="h-3 w-3" />
            Dieskalasi ke Provinsi
          </span>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2.5">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E2E8F0]">
          <div className="h-full rounded-full" style={{ width: `${pctDone}%`, backgroundColor: status.bar }} />
        </div>
        <span className="text-xs font-medium tabular-nums text-[#64748B]">{pctDone}%</span>
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5 text-xs font-normal text-[#64748B]">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <Calendar className="h-3.5 w-3.5 text-[#94A3B8]" />
          {dateLabel}
        </span>
        <span className="inline-flex items-center gap-1 tabular-nums">
          <MapPin className="h-3.5 w-3.5 text-[#94A3B8]" />
          {doneCount}/{k.total} kec
        </span>
      </div>
    </button>
  );
}

function KabDetailTable({ k, onClose }: { k: KabSummary; onClose: () => void }) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#CBDCEB] bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F7F9FC] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Lambang kode={k.kabCode} nama={k.kabName} size={26} />
          <div>
            <h3 className="text-sm font-semibold text-[#17365D]">Rincian Kecamatan di {shortKabName(k.kabName)}</h3>
            <p className="text-xs font-normal text-[#64748B]">
              {k.medianD2 !== null ? `Rata-rata waktu tindak: ${fmtDur(k.medianD2)}` : "Belum ada tindak lanjut"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#64748B] hover:text-[#17365D]"
        >
          <X className="h-3.5 w-3.5" />
          Tutup
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F7F9FC]/60 text-xs font-medium text-[#64748B]">
              <th className="px-4 py-2.5">Kecamatan</th>
              <th className="px-3 py-2.5">Prioritas</th>
              <th className="px-3 py-2.5">Tahap</th>
              <th className="px-3 py-2.5 text-right">Diterima</th>
              <th className="px-3 py-2.5 text-right">Ditindak</th>
              <th className="px-4 py-2.5 text-right">Status Waktu</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {k.rows.map((r) => (
              <tr key={r.key} className="hover:bg-[#F7F9FC]/60">
                <td className="px-4 py-2.5">
                  <div className="font-medium text-[#334155]">{r.kecName}</div>
                  {!r.hasContact ? (
                    <div className="text-xs font-normal text-[#64748B]">Belum ada kontak daerah</div>
                  ) : r.escalated && r.d2 === null ? (
                    <div className="text-xs font-normal text-[#DC3F3F]">
                      Dieskalasi ke {r.eskalasiKe ? r.eskalasiKe.replace(/\s*\(eskalasi\)/i, "") : "atasan"}
                    </div>
                  ) : r.kendala ? (
                    <div className="max-w-[240px] truncate text-xs font-normal text-[#64748B]">Kendala: {r.kendala}</div>
                  ) : null}
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className="inline-block rounded-full px-2 py-0.5 text-xs font-medium"
                    style={{ backgroundColor: TIER_VISUAL[r.tier].soft, color: TIER_VISUAL[r.tier].ink }}
                  >
                    {TIER_VISUAL[r.tier].label}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  {r.hasContact ? <StageStepper stage={r.stage} overdue={r.overdue} size="sm" /> : <span className="text-xs text-[#64748B]">–</span>}
                </td>
                <td className="px-3 py-2.5 text-right text-xs font-normal tabular-nums text-[#334155]">
                  {r.d1 !== null ? fmtDur(r.d1) : "–"}
                </td>
                <td
                  className="px-3 py-2.5 text-right text-xs font-normal tabular-nums"
                  style={{ color: r.lateDone ? LATE_COLOR : "#334155" }}
                >
                  {r.d2 !== null ? fmtDur(r.d2) : "–"}
                </td>
                <td className="px-4 py-2.5 text-right text-xs font-medium tabular-nums">
                  {r.overdue ? (
                    <span className="text-[#DC3F3F]">Lewat {fmtDur(r.minutesSinceT0)}</span>
                  ) : r.d3 !== null ? (
                    <span className="text-[#26966F]">Selesai ({fmtDur(r.d3)})</span>
                  ) : r.hasContact ? (
                    <span className="font-normal text-[#64748B]">Batas {fmtDur(r.tauMenit)}</span>
                  ) : (
                    <span className="font-normal text-[#64748B]">–</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Panel Bawah 1: Kecepatan Respon Pemda (fokus pada durasi waktu sejak rekomendasi terbit). */
function ResponseSpeedPanel({ data }: { data: DasborPayload }) {
  const rows = data.byKab.flatMap((k) => k.rows).filter((r) => r.hasContact);
  const total = rows.length;
  const lag = data.magmaLag;

  const items = [
    {
      label: "Hingga Diterima",
      count: rows.filter((r) => r.d1 !== null).length,
      median: data.durations.t1.median,
      color: "#2563A6",
    },
    {
      label: "Hingga Ditindaklanjuti",
      count: rows.filter((r) => r.d2 !== null).length,
      median: data.durations.t2.median,
      color: "#168C8C",
    },
    {
      label: "Hingga Selesai",
      count: rows.filter((r) => r.d3 !== null).length,
      median: data.durations.t3.median,
      color: "#26966F",
    },
  ];

  return (
    <section className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BrandIcon name="pengaturan" size={24} />
          <h2 className="text-sm font-bold uppercase tracking-wide text-[#17365D]">Kecepatan Respon</h2>
        </div>
        <span className="text-xs font-normal text-[#64748B]">rata-rata sejak terbit</span>
      </div>

      <ul className="mt-4 divide-y divide-[#F1F5F9]">
        {items.map((item) => (
          <li key={item.label} className="flex items-center justify-between gap-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <Timer className="h-4 w-4 shrink-0" style={{ color: item.color }} />
              <div className="min-w-0">
                <div className="text-sm font-medium text-[#334155]">{item.label}</div>
                <div className="text-xs font-normal text-[#64748B]">
                  {item.count} dari {total} wilayah berkontak
                </div>
              </div>
            </div>
            <span className="shrink-0 text-base font-bold tabular-nums text-[#17365D]">
              {item.median !== null ? fmtDur(item.median) : "–"}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-auto pt-4">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#334155]">
            <Radio className="h-4 w-4 shrink-0 text-[#168C8C]" />
            <span className="font-normal">Jeda data MAGMA</span>
          </div>
          <span className="font-semibold tabular-nums text-[#17365D]">
            {lag.n > 0 ? `${fmtDur(lag.median)} (${lag.n} kejadian)` : "Menunggu live"}
          </span>
        </div>
      </div>
    </section>
  );
}

/** Panel Bawah 2: Ringkasan Status Wilayah (Grafik Batang Mendatar). */
function StatusChartCard({ data }: { data: DasborPayload }) {
  const counts = useMemo(() => {
    const c = { T3: 0, T2: 0, T1: 0, T0: 0, noContact: 0 };
    for (const k of data.byKab) {
      c.T3 += k.stages.T3;
      c.T2 += k.stages.T2;
      c.T1 += k.stages.T1;
      c.T0 += k.stages.T0;
      c.noContact += k.noContact;
    }
    return c;
  }, [data.byKab]);

  const rows = [
    { id: "T3", label: "Selesai", value: counts.T3, color: "#26966F" },
    { id: "T2", label: "Ditindaklanjuti", value: counts.T2, color: "#168C8C" },
    { id: "T1", label: "Diterima", value: counts.T1, color: "#2563A6" },
    { id: "T0", label: "Baru terbit", value: counts.T0, color: "#17365D" },
    { id: "noContact", label: "Tanpa kontak", value: counts.noContact, color: "#94A3B8" },
  ];

  const total = rows.reduce((sum, s) => sum + s.value, 0);

  return (
    <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BrandIcon name="analitik" size={24} />
          <h2 className="text-sm font-bold uppercase tracking-wide text-[#17365D]">Sebaran Status</h2>
        </div>
        <span className="text-xs font-normal tabular-nums text-[#64748B]">{total} wilayah</span>
      </div>

      <div className="mt-4 space-y-3">
        {rows.map((r) => {
          const pct = total > 0 ? Math.round((r.value / total) * 100) : 0;
          return (
            <div key={r.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: r.color }} />
                  <span className="font-normal text-[#334155]">{r.label}</span>
                </div>
                <span className="tabular-nums">
                  <span className="font-medium text-[#17365D]">{r.value}</span>
                  <span className="ml-1 font-normal text-[#64748B]">({pct}%)</span>
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: r.color }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Panel Bawah 3: Peringkat Respon Wilayah (gaya Team Activity di Gambar 3). */
function RankingPanel({ data }: { data: DasborPayload }) {
  const [tab, setTab] = useState<RankTab>("cepat");

  const config: Record<
    RankTab,
    { label: string; rows: DasborRow[]; empty: string; color: string; format: (r: DasborRow) => string }
  > = {
    cepat: {
      label: "Tercepat",
      rows: data.ranking.cepat,
      empty: "Belum ada tindak lanjut.",
      color: PROGRESS_COLOR,
      format: (r) => fmtDur(r.d2),
    },
    selesai: {
      label: "Selesai",
      rows: data.ranking.selesai,
      empty: "Belum ada yang selesai.",
      color: "#168C8C",
      format: (r) => fmtDur(r.d3),
    },
    terlambat: {
      label: "Terlambat",
      rows: data.ranking.terlambat,
      empty: "Semua sesuai batas waktu.",
      color: LATE_COLOR,
      format: (r) => (r.overdue ? fmtDur(r.minutesSinceT0) : fmtDur(r.d2)),
    },
  };

  const cur = config[tab];

  return (
    <aside className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BrandIcon name="target" size={24} />
          <h2 className="text-sm font-bold uppercase tracking-wide text-[#17365D]">Peringkat Respon</h2>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-[#F7F9FC] p-1">
        {(["cepat", "selesai", "terlambat"] as const).map((id) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-md px-2 py-1 text-xs font-medium transition ${
                active ? "border border-[#E2E8F0] bg-white text-[#17365D]" : "text-[#64748B] hover:text-[#17365D]"
              }`}
            >
              {config[id].label} ({config[id].rows.length})
            </button>
          );
        })}
      </div>

      {cur.rows.length === 0 ? (
        <div className="py-8 text-center text-xs font-normal text-[#64748B]">{cur.empty}</div>
      ) : (
        <ol className="mt-3 divide-y divide-[#F1F5F9]">
          {cur.rows.slice(0, 5).map((r) => (
            <li key={r.key} className="flex items-center gap-2.5 py-2">
              <Lambang kode={r.kabCode} nama={r.kabName} size={24} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-[#334155]">{r.kecName}</div>
                <div className="truncate text-xs font-normal text-[#64748B]">{shortKabName(r.kabName)}</div>
              </div>
              <span className="shrink-0 text-xs font-semibold tabular-nums" style={{ color: cur.color }}>
                {cur.format(r)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}

export default function WaktuPanel({ data }: { data: DasborPayload }) {
  const [query, setQuery] = useState("");
  const [wilayahFilter, setWilayahFilter] = useState<WilayahFilter>("semua");
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("semua");
  const [selectedKabCode, setSelectedKabCode] = useState<string | null>(null);

  const t = data.totals;
  const nowMs = new Date(data.generatedAt).getTime();

  const kabTerlambatCount = useMemo(() => data.byKab.filter((k) => k.overdue > 0).length, [data.byKab]);
  const kabEskalasiCount = useMemo(() => data.byKab.filter((k) => k.rows.some((r) => r.escalated && r.d2 === null)).length, [data.byKab]);
  const kabSelesaiCount = useMemo(() => data.byKab.filter((k) => k.stages.T3 === k.total && k.total > 0).length, [data.byKab]);

  const filteredKab = useMemo(() => {
    const q = query.trim().toLowerCase();
    const maxAgeMs = timeFilter === "hari_ini" ? 86_400_000 : timeFilter === "tujuh_hari" ? 7 * 86_400_000 : null;

    return data.byKab.filter((k) => {
      if (wilayahFilter === "terlambat" && k.overdue === 0) return false;
      if (wilayahFilter === "eskalasi" && !k.rows.some((r) => r.escalated && r.d2 === null)) return false;
      if (wilayahFilter === "selesai" && !(k.stages.T3 === k.total && k.total > 0)) return false;
      if (maxAgeMs !== null) {
        const hasRecent = k.rows.some((r) => nowMs - new Date(r.t0).getTime() <= maxAgeMs);
        if (!hasRecent) return false;
      }
      if (!q) return true;
      return (
        k.kabName.toLowerCase().includes(q) ||
        shortKabName(k.kabName).toLowerCase().includes(q) ||
        k.rows.some((r) => r.kecName.toLowerCase().includes(q))
      );
    });
  }, [data.byKab, query, wilayahFilter, timeFilter, nowMs]);

  const selectedKab = useMemo(
    () => filteredKab.find((k) => k.kabCode === selectedKabCode) ?? null,
    [filteredKab, selectedKabCode],
  );

  return (
    <div className="space-y-6">
      {/* Baris Atas: 4 Kartu KPI ala Gambar 3 */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <KpiSummaryCard
          value={t.denganT2 > 0 ? `${t.dalamTau}/${t.denganT2}` : "–"}
          label="Tepat Waktu"
          note="Ditindaklanjuti sesuai batas waktu"
          brandIcon="target"
        />
        <KpiSummaryCard
          value={t.terlambat}
          label="Melewati Batas"
          note="Wilayah yang perlu perhatian segera"
          icon={Clock}
          iconBg={t.terlambat > 0 ? "#FEF2F2" : "#F7F9FC"}
          iconColor={t.terlambat > 0 ? "#DC3F3F" : "#64748B"}
        />
        <KpiSummaryCard
          value={t.eskalasi}
          label="Dieskalasi"
          note="Diteruskan otomatis ke jenjang atas"
          icon={BellRing}
          iconBg={t.eskalasi > 0 ? "#FFFBEB" : "#F7F9FC"}
          iconColor={t.eskalasi > 0 ? "#E99A27" : "#64748B"}
        />
        <KpiSummaryCard
          value={t.tanpaKontak}
          label="Tanpa Kontak"
          note="Kecamatan belum memiliki penerima"
          icon={PhoneOff}
          iconBg="#EAF3FA"
          iconColor="#2563A6"
        />
      </div>

      {/* Ringkasan Analitik: 3 Kolom Sejajar di Atas Wilayah Terdampak */}
      <div className="grid gap-4 lg:grid-cols-3">
        <ResponseSpeedPanel data={data} />
        <StatusChartCard data={data} />
        <RankingPanel data={data} />
      </div>

      {/* Daftar Grid Kartu Kabupaten/Kota + Filter Status & Rentang Waktu */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wide text-[#17365D]">Wilayah Terdampak</h2>
            <p className="text-xs font-normal text-[#64748B]">Pilih kartu kabupaten/kota untuk melihat rincian tiap kecamatan.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari daerah..."
                className="w-full rounded-lg border border-[#E2E8F0] bg-white py-1.5 pl-8 pr-7 text-xs font-normal text-[#334155] placeholder-[#64748B] outline-none focus:border-[#2563A6]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#17365D]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 text-xs">
              {(
                [
                  { id: "semua", label: `Semua (${data.byKab.length})` },
                  { id: "terlambat", label: `Terlambat (${kabTerlambatCount})` },
                  ...(data.scopeLevel === "provinsi" || kabEskalasiCount > 0 ? [{ id: "eskalasi" as const, label: `Dieskalasi (${kabEskalasiCount})` }] : []),
                  { id: "selesai", label: `Selesai (${kabSelesaiCount})` },
                ] as const
              ).map((f) => {
                const active = wilayahFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setWilayahFilter(f.id)}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      active ? "bg-[#17365D] text-white" : "text-[#64748B] hover:text-[#17365D]"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 text-xs">
              {(
                [
                  { id: "semua", label: "Semua waktu" },
                  { id: "hari_ini", label: "24 jam" },
                  { id: "tujuh_hari", label: "7 hari" },
                ] as const
              ).map((tf) => {
                const active = timeFilter === tf.id;
                return (
                  <button
                    key={tf.id}
                    type="button"
                    onClick={() => setTimeFilter(tf.id)}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      active ? "bg-[#EAF3FA] text-[#17365D]" : "text-[#64748B] hover:text-[#17365D]"
                    }`}
                  >
                    {tf.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {filteredKab.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F7F9FC] px-4 py-10 text-center text-sm font-normal text-[#64748B]">
            {data.byKab.length === 0
              ? "Belum ada rekomendasi aktif saat ini."
              : "Tidak ada wilayah yang cocok dengan filter ini."}
          </div>
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredKab.map((k) => (
              <KabGridCard
                key={k.kabCode}
                k={k}
                selected={selectedKabCode === k.kabCode}
                onSelect={() => setSelectedKabCode((prev) => (prev === k.kabCode ? null : k.kabCode))}
              />
            ))}
          </div>
        )}

        {selectedKab && <KabDetailTable k={selectedKab} onClose={() => setSelectedKabCode(null)} />}
      </section>
    </div>
  );
}
