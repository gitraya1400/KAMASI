"use client";

import { useState } from "react";
import { Check, Clock, Landmark, Loader2, Mountain, Send, X, type LucideIcon } from "lucide-react";
import { Lambang } from "@/components/admin/Lambang";
import { BrandIcon, HAZARD_BRAND_ICON } from "@/components/ui/bits";
import { PolaJaring } from "@/components/ui/PolaJaring";
import { HAZARD_VISUAL, fmtDur } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import type { DasborPayload, ReportRow } from "@/components/dasbor/types";

type Lane = "teknis" | "kebutuhan";
type UrgencyFilter = "semua" | ReportRow["urgency"];

const STATUS_TEXT: Record<string, { label: string; short: string; color: string; bg: string; border: string; icon: LucideIcon }> = {
  belum: { label: "Belum diperiksa", short: "Belum", color: "#64748B", bg: "#F7F9FC", border: "#E2E8F0", icon: Clock },
  terverifikasi: { label: "Terverifikasi", short: "Terverifikasi", color: "#15803D", bg: "#ECFDF5", border: "#BBF7D0", icon: Check },
  ditolak: { label: "Ditolak", short: "Ditolak", color: "#DC3F3F", bg: "#FEF2F2", border: "#FECACA", icon: X },
  perlu_evaluasi_pvmbg: { label: "Evaluasi PVMBG", short: "Evaluasi", color: "#2563A6", bg: "#EAF3FA", border: "#BFDBFE", icon: Send },
};

const URGENCY_PILL: Record<ReportRow["urgency"], { label: string; bg: string; text: string; border: string }> = {
  tinggi: { label: "Mendesak", bg: "#FEF2F2", text: "#DC3F3F", border: "#FECACA" },
  sedang: { label: "Sedang", bg: "#FFFBEB", text: "#B45309", border: "#FDE68A" },
  rendah: { label: "Rendah", bg: "#F7F9FC", text: "#334155", border: "#E2E8F0" },
};

const LANE_META: Record<Lane, { label: string; roleName: string; icon: LucideIcon; actions: Array<{ status: string; label: string; needsNote?: boolean }> }> = {
  teknis: {
    label: "Pemeriksaan Teknis (ESDM)",
    roleName: "ESDM",
    icon: Mountain,
    actions: [
      { status: "terverifikasi", label: "Setujui" },
      { status: "perlu_evaluasi_pvmbg", label: "Evaluasi", needsNote: true },
      { status: "ditolak", label: "Tolak", needsNote: true },
    ],
  },
  kebutuhan: {
    label: "Pemeriksaan Kebutuhan (Pemda)",
    roleName: "Pemda",
    icon: Landmark,
    actions: [
      { status: "terverifikasi", label: "Setujui" },
      { status: "ditolak", label: "Tolak", needsNote: true },
    ],
  },
};

