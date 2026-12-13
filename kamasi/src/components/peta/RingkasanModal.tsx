"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import { STATUS_COLOR } from "@/lib/siagaops/status";
import { KRB_ZONES } from "@/lib/siagaops/matrix";
import { BrandIcon, HAZARD_BRAND_ICON } from "@/components/ui/bits";
import { HAZARD_VISUAL, STAGES, STAGE_INDEX, TIER_VISUAL, fmtDateTime, fmtDur } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import type { LembarDetail } from "@/components/peta/types";

/** Ringkasan keputusan satu halaman untuk rapat koordinasi daerah (cetak / simpan PDF). */
export default function RingkasanModal({ detail, onClose }: { detail: LembarDetail; onClose: () => void }) {
  const l = detail.lembar;
  const hz = HAZARD_VISUAL[l.hazardType] ?? HAZARD_VISUAL.VOLCANO;
  const statusColor = l.status ? STATUS_COLOR[l.status] : hz.color;

  useEffect(() => {
    const after = () => document.body.classList.remove("siaga-printing");
    window.addEventListener("afterprint", after);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("afterprint", after);
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove("siaga-printing");
    };
  }, [onClose]);

  const print = () => {
    document.body.classList.add("siaga-printing");
    window.print();
  };

  const counts = STAGES.map((s) => detail.items.filter((i) => i.stage === s.id).length);

  return createPortal(
    <div className="siaga-print-root fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm">
      <div className="siaga-print-sheet relative w-full max-w-[820px] rounded-2xl bg-white p-8 shadow-2xl">
        <div className="no-print absolute right-4 top-4 flex gap-2">
          <button type="button" onClick={print} className="flex items-center gap-2 rounded-xl bg-[#141417] px-4 py-2 text-sm font-bold text-white hover:bg-black">
            <Printer className="h-4 w-4" />
            Cetak / PDF
          </button>
          <button type="button" onClick={onClose} className="rounded-xl border border-[#E6E4DF] p-2 text-[#71717A]" aria-label="Tutup">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Kop */}
        <header className="flex items-center gap-3 border-b-4 pb-3" style={{ borderColor: statusColor }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo-kompak.png?v=2" alt="Logo KOMPAK" className="h-11 w-auto shrink-0 object-contain" />
          <div className="flex-1">
            <div className="text-xs font-bold uppercase tracking-widest text-[#71717A]">
              KOMPAK - Koordinasi Operasional Mitigasi &amp; Penanganan Aksi Kebencanaan
            </div>
            <h1 className="text-2xl font-extrabold text-[#141417]">{l.title}</h1>
          </div>
          {l.isSimulation && <span className="rounded border-2 border-amber-500 px-2 py-0.5 text-xs font-extrabold text-amber-700">SIMULASI</span>}
        </header>

        {/* Bahaya + waktu + sumber */}
        <section className="mt-4 grid grid-cols-3 gap-3">
          <div className="flex items-center gap-3 rounded-xl p-3 text-white" style={{ backgroundColor: statusColor }}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/95 p-1">
              <BrandIcon name={HAZARD_BRAND_ICON[l.hazardType] ?? "gunungApi"} size={32} />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase opacity-90">{hz.label}</div>
              <div className="text-2xl font-extrabold">{l.status ?? l.statusLabel}</div>
            </div>
          </div>
          <div className="rounded-xl border border-[#E6E4DF] p-3">
            <div className="text-[11px] font-bold uppercase text-[#71717A]">Terbit (T0)</div>
            <div className="text-lg font-extrabold text-[#141417]">{fmtDateTime(l.t0)} WIB</div>
          </div>
          <div className="rounded-xl border border-[#E6E4DF] p-3">
            <div className="text-[11px] font-bold uppercase text-[#71717A]">Sumber resmi</div>
            <div className="text-sm font-bold text-[#141417]">MAGMA Indonesia, PVMBG</div>
            {l.source.number && <div className="text-xs text-[#52525B]">{l.source.number}</div>}
          </div>
        </section>

        {/* A */}
        <section className="mt-4">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#9A3B0E]">Rekomendasi resmi</h2>
          <p className="mt-1 whitespace-pre-line rounded-xl bg-[#FFF7F1] p-3 text-[13px] leading-relaxed text-[#27272A]">{l.officialText}</p>
          {detail.matrix && (
            <div className="mt-2 grid grid-cols-3 gap-2">
              {KRB_ZONES.map((z) => (
                <div key={z} className="rounded-lg border border-[#ECEAE4] p-2">
                  <div className="text-[11px] font-extrabold text-[#71717A]">{z}</div>
                  <div className="text-xs font-semibold text-[#27272A]">{detail.matrix!.row[z]}</div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Wilayah prioritas */}
        <section className="mt-4">
          <div className="flex items-end justify-between">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#141417]">Wilayah prioritas</h2>
            <div className="flex gap-3 text-xs font-bold text-[#52525B]">
              {STAGES.map((s, i) => (
                <span key={s.id}>
                  {s.label} {counts[i]}
                </span>
              ))}
            </div>
          </div>
          <table className="mt-1 w-full border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-[#E6E4DF] text-left text-[11px] uppercase text-[#71717A]">
                <th className="py-1.5">Tingkat</th>
                <th>Kecamatan</th>
                <th>Kab/Kota</th>
                <th>Tahap</th>
                <th className="text-right">Sejak T0</th>
              </tr>
            </thead>
            <tbody>
              {detail.items.map((it) => {
                const tv = TIER_VISUAL[it.tier];
                return (
                  <tr key={it.key} className="border-b border-[#F1EFEA]">
                    <td className="py-1.5">
                      <span className="inline-block rounded px-2 py-0.5 text-[11px] font-extrabold text-white" style={{ backgroundColor: tv.color }}>
                        {tv.label}
                      </span>
                    </td>
                    <td className="font-bold">
                      {it.kecName} {it.v && <span className="text-[#2563EB]">●V</span>}
                    </td>
                    <td>{shortKabName(it.kabName)}</td>
                    <td className="font-semibold" style={{ color: it.overdue ? "#DC2626" : "#27272A" }}>
                      {STAGES[STAGE_INDEX[it.stage]].label}
                      {it.overdue ? ", terlambat" : ""}
                      {!it.dispatch ? ", tanpa kontak" : ""}
                    </td>
                    <td className="text-right tabular-nums">{fmtDur(it.minutesSinceT0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        {/* Laporan terverifikasi */}
        {detail.reports.length > 0 && (
          <section className="mt-4">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#1E40AF]">Laporan lapangan terverifikasi</h2>
            <ul className="mt-1 space-y-1.5">
              {detail.reports.map((r) => (
                <li key={r.id} className="rounded-lg border border-[#DBEAFE] bg-[#F5F9FF] px-3 py-2 text-[13px]">
                  <span className="font-bold">{r.kec_name}</span> - {r.condition_summary}
                  {r.needs_list.length > 0 && <span className="text-[#1E40AF]"> (Butuh: {r.needs_list.join(", ")})</span>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* B */}
        {detail.usulanB.length > 0 && (
          <section className="mt-4">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#6B21A8]">Usulan tindakan (usulan tim, bukan rekomendasi PVMBG)</h2>
            <ul className="mt-1 grid grid-cols-1 gap-1 text-[13px]">
              {detail.usulanB.map((b) => (
                <li key={b.id} className="flex gap-2">
                  <span className="mt-1 h-3 w-3 shrink-0 rounded border-2 border-[#A855F7]" />
                  {b.suggestedAction}
                </li>
              ))}
            </ul>
          </section>
        )}

        <footer className="mt-6 border-t border-[#E6E4DF] pt-2 text-[11px] text-[#71717A]">
          Dicetak {fmtDateTime(new Date().toISOString())} WIB. KOMPAK bukan kanal peringatan resmi PVMBG dan tidak menerbitkan atau mengubah status.
          Keputusan pengerahan, anggaran, dan status keadaan darurat tetap di tangan pemerintah daerah.
        </footer>
      </div>
    </div>,
    document.body
  );
}
