"use client";

import { useState } from "react";
import { Camera, Check, CircleDashed, Inbox, Landmark, Loader2, Mountain, Send, X, type LucideIcon } from "lucide-react";
import { Chip, SimChip } from "@/components/ui/bits";
import { HAZARD_VISUAL, fmtDur } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import type { DasborPayload, ReportRow } from "@/components/dasbor/types";

type Lane = "teknis" | "kebutuhan";

const STATUS_VISUAL: Record<string, { label: string; color: string; soft: string; icon: LucideIcon }> = {
  belum: { label: "Belum diperiksa", color: "#52525B", soft: "#F4F4F5", icon: CircleDashed },
  terverifikasi: { label: "Terverifikasi", color: "#fff", soft: "#0F8A5F", icon: Check },
  ditolak: { label: "Ditolak", color: "#9F1239", soft: "#FFE4E6", icon: X },
  perlu_evaluasi_pvmbg: { label: "Evaluasi PVMBG", color: "#5B21B6", soft: "#EDE9FE", icon: Send },
};

const URGENCY_VISUAL: Record<ReportRow["urgency"], { label: string; color: string }> = {
  tinggi: { label: "Mendesak", color: "#DC2626" },
  sedang: { label: "Sedang", color: "#F59E0B" },
  rendah: { label: "Rendah", color: "#3B82F6" },
};

const LANE_META: Record<Lane, { label: string; icon: LucideIcon; actions: Array<{ status: string; label: string; needsNote?: boolean }> }> = {
  teknis: {
    label: "Teknis · ESDM",
    icon: Mountain,
    actions: [
      { status: "terverifikasi", label: "Terverifikasi" },
      { status: "perlu_evaluasi_pvmbg", label: "Evaluasi PVMBG", needsNote: true },
      { status: "ditolak", label: "Tolak", needsNote: true },
    ],
  },
  kebutuhan: {
    label: "Kebutuhan · Pemda",
    icon: Landmark,
    actions: [
      { status: "terverifikasi", label: "Terverifikasi" },
      { status: "ditolak", label: "Tolak", needsNote: true },
    ],
  },
};