/** Kartu laporan bergaya clean: logo kiri atas, badge kanan atas, judul & tag rata kiri, footer status + tombol aksi. */
function ReportCard({ r, lane, nowMs, onDone }: { r: ReportRow; lane: Lane; nowMs: number; onDone: () => void }) {
  const mine = r[lane];
  const otherLane: Lane = lane === "teknis" ? "kebutuhan" : "teknis";
  const [editing, setEditing] = useState(mine.status === "belum");
  const [pending, setPending] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hz = HAZARD_VISUAL[r.hazard] ?? HAZARD_VISUAL.VOLCANO;
  const urg = URGENCY_PILL[r.urgency];
  const meta = LANE_META[lane];
  const ago = (nowMs - new Date(r.createdAt).getTime()) / 60_000;
  const mineVisual = STATUS_TEXT[mine.status] ?? STATUS_TEXT.belum;
  const otherVisual = STATUS_TEXT[r[otherLane].status] ?? STATUS_TEXT.belum;

  const submit = async (status: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/laporan/${r.id}/verifikasi`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, catatan: note }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(j.error || "Gagal menyimpan.");
        return;
      }
      setPending(null);
      setNote("");
      setEditing(false);
      onDone();
    } catch {
      setError("Server tidak dapat dihubungi.");
    } finally {
      setBusy(false);
    }
  };

  const choose = (a: (typeof meta.actions)[number]) => {
    if (a.needsNote && pending !== a.status) {
      setPending(a.status);
      return;
    }
    void submit(a.status);
  };

  return (
    <article className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-5 transition hover:border-[#CBD5E1]">
      {/* Header Kartu: Logo + Nama Kecamatan & Daerah (kiri) | Status Partner & Urgensi (kanan) */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-1.5">
            <Lambang kode={r.kabCode} nama={r.kabName} size={30} />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold leading-snug text-[#17365D]">{r.kecName}</h3>
            <p className="truncate text-xs font-normal text-[#64748B]">
              {shortKabName(r.kabName)}, {fmtDur(ago)} lalu
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1">
          <span
            className="inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium"
            style={{ backgroundColor: urg.bg, color: urg.text, borderColor: urg.border }}
          >
            {urg.label}
          </span>
          {(() => {
            const OtherIcon = otherVisual.icon;
            return (
              <span
                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium"
                style={{ backgroundColor: otherVisual.bg, color: otherVisual.color, borderColor: otherVisual.border }}
                title={LANE_META[otherLane].label}
              >
                <OtherIcon className="h-3 w-3 shrink-0" />
                <span>
                  {LANE_META[otherLane].roleName} {otherVisual.short}
                </span>
              </span>
            );
          })()}
        </div>
      </div>

      {/* Ringkasan Kondisi & Foto Opsional dalam Kotak Halus */}
      <div className="mt-4 flex items-start gap-3 rounded-xl border border-[#F1F5F9] bg-[#F7F9FC] p-3.5">
        <p className="flex-1 text-sm font-normal leading-relaxed text-[#334155]">{r.summary}</p>
        {r.hasPhoto && (
          <a href={`/api/laporan/${r.id}/foto`} target="_blank" rel="noopener noreferrer" className="shrink-0" title="Buka foto laporan">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/laporan/${r.id}/foto`} alt="Foto laporan" loading="lazy" className="h-14 w-14 rounded-lg border border-[#E2E8F0] object-cover" />
          </a>
        )}
      </div>

      {/* Tag Bahaya & Kebutuhan */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#17365D]">
          <BrandIcon name={HAZARD_BRAND_ICON[r.hazard] ?? "gunungApi"} size={16} />
          {hz.label}
        </span>
        {r.needs.map((n) => (
          <span key={n} className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-normal text-[#334155]">
            {n}
          </span>
        ))}
      </div>

      {mine.catatan && !editing && (
        <p className="mt-2.5 text-xs font-normal italic text-[#64748B]">“{mine.catatan}”</p>
      )}

      {/* Garis Pemisah & Footer Aksi */}
      <div className="mt-auto pt-4">
        <div className="border-t border-[#E2E8F0] pt-3.5">
          {editing ? (
            <div className="space-y-3">
              {pending && (
                <input
                  autoFocus
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={pending === "ditolak" ? "Tulis alasan penolakan (min. 3 huruf)" : "Tulis hal yang perlu dievaluasi"}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs font-normal text-[#334155] outline-none focus:border-[#2563A6] focus:bg-white"
                />
              )}
              {error && <div className="rounded-lg bg-[#FEF2F2] px-2.5 py-1.5 text-xs font-normal text-[#DC3F3F]">{error}</div>}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {(() => {
                  const MineIcon = mineVisual.icon;
                  return (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: mineVisual.color }} title={LANE_META[lane].label}>
                      <MineIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>{mineVisual.label}</span>
                    </span>
                  );
                })()}

                <div className="ml-auto flex shrink-0 items-center gap-1.5">
                  {meta.actions.slice(1).map((a) => {
                    const active = pending === a.status;
                    const disabled = busy || mine.status === a.status || (active && note.trim().length < 3);
                    return (
                      <button
                        key={a.status}
                        type="button"
                        disabled={disabled}
                        onClick={() => choose(a)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-medium transition disabled:opacity-40 ${
                          active
                            ? "border-[#DC3F3F] bg-[#DC3F3F] text-white"
                            : "border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#17365D] hover:text-[#17365D]"
                        }`}
                      >
                        {busy && active && <Loader2 className="h-3 w-3 animate-spin" />}
                        {active ? "Kirim" : a.label}
                      </button>
                    );
                  })}
                  {(() => {
                    const primary = meta.actions[0];
                    const disabled = busy || mine.status === primary.status;
                    return (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => choose(primary)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#17365D] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#2563A6] disabled:opacity-40"
                      >
                        {busy && !pending && <Loader2 className="h-3 w-3 animate-spin" />}
                        {primary.label}
                      </button>
                    );
                  })()}
                </div>
              </div>
              {mine.status !== "belum" && (
                <button type="button" onClick={() => setEditing(false)} className="text-xs font-normal text-[#64748B] hover:text-[#17365D]">
                  Batal ubah
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {(() => {
                const MineIcon = mineVisual.icon;
                return (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: mineVisual.color }} title={LANE_META[lane].label}>
                    <MineIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>{mineVisual.label}</span>
                  </span>
                );
              })()}
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="ml-auto shrink-0 rounded-lg bg-[#17365D] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#2563A6]"
              >
                Ubah status
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export default function VerifikasiPanel({ data, onChanged }: { data: DasborPayload; onChanged: () => void }) {
  const lane = data.lane;
  const [filter, setFilter] = useState<"perlu" | "semua">("perlu");
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>("semua");
  const nowMs = new Date(data.generatedAt).getTime();

  const pending = data.reports.filter((r) => r[lane].status === "belum");
  const verifiedCount = data.reports.filter((r) => r[lane].status === "terverifikasi").length;
  const baseList = filter === "perlu" ? pending : data.reports;
  const shown = urgencyFilter === "semua" ? baseList : baseList.filter((r) => r.urgency === urgencyFilter);

  return (
    <div className="space-y-4">
      {/* Chevron Progress Bar 3 Langkah ala Referensi (tanpa shadow & gradient) */}
      <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white sm:grid-cols-3">
        {[
          {
            label: `1. Laporan Masuk (${data.reports.length})`,
            bg: "#17365D",
            text: "#FFFFFF",
            clip: "polygon(0 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 0 100%)",
          },
          {
            label: `2. ${LANE_META[lane].roleName} Periksa (${pending.length})`,
            bg: pending.length > 0 ? "#2563A6" : "#EAF3FA",
            text: pending.length > 0 ? "#FFFFFF" : "#17365D",
            clip: "polygon(0 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 0 100%, 14px 50%)",
          },
          {
            label: `3. Terverifikasi (${verifiedCount})`,
            bg: verifiedCount > 0 ? "#26966F" : "#FFFFFF",
            text: verifiedCount > 0 ? "#FFFFFF" : "#334155",
            clip: "polygon(0 0, 100% 0, 100% 100%, 0 100%, 14px 50%)",
          },
        ].map((step, i) => (
          <div
            key={step.label}
            className={`flex items-center justify-center px-5 py-3 text-center text-xs font-semibold sm:text-sm ${
              i > 0 ? "border-t border-[#E2E8F0] sm:border-t-0 sm:-ml-3.5" : ""
            }`}
            style={{
              backgroundColor: step.bg,
              color: step.text,
              clipPath: step.clip,
            }}
          >
            <span className="truncate">{step.label}</span>
          </div>
        ))}
      </div>

      {/* Toolbar Filter Terpadu: Status (kiri) + Urgensi (kanan) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-2.5">
        <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5">
          {(
            [
              { id: "perlu", label: `Perlu diperiksa (${pending.length})` },
              { id: "semua", label: `Semua (${data.reports.length})` },
            ] as const
          ).map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  active ? "bg-[#17365D] text-white" : "text-[#64748B] hover:text-[#17365D]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-normal text-[#64748B]">Urgensi:</span>
          <div className="inline-flex flex-wrap rounded-lg border border-[#E2E8F0] bg-white p-0.5">
            {(
              [
                { id: "semua", label: "Semua" },
                { id: "tinggi", label: "Mendesak" },
                { id: "sedang", label: "Sedang" },
                { id: "rendah", label: "Rendah" },
              ] as const
            ).map((u) => {
              const active = urgencyFilter === u.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setUrgencyFilter(u.id)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                    active ? "bg-[#EAF3FA] text-[#17365D]" : "text-[#64748B] hover:text-[#334155]"
                  }`}
                >
                  {u.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Daftar Kartu Laporan */}
      {shown.length === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F7F9FC] text-[#64748B]">
          <BrandIcon name="dokumen" size={44} />
          <span className="text-sm font-normal">
            {filter === "perlu" && urgencyFilter === "semua"
              ? "Semua laporan sudah diperiksa."
              : "Tidak ada laporan yang cocok dengan filter ini."}
          </span>
        </div>
      ) : (
        <div data-tour="dasbor-laporan-grid" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((r) => (
            <ReportCard key={`${r.id}:${r[lane].status}`} r={r} lane={lane} nowMs={nowMs} onDone={onChanged} />
          ))}
        </div>
      )}

      {/* Latar Pattern Jaring Halus di Bagian Bawah Panel Verifikasi */}
      <div className="relative overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] px-5 py-4">
        <PolaJaring warna="#2563A6" skala={0.85} className="opacity-[0.1]" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs font-normal text-[#64748B]">
          <div className="flex items-center gap-2.5">
            <BrandIcon name="dokumen" size={26} />
            <span>
              Laporan yang disetujui pada jalur <span className="font-medium text-[#17365D]">{LANE_META[lane].label}</span> akan langsung memperbarui penanda terverifikasi di Peta.
            </span>
          </div>
          <span className="font-medium text-[#17365D]">
            {verifiedCount} dari {data.reports.length} laporan terverifikasi
          </span>
        </div>
      </div>
    </div>
  );
}
