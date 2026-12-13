"use client";

import { useState } from "react";
import { FileText, MapPin, Mountain, X } from "lucide-react";
import { STATUS_COLOR, type StatusName } from "@/lib/siagaops/status";
import { BrandIcon } from "@/components/ui/bits";
import { Lambang } from "@/components/admin/Lambang";
import VolcanoCctvPanel, { type VolcanoCctvPayload } from "@/components/peta/VolcanoCctvPanel";

export interface VolcanoDrawerProps {
  volcano: {
    code: string;
    name: string;
    lat: number;
    lon: number;
    status: StatusName;
  };
  /** Jika gunung ini punya lembar aktif di papan /peta, tampilkan tombol fokus antrean */
  activeLembar?: { id: string; kecCount: number } | null;
  onFocusLembar?: (lembarId: string) => void;
  onClose: () => void;
}

export default function VolcanoDrawer({
  volcano,
  activeLembar,
  onFocusLembar,
  onClose,
}: VolcanoDrawerProps) {
  const [payload, setPayload] = useState<VolcanoCctvPayload | null>(null);
  const statusColor = STATUS_COLOR[volcano.status];
  const provName = payload?.volcano.provOfficialName || payload?.volcano.prov || null;
  const provCode = payload?.volcano.provCode || null;

  return (
    <aside
      data-tour="active-drawer"
      className="fixed inset-y-0 right-0 z-[60] flex w-full max-w-[440px] flex-col border-l border-[#E2E8F0] bg-[#F7F9FC] shadow-2xl no-print"
    >
      {/* Header Gunung Api */}
      <div className="border-b border-[#E2E8F0] bg-white px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold text-white"
                style={{ backgroundColor: statusColor }}
              >
                <Mountain className="h-3.5 w-3.5" />
                {volcano.status}
              </span>
              <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-bold text-[#475569]">
                {volcano.code}
              </span>
              {payload?.volcano.elev_m && (
                <span className="text-[11px] font-medium text-[#64748B]">
                  {Math.round(payload.volcano.elev_m).toLocaleString("id-ID")} mdpl
                </span>
              )}
            </div>

            <h2 className="mt-2 flex items-center gap-2 truncate text-xl font-bold tracking-tight text-[#17365D]">
              <BrandIcon name="gunungApi" size={24} />
              <span className="truncate">G. {volcano.name}</span>
            </h2>

            {(provName || payload?.volcano.kab) && (
              <div className="mt-1 flex items-center gap-2 text-xs font-medium text-[#64748B]">
                {provCode && provName && <Lambang kode={provCode} nama={provName} size={20} />}
                <span className="truncate">
                  {[payload?.volcano.kab, provName].filter(Boolean).join(" · ")}
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#E2E8F0] bg-white p-2 text-[#64748B] transition hover:bg-[#F7F9FC] hover:text-[#17365D]"
            aria-label="Tutup panel gunung api"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Isi Scrollable */}
      <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
        {/* Bagian 1: Pantauan CCTV & Visual Resmi MAGMA */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <h3 className="mb-2.5 text-xs font-bold tracking-wider text-[#64748B] uppercase">
            Pantauan Visual & CCTV Gunung Api
          </h3>
          <VolcanoCctvPanel volcanoCode={volcano.code} onLoaded={setPayload} />
        </section>

        {/* Bagian 2: Aksi cepat jika gunung punya lembar aktif */}
        {activeLembar && onFocusLembar && (
          <button
            type="button"
            onClick={() => {
              onFocusLembar(activeLembar.id);
              onClose();
            }}
            className="flex w-full items-center justify-between rounded-xl border border-[#2563A6]/35 bg-[#EAF3FA] px-4 py-3 text-left transition hover:bg-[#DCECF8]"
          >
            <span className="flex items-center gap-2 text-xs font-bold text-[#17365D]">
              <MapPin className="h-4 w-4 text-[#2563A6]" />
              Lihat antrean wilayah terdampak ({activeLembar.kecCount} kecamatan)
            </span>
            <span className="text-xs font-bold text-[#2563A6]">Fokus →</span>
          </button>
        )}

        {/* Bagian 3: Pengamatan Visual & Rekomendasi Resmi VAR */}
        {payload?.varVisual && (
          <section className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#64748B] uppercase">
              <FileText className="h-3.5 w-3.5 text-[#17365D]" />
              Laporan Aktivitas Terakhir (VAR)
            </div>

            {payload.varVisual.visualText && (
              <div>
                <div className="text-[11px] font-bold text-[#475569]">Pengamatan Visual</div>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#334155]">
                  {payload.varVisual.visualText}
                </p>
              </div>
            )}

            {payload.varVisual.rekomendasi && (
              <div className="border-t border-[#F1F5F9] pt-2.5">
                <div className="text-[11px] font-bold text-[#9A3B0E]">Rekomendasi Resmi PVMBG</div>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#334155]">
                  {payload.varVisual.rekomendasi}
                </p>
              </div>
            )}

            <div className="text-[11px] text-[#64748B]">
              Nomor VAR: <span className="font-semibold text-[#334155]">{payload.varVisual.noticeNumber}</span>
              {payload.varVisual.tanggal ? ` · ${payload.varVisual.tanggal}` : ""}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}