function LanePill({ lane, status, mine }: { lane: Lane; status: string; mine: boolean }) {
  const s = STATUS_VISUAL[status] ?? STATUS_VISUAL.belum;
  const L = LANE_META[lane];
  return (
    <div className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${mine ? "border-[#141417]/15 bg-white" : "border-transparent bg-[#FAFAF9]"}`}>
      <L.icon className="h-3.5 w-3.5 shrink-0 text-[#71717A]" />
      <span className="text-[11px] font-bold text-[#71717A]">{L.label}</span>
      <Chip color={s.color} soft={s.soft} icon={s.icon} className="ml-auto">
        {s.label}
      </Chip>
    </div>
  );
}

function ReportCard({ r, lane, nowMs, onDone }: { r: ReportRow; lane: Lane; nowMs: number; onDone: () => void }) {
  const mine = r[lane];
  const [editing, setEditing] = useState(mine.status === "belum");
  const [pending, setPending] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hz = HAZARD_VISUAL[r.hazard] ?? HAZARD_VISUAL.VOLCANO;
  const urg = URGENCY_VISUAL[r.urgency];
  const meta = LANE_META[lane];
  const ago = (nowMs - new Date(r.createdAt).getTime()) / 60_000;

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
    <article className="flex flex-col rounded-2xl border border-[#E6E4DF] bg-white" style={{ borderTop: `4px solid ${urg.color}` }}>
      <div className="flex items-start gap-3 px-4 pt-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white" style={{ backgroundColor: hz.color }}>
          <hz.icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-base font-extrabold text-[#141417]">{r.kecName}</span>
            <span className="text-xs font-medium text-[#71717A]">{shortKabName(r.kabName)}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <Chip color="#fff" soft={urg.color}>
              {urg.label}
            </Chip>
            {r.hasPhoto && <Chip icon={Camera}>Foto</Chip>}
            {r.isSimulation && <SimChip />}
            <span className="text-xs font-semibold text-[#A1A1AA]">{fmtDur(ago)} lalu</span>
          </div>
        </div>
      </div>

      <div className="flex gap-3 px-4 pt-2">
        <p className="flex-1 text-sm leading-snug text-[#27272A]">{r.summary}</p>
        {r.hasPhoto && (
          <a href={`/api/laporan/${r.id}/foto`} target="_blank" rel="noopener noreferrer" className="shrink-0" title="Buka foto">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/laporan/${r.id}/foto`} alt="Foto laporan" loading="lazy" className="h-16 w-16 rounded-xl border border-[#E6E4DF] object-cover" />
          </a>
        )}
      </div>
      {r.needs.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-4 pt-2">
          {r.needs.map((n) => (
            <Chip key={n} color="#1E40AF" soft="#DBEAFE">
              {n}
            </Chip>
          ))}
        </div>
      )}

      <div className="mt-3 space-y-1.5 px-4">
        <LanePill lane={lane} status={mine.status} mine />
        <LanePill lane={lane === "teknis" ? "kebutuhan" : "teknis"} status={r[lane === "teknis" ? "kebutuhan" : "teknis"].status} mine={false} />
        {mine.catatan && !editing && <p className="px-1 text-xs italic text-[#71717A]">“{mine.catatan}”</p>}
      </div>

      <div className="mt-auto px-4 pb-3 pt-3">
        {editing ? (
          <div className="space-y-2">
            {pending && (
              <input
                autoFocus
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={pending === "ditolak" ? "Alasan ditolak" : "Apa yang perlu dievaluasi"}
                className="w-full rounded-xl border border-[#DDDAD3] px-3 py-2 text-sm outline-none focus:border-[#141417]"
              />
            )}
            {error && <div className="rounded-lg bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-700">{error}</div>}
            <div className="flex gap-1.5">
              {meta.actions.map((a, i) => {
                const active = pending === a.status;
                const primary = i === 0;
                const disabled = busy || mine.status === a.status || (active && note.trim().length < 3);
                return (
                  <button
                    key={a.status}
                    type="button"
                    disabled={disabled}
                    onClick={() => choose(a)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-extrabold transition disabled:opacity-40 ${
                      primary ? "flex-1 bg-[#0F8A5F] text-white hover:bg-[#0B6E4B]" : active ? "bg-[#141417] text-white" : "border border-[#E6E4DF] text-[#3F3F46] hover:bg-[#FAF9F7]"
                    }`}
                  >
                    {busy && active && <Loader2 className="h-4 w-4 animate-spin" />}
                    {active ? "Kirim" : a.label}
                  </button>
                );
              })}
              {mine.status !== "belum" && (
                <button type="button" onClick={() => setEditing(false)} className="rounded-xl px-2 text-sm font-semibold text-[#71717A]">
                  Batal
                </button>
              )}
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setEditing(true)} className="text-xs font-bold text-[#71717A] underline-offset-2 hover:underline">
            Ubah keputusan
          </button>
        )}
      </div>
    </article>
  );
}

export default function VerifikasiPanel({ data, onChanged }: { data: DasborPayload; onChanged: () => void }) {
  const lane = data.lane;
  const [filter, setFilter] = useState<"perlu" | "semua">("perlu");
  const nowMs = new Date(data.generatedAt).getTime();
  const pending = data.reports.filter((r) => r[lane].status === "belum");
  const shown = filter === "perlu" ? pending : data.reports;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "perlu", label: "Perlu diperiksa", n: pending.length },
            { id: "semua", label: "Semua laporan", n: data.reports.length },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`flex items-center gap-2 rounded-xl border-2 px-3 py-1.5 text-sm font-bold transition ${
              filter === f.id ? "border-[#141417] bg-[#141417] text-white" : "border-[#E6E4DF] bg-white text-[#3F3F46]"
            }`}
          >
            {f.label}
            <span className={`rounded-full px-1.5 text-xs tabular-nums ${filter === f.id ? "bg-white/20" : "bg-[#F4F4F5]"}`}>{f.n}</span>
          </button>
        ))}
        <span className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-[#71717A]">
          {lane === "teknis" ? <Mountain className="h-4 w-4" /> : <Landmark className="h-4 w-4" />}
          Anda memeriksa {lane === "teknis" ? "sisi teknis geologi" : "sisi kebutuhan warga"}
        </span>
      </div>

      {shown.length === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#D4D0C8] text-[#71717A]">
          <Inbox className="h-7 w-7" />
          <span className="text-sm font-semibold">{filter === "perlu" ? "Semua laporan sudah diperiksa" : "Belum ada laporan lapangan"}</span>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((r) => (
            <ReportCard key={`${r.id}:${r[lane].status}`} r={r} lane={lane} nowMs={nowMs} onDone={onChanged} />
          ))}
        </div>
      )}
    </div>
  );
}
