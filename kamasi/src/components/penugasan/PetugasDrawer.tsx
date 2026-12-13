"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Building2, ClipboardList, Loader2, MapPin, UserPlus, X } from "lucide-react";
import { WhatsAppIcon } from "@/components/ui/bits";
import { fmtDateTime } from "@/components/ui/tokens";
import { InitialAvatar, ACTIVE_PENUGASAN } from "@/components/penugasan/TugasCard";
import { PENUGASAN_VISUAL } from "@/components/penugasan/visual";
import { callApi, type PenugasanView, type RelawanOption, type TugasView } from "@/components/penugasan/types";
import type { WaMessage } from "@/components/penugasan/WaModal";

export interface OfficerAssignment {
  tugas: TugasView;
  penugasan: PenugasanView;
}

export interface OfficerRecord extends RelawanOption {
  kabLabels: string[];
  assignments: OfficerAssignment[];
  primary: OfficerAssignment | null;
}

/** Panel samping profil petugas (ala Gambar 4, flat tanpa shadow/gradient). */
export default function PetugasDrawer({
  officer,
  openTasks,
  readOnly,
  onClose,
  onChanged,
  onOpenTugas,
  onWa,
}: {
  officer: OfficerRecord;
  openTasks: TugasView[];
  readOnly: boolean;
  onClose: () => void;
  onChanged: () => void;
  onOpenTugas: (tugasId: string) => void;
  onWa: (p: PenugasanView, msg: WaMessage) => void;
}) {
  const [pickTugas, setPickTugas] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const assignedTugasIds = new Set(
    officer.assignments
      .filter((a) => a.penugasan.status !== "ditolak_pemda" && a.penugasan.status !== "ditolak_relawan")
      .map((a) => a.tugas.id)
  );
  const eligibleTasks = openTasks.filter(
    (t) => officer.kabCodes.includes(t.kabCode) && !assignedTugasIds.has(t.id)
  );

  const assign = async () => {
    if (!pickTugas) return;
    setBusy("assign");
    setError(null);
    const r = await callApi(`/api/tugas/${pickTugas}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ aksi: "pilih", relawanId: officer.id }),
    });
    setBusy(null);
    if (!r.ok) {
      setError(r.data.error || "Gagal menugaskan petugas.");
      return;
    }
    setPickTugas("");
    onChanged();
  };

  const sendWa = async (p: PenugasanView) => {
    setBusy(p.id);
    setError(null);
    const r = await callApi(`/api/penugasan/${p.id}/wa`, { method: "POST" });
    setBusy(null);
    if (!r.ok) {
      setError(r.data.error || "Gagal membuat pesan WhatsApp.");
      return;
    }
    onWa(p, r.data as unknown as WaMessage);
    onChanged();
  };

  const pv = officer.primary ? PENUGASAN_VISUAL[officer.primary.penugasan.status] : null;
  const PvIcon = pv?.icon;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex justify-end bg-[#17365D]/35"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-[440px] flex-col border-l border-[#E2E8F0] bg-white">
        {/* Header Profil */}
        <header className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] bg-[#F7F9FC] px-5 py-5">
          <div className="flex min-w-0 items-center gap-3.5">
            <InitialAvatar name={officer.name} size="lg" />
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-[#17365D]">{officer.name}</h2>
              <p className="truncate text-xs font-normal text-[#64748B]">
                {officer.institution.replace(/\s*\(simulasi\)/i, "")}
              </p>
              <div className="mt-1.5">
                {pv && PvIcon ? (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                    style={{ backgroundColor: pv.soft, color: pv.color }}
                  >
                    <PvIcon className="h-3 w-3" />
                    {pv.label}
                  </span>
                ) : (
                  <span className="inline-block rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#64748B]">
                    Tersedia
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-[#64748B] hover:text-[#17365D]"
            aria-label="Tutup profil"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Isi Profil */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Detail Key-Value ala Gambar 4 */}
          <div className="space-y-2.5 rounded-xl border border-[#E2E8F0] bg-white p-4 text-xs">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Informasi Petugas</div>
            <div className="flex items-start justify-between gap-3 pt-1">
              <span className="inline-flex items-center gap-1.5 font-normal text-[#64748B]">
                <Building2 className="h-3.5 w-3.5" /> Organisasi
              </span>
              <span className="text-right font-medium text-[#334155]">
                {officer.institution.replace(/\s*\(simulasi\)/i, "")}
              </span>
            </div>
            <div className="flex items-start justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 font-normal text-[#64748B]">
                <MapPin className="h-3.5 w-3.5" /> Wilayah kerja
              </span>
              <span className="text-right font-medium text-[#334155]">
                {officer.kabLabels.length > 0 ? officer.kabLabels.join(", ") : `${officer.kabCodes.length} wilayah`}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 font-normal text-[#64748B]">
                <WhatsAppIcon className="h-3.5 w-3.5 text-[#25D366]" /> Kontak WhatsApp
              </span>
              <span className={`font-medium ${officer.hasWa ? "text-[#15803D]" : "text-[#64748B]"}`}>
                {officer.hasWa ? "Terdaftar" : "Pilih manual di WA"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 font-normal text-[#64748B]">
                <ClipboardList className="h-3.5 w-3.5" /> Tugas aktif
              </span>
              <span className="font-semibold tabular-nums text-[#17365D]">{officer.aktif} tugas</span>
            </div>
          </div>

          {/* Daftar Penugasan Petugas */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#17365D]">Penugasan &amp; Progres</h3>
            {officer.assignments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F7F9FC] px-4 py-6 text-center text-xs font-normal text-[#64748B]">
                Petugas ini belum memiliki penugasan pada tugas aktif.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {officer.assignments.map(({ tugas, penugasan }) => {
                  const st = PENUGASAN_VISUAL[penugasan.status];
                  const StIcon = st.icon;
                  return (
                    <li key={penugasan.id} className="rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenTugas(tugas.id);
                          }}
                          className="text-left text-sm font-semibold text-[#17365D] hover:text-[#2563A6] hover:underline"
                        >
                          {tugas.judul}
                        </button>
                        <span
                          className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                          style={{ backgroundColor: st.soft, color: st.color }}
                        >
                          <StIcon className="h-3 w-3" />
                          {st.label}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-normal text-[#64748B]">
                        {tugas.kecName ? `${tugas.kecName} · ` : ""}
                        {tugas.kategori}
                      </div>
                      {penugasan.progres && (
                        <p className="mt-2 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs font-normal text-[#334155]">
                          “{penugasan.progres}” · {fmtDateTime(penugasan.progresAt)}
                        </p>
                      )}
                      {!readOnly && ACTIVE_PENUGASAN.has(penugasan.status) && (
                        <div className="mt-2.5">
                          <button
                            type="button"
                            disabled={!!busy}
                            onClick={() => void sendWa(penugasan)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-2.5 py-1 text-xs font-medium text-white hover:brightness-95 disabled:opacity-50"
                          >
                            {busy === penugasan.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <WhatsAppIcon className="h-3.5 w-3.5" />}
                            Kirim WhatsApp
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {error && <div className="rounded-lg border border-[#DC3F3F]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-normal text-[#DC3F3F]">{error}</div>}
        </div>

        {/* Footer: Tugaskan Cepat (Khusus Kab/Kota) */}
        <footer className="border-t border-[#E2E8F0] bg-[#F7F9FC] p-4">
          {readOnly ? (
            <p className="text-xs font-normal text-[#64748B]">
              Mode pantau Provinsi · penugasan petugas dilakukan oleh BPBD Kab/Kota.
            </p>
          ) : eligibleTasks.length === 0 ? (
            <p className="text-xs font-normal text-[#64748B]">
              Tidak ada tugas terbuka lain di wilayah kerja petugas ini.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#17365D]">Tugaskan ke tugas aktif</div>
              <div className="flex gap-2">
                <select
                  value={pickTugas}
                  onChange={(e) => setPickTugas(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs font-normal text-[#334155] outline-none focus:border-[#2563A6]"
                >
                  <option value="">Pilih tugas…</option>
                  {eligibleTasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.judul} ({t.kecName ?? t.kabName})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!pickTugas || !!busy}
                  onClick={() => void assign()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#17365D] px-3 py-2 text-xs font-medium text-white hover:bg-[#2563A6] disabled:opacity-40"
                >
                  {busy === "assign" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
                  Tugaskan
                </button>
              </div>
            </div>
          )}
        </footer>
      </aside>
    </div>,
    document.body
  );
}
