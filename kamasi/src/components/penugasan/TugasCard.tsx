"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, Minus, Plus, ShieldAlert, UserPlus, X } from "lucide-react";
import { Lambang } from "@/components/admin/Lambang";
import { BrandIcon, WhatsAppIcon } from "@/components/ui/bits";
import { fmtDateTime, fmtDur } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import { PENUGASAN_VISUAL, TUGAS_VISUAL, zonaLabel } from "@/components/penugasan/visual";
import { callApi, type PenugasanView, type RelawanOption, type TugasView } from "@/components/penugasan/types";
import type { WaMessage } from "@/components/penugasan/WaModal";

export const ACTIVE_PENUGASAN = new Set(["diminta", "diterima", "berjalan"]);
const REMOVABLE_BY_PEMDA = new Set(["ditawarkan", "diminta", "diterima"]);

export function getInitials(name: string): string {
  const parts = name.replace(/^(Relawan|Petugas)\s+/i, "").trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function InitialAvatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const cls =
    size === "lg"
      ? "h-12 w-12 text-base"
      : size === "sm"
        ? "h-7 w-7 text-[11px]"
        : "h-8 w-8 text-xs";
  return (
    <span
      title={name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-[#CBDCEB] bg-[#EAF3FA] font-semibold uppercase text-[#17365D] ${cls}`}
    >
      {getInitials(name)}
    </span>
  );
}

/** Tumpukan avatar inisial petugas dengan tooltip nama lengkap. */
export function AvatarStack({ people }: { people: PenugasanView[] }) {
  if (people.length === 0) return <span className="text-xs font-normal text-[#64748B]">Belum ada petugas</span>;
  const shown = people.slice(0, 3);
  const rest = people.length - shown.length;
  return (
    <div className="flex items-center">
      <div className="flex -space-x-1.5">
        {shown.map((p) => (
          <span
            key={p.id}
            title={`${p.relawanName} · ${PENUGASAN_VISUAL[p.status].label}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] border-[#CBDCEB] bg-white text-[11px] font-semibold text-[#17365D]"
          >
            {getInitials(p.relawanName)}
          </span>
        ))}
        {rest > 0 && (
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] border-[#CBD5E1] bg-white text-[11px] font-semibold text-[#64748B]">
            +{rest}
          </span>
        )}
      </div>
      {people.length === 1 && (
        <span className="ml-2 max-w-[125px] truncate text-xs font-medium text-[#17365D]">{people[0].relawanName}</span>
      )}
    </div>
  );
}

/** Modal detail tugas penuh (mendukung mode pantau baca-saja untuk Pemda Provinsi). */
export default function TugasDetailModal({
  t,
  relawan,
  nowMs,
  readOnly = false,
  onClose,
  onChanged,
  onWa,
}: {
  t: TugasView;
  relawan: RelawanOption[];
  nowMs: number;
  readOnly?: boolean;
  onClose: () => void;
  onChanged: () => void;
  onWa: (p: PenugasanView, msg: WaMessage) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState("");
  const tv = TUGAS_VISUAL[t.status];
  const open = t.status === "dibuka" || t.status === "berjalan";
  const canEdit = open && !readOnly;
  const zl = zonaLabel(t.zonaKrb, t.zonaSumber);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const taken = new Set(t.penugasan.filter((p) => p.status !== "ditolak_pemda" && p.status !== "ditolak_relawan").map((p) => p.relawanId));
  const candidates = relawan.filter((r) => r.kabCodes.includes(t.kabCode) && !taken.has(r.id));

  const run = async (key: string, url: string, method: string, body?: unknown) => {
    setBusy(key);
    setError(null);
    const r = await callApi(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    setBusy(null);
    if (!r.ok) {
      setError(r.data.error || "Gagal menyimpan.");
      return null;
    }
    return r.data;
  };

  const decide = async (p: PenugasanView, aksi: "terima" | "tolak") => {
    if (await run(`${p.id}:${aksi}`, `/api/penugasan/${p.id}`, "PATCH", { aksi })) onChanged();
  };
  const request = async () => {
    if (!pick) return;
    if (await run("pilih", `/api/tugas/${t.id}`, "PATCH", { aksi: "pilih", relawanId: pick })) {
      setPick("");
      onChanged();
    }
  };
  const changeQuota = async (next: number) => {
    if (next < Math.max(1, t.terisi) || next > 200) return;
    if (await run("kuota", `/api/tugas/${t.id}`, "PATCH", { aksi: "kuota", kebutuhan: next })) onChanged();
  };
  const setStatus = async (status: "dibuka" | "selesai" | "ditutup") => {
    if (await run(`status:${status}`, `/api/tugas/${t.id}`, "PATCH", { aksi: "status", status })) onChanged();
  };
  const wa = async (p: PenugasanView) => {
    const d = await run(`${p.id}:wa`, `/api/penugasan/${p.id}/wa`, "POST");
    if (d) {
      onWa(p, d as unknown as WaMessage);
      onChanged();
    }
  };

  const shown = t.penugasan.filter((p) =>
    open ? p.status !== "ditolak_pemda" && p.status !== "ditolak_relawan" : p.status === "selesai" || p.status === "berjalan"
  );
  const pct = t.kebutuhan > 0 ? Math.min(100, Math.round((t.terisi / t.kebutuhan) * 100)) : 0;
  const filledDots = t.terisi > 0 ? Math.max(1, Math.round((pct / 100) * 10)) : 0;
  const sisa = Math.max(0, t.kebutuhan - t.terisi);

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-[#17365D]/40 p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="my-auto w-full max-w-[680px] overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
        <header className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] bg-[#F7F9FC] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white p-1.5">
              <Lambang kode={t.kabCode} nama={t.kabName} size={30} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold leading-snug text-[#17365D]">{t.judul}</h2>
              <p className="mt-0.5 text-xs font-normal text-[#64748B]">
                {t.kecName ? `${t.kecName}, ` : ""}
                {shortKabName(t.kabName)} · Dibuat {fmtDur((nowMs - new Date(t.createdAt).getTime()) / 60_000)} lalu
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-[#64748B] hover:text-[#17365D]"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="max-h-[75vh] space-y-5 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-medium"
              style={{ backgroundColor: tv.soft, color: tv.color, borderColor: tv.border }}
            >
              {tv.label}
            </span>
            <span className="rounded-md border border-[#E2E8F0] bg-[#F7F9FC] px-2.5 py-1 text-xs font-normal text-[#334155]">
              {t.kategori}
            </span>
            {zl && (
              <span
                className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-normal text-[#334155]"
                title={t.zonaSumber === "estimasi" ? "Perkiraan dari data kecamatan" : "Peta KRB MAGMA"}
              >
                {zl}
              </span>
            )}
            {t.peringatan && (
              <span
                className="inline-flex items-center gap-1 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1 text-xs font-medium text-[#B45309]"
                title={t.peringatan}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Peringatan zona
              </span>
            )}
          </div>

          {/* Kotak 1: Instruksi Tugas (Khusus Arahan Kerja) */}
          <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-4">
            <div className="text-xs font-bold uppercase tracking-wide text-[#64748B]">Instruksi Tugas</div>
            <p className="whitespace-pre-line text-sm font-normal leading-relaxed text-[#334155]">{t.deskripsi}</p>
          </div>

          {/* Kotak 2: Kuota & Penugasan Petugas (Terpisah & Ter-highlight) */}
          <div className="space-y-3.5 rounded-xl border-[1.5px] border-[#C2DAF0] bg-[#EAF3FA] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <BrandIcon name="petugas" size={26} />
                <div>
                  <div className="text-xs font-bold uppercase tracking-wide text-[#17365D]">
                    Kuota &amp; Penugasan Petugas
                  </div>
                  <div className="mt-0.5 text-xs font-medium tabular-nums text-[#3B5578]">
                    {t.terisi} dari {t.kebutuhan} terisi ({pct}%)
                  </div>
                </div>
              </div>

              {canEdit && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[#3B5578]">Target</span>
                  <div className="inline-flex items-center rounded-lg border border-[#C2DAF0] bg-white">
                    <button
                      type="button"
                      disabled={!!busy || t.kebutuhan <= Math.max(1, t.terisi)}
                      onClick={() => void changeQuota(t.kebutuhan - 1)}
                      className="px-2 py-1.5 text-[#17365D] transition hover:bg-[#EAF3FA] disabled:opacity-35"
                      title="Kurangi target kuota petugas"
                      aria-label="Kurangi kuota"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[28px] text-center text-xs font-bold tabular-nums text-[#17365D]">
                      {t.kebutuhan}
                    </span>
                    <button
                      type="button"
                      disabled={!!busy || t.kebutuhan >= 200}
                      onClick={() => void changeQuota(t.kebutuhan + 1)}
                      className="px-2 py-1.5 text-[#17365D] transition hover:bg-[#EAF3FA] disabled:opacity-35"
                      title="Tambah target kuota petugas"
                      aria-label="Tambah kuota"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5" aria-label={`Terisi ${t.terisi} dari ${t.kebutuhan} petugas`}>
                {Array.from({ length: 10 }, (_, i) => (
                  <span
                    key={i}
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: i < filledDots ? "#2563A6" : "#C5DCF0" }}
                  />
                ))}
              </div>
              <span className={`text-xs font-medium ${sisa === 0 ? "text-[#15803D]" : "text-[#3B5578]"}`}>
                {sisa === 0 ? "Kuota terpenuhi" : `Butuh ${sisa} petugas lagi`}
              </span>
            </div>

            {canEdit && (
              <div className="border-t border-[#D4E6F5] pt-3">
                {candidates.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={pick}
                      onChange={(e) => setPick(e.target.value)}
                      className="min-w-[200px] flex-1 rounded-lg border border-[#C2DAF0] bg-white px-3 py-2 text-xs font-normal text-[#334155] outline-none focus:border-[#2563A6]"
                      aria-label="Pilih petugas relawan"
                    >
                      <option value="">Pilih petugas untuk ditugaskan…</option>
                      {candidates.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} · {r.institution.replace(/\s*\(simulasi\)/i, "")}
                          {r.aktif ? ` (${r.aktif} aktif)` : ""}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!pick || !!busy}
                      onClick={() => void request()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563A6] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#17365D] disabled:opacity-40"
                    >
                      {busy === "pilih" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
                      Tugaskan
                    </button>
                  </div>
                ) : (
                  <p className="text-xs font-normal text-[#3B5578]">
                    Semua petugas yang terdaftar di wilayah ini sudah masuk dalam daftar tugas ini.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#17365D]">Petugas Terkait</h3>
              <span className="text-xs font-normal text-[#64748B]">{shown.length} petugas</span>
            </div>

            {shown.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F7F9FC] px-4 py-6 text-center text-xs font-normal text-[#64748B]">
                Belum ada petugas yang ditugaskan atau menawarkan diri.
              </p>
            ) : (
              <ul className="divide-y divide-[#F1F5F9] rounded-xl border border-[#E2E8F0] bg-white px-4">
                {shown.map((p) => {
                  const pv = PENUGASAN_VISUAL[p.status];
                  const PvIcon = pv.icon;
                  return (
                    <li key={p.id} className="space-y-1.5 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <InitialAvatar name={p.relawanName} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-[#17365D]">{p.relawanName}</div>
                          <div className="truncate text-xs font-normal text-[#64748B]">
                            {p.relawanInstitution.replace(/\s*\(simulasi\)/i, "")}
                          </div>
                        </div>

                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium"
                          style={{ backgroundColor: pv.soft, color: pv.color }}
                        >
                          <PvIcon className="h-3 w-3" />
                          {pv.label}
                        </span>

                        {p.status === "ditawarkan" && canEdit && (
                          <button
                            type="button"
                            disabled={!!busy}
                            onClick={() => void decide(p, "terima")}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#26966F] px-2.5 py-1 text-xs font-medium text-white transition hover:bg-[#1E7A59] disabled:opacity-50"
                          >
                            {busy === `${p.id}:terima` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                            Terima
                          </button>
                        )}

                        {ACTIVE_PENUGASAN.has(p.status) && canEdit && (
                          <button
                            type="button"
                            disabled={!!busy}
                            onClick={() => void wa(p)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-2.5 py-1 text-xs font-medium text-white transition hover:brightness-95 disabled:opacity-50"
                            title={p.waCount ? `Pesan terakhir ${fmtDateTime(p.waLastAt)}` : "Kirim tugas lewat WhatsApp"}
                          >
                            {busy === `${p.id}:wa` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <WhatsAppIcon className="h-3.5 w-3.5" />}
                            WhatsApp
                            {p.waCount > 0 && <span className="rounded-full bg-white/25 px-1.5 tabular-nums">{p.waCount}</span>}
                          </button>
                        )}

                        {REMOVABLE_BY_PEMDA.has(p.status) && canEdit && (
                          <button
                            type="button"
                            disabled={!!busy}
                            onClick={() => void decide(p, "tolak")}
                            className="rounded-lg border border-[#E2E8F0] p-1 text-[#DC3F3F] hover:bg-[#FEF2F2] disabled:opacity-50"
                            title={p.status === "ditawarkan" ? "Tolak tawaran" : "Batalkan penugasan petugas ini"}
                            aria-label={p.status === "ditawarkan" ? "Tolak tawaran" : "Batalkan penugasan"}
                          >
                            {busy === `${p.id}:tolak` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}
                          </button>
                        )}
                      </div>

                      {p.progres ? (
                        <p className="pl-10 text-xs font-normal leading-relaxed text-[#64748B]">
                          “{p.progres}” · {fmtDateTime(p.progresAt)}
                        </p>
                      ) : p.catatanRelawan ? (
                        <p className="pl-10 text-xs font-normal italic leading-relaxed text-[#64748B]">“{p.catatanRelawan}”</p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {error && <div className="rounded-lg border border-[#DC3F3F]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-normal text-[#DC3F3F]">{error}</div>}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F7F9FC] px-5 py-3.5">
          {readOnly ? (
            <span className="text-xs font-normal text-[#64748B]">
              Mode pantau Provinsi · pengelolaan petugas dilakukan oleh BPBD {shortKabName(t.kabName)}.
            </span>
          ) : (
            <>
              <span className="text-xs font-normal text-[#64748B]">
                Status saat ini: <strong className="font-semibold text-[#17365D]">{tv.label}</strong>
              </span>

              <div className="ml-auto flex gap-2">
                {t.status === "berjalan" && (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => void setStatus("selesai")}
                    className="rounded-lg bg-[#26966F] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#1E7A59] disabled:opacity-50"
                  >
                    Tandai selesai
                  </button>
                )}
                {open && (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => void setStatus("ditutup")}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-[#64748B] transition hover:border-[#17365D] hover:text-[#17365D] disabled:opacity-50"
                  >
                    Tutup tugas
                  </button>
                )}
                {t.status === "ditutup" && (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => void setStatus("dibuka")}
                    className="rounded-lg border border-[#2563A6] bg-white px-3.5 py-2 text-xs font-medium text-[#2563A6] transition hover:bg-[#EAF3FA] disabled:opacity-50"
                  >
                    Buka lagi
                  </button>
                )}
              </div>
            </>
          )}
        </footer>
      </div>
    </div>,
    document.body
  );
}
