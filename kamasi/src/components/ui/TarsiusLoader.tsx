"use client";

import { useEffect, useState } from "react";

export interface TarsiusLoaderProps {
  /** Pesan utama yang tampil tepat di atas kapsul progress bar */
  label?: string;
  /** Daftar pesan bergantian bila pemuatan berlangsung lebih dari beberapa detik */
  stages?: string[];
  /** Nilai progress eksplisit 0–100 (opsional; bila kosong berjalan otomatis halus) */
  progress?: number;
  /** Tampilan halaman penuh (default) atau ringkas untuk panel/peta */
  compact?: boolean;
  /** Tinggi wadah pembungkus */
  className?: string;
}

const DEFAULT_STAGES = [
  "Menyiapkan halaman KOMPAK...",
  "Menyinkronkan data MAGMA Indonesia...",
  "Menyusun informasi operasional wilayah...",
];

export default function TarsiusLoader({
  label,
  stages = DEFAULT_STAGES,
  progress,
  compact = false,
  className = "",
}: TarsiusLoaderProps) {
  const [autoPct, setAutoPct] = useState(14);
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    if (typeof progress === "number") return;
    const t = setInterval(() => {
      setAutoPct((cur) => {
        if (cur >= 94) return 94;
        const step = cur < 45 ? 7.5 : cur < 72 ? 4.2 : cur < 86 ? 2.1 : 0.7;
        return Math.min(94, Number((cur + step).toFixed(1)));
      });
    }, 160);
    return () => clearInterval(t);
  }, [progress]);

  useEffect(() => {
    if (label || stages.length <= 1) return;
    const t = setInterval(() => {
      setStageIdx((i) => (i + 1) % stages.length);
    }, 2400);
    return () => clearInterval(t);
  }, [label, stages.length]);

  const pct = Math.max(6, Math.min(100, typeof progress === "number" ? progress : autoPct));
  const roundedPct = Math.round(pct);
  const activeText = label ?? stages[stageIdx] ?? DEFAULT_STAGES[0];

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={activeText}
      className={`flex w-full flex-col items-center justify-center px-5 ${
        compact ? "min-h-[320px] py-8" : "min-h-[68vh] py-12"
      } ${className}`}
    >
      <div className="flex w-full max-w-[460px] flex-col items-center">
        {/* Identitas ringkas KOMPAK untuk halaman penuh */}
        {!compact && (
          <div className="mb-5 flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo-kompak.png?v=2"
              alt="Logo KOMPAK"
              className="h-8 w-auto shrink-0 object-contain"
            />
            <span className="text-base font-extrabold tracking-tight text-[#17365D]">KOMPAK</span>
          </div>
        )}

        {/* Teks status pemuatan di atas kapsul */}
        <p
          className={`text-center font-medium tracking-tight text-[#475569] ${
            compact ? "mb-4 text-xs sm:text-sm" : "mb-5 text-sm sm:text-[15px]"
          }`}
        >
          {activeText}
        </p>

        {/* Kapsul Putih ala Referensi dengan Track Progress + Kepala Tarsius */}
        <div
          className={`relative w-full rounded-full border border-[#E2E8F0] bg-white shadow-[0_14px_34px_rgba(23,54,93,0.08)] ${
            compact ? "px-6 py-5 sm:px-8" : "px-7 py-6 sm:px-10 sm:py-7"
          }`}
        >
          {/* Rel Progress Bar */}
          <div className="relative flex h-3.5 w-full items-center">
            {/* Latar Rel Cekung */}
            <div className="h-3 w-full overflow-hidden rounded-full bg-[#E8EFF6] shadow-[inset_0_1px_2px_rgba(23,54,93,0.12)]">
              {/* Isi Progress Gradien Merek KOMPAK */}
              <div
                className="relative h-full rounded-full bg-gradient-to-r from-[#17365D] via-[#2563A6] to-[#D45D18] transition-[width] duration-200 ease-out"
                style={{ width: `${pct}%` }}
              >
                {/* Kilau halus berjalan di sepanjang batang progress */}
                <span
                  aria-hidden="true"
                  className="kompak-bar-sheen absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-white/35 to-transparent"
                />
              </div>
            </div>

            {/* Kepala Maskot Tarsius Meluncur di Ujung Depan Progress Bar */}
            <div
              className="pointer-events-none absolute top-1/2 z-10 transition-[left] duration-200 ease-out"
              style={{ left: `${pct}%` }}
            >
              {/* Cahaya titik ujung batang di bawah dagu tarsius */}
              <span
                aria-hidden="true"
                className="absolute top-1/2 left-0 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#D45D18]/25 blur-[2px]"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/maskot/kepala-tarsius.png"
                alt="Maskot Tarsius KOMPAK"
                draggable={false}
                className={`kompak-tarsius-head relative max-w-none select-none object-contain drop-shadow-[0_6px_10px_rgba(23,54,93,0.22)] ${
                  compact ? "h-[46px] w-auto" : "h-[58px] w-auto sm:h-[64px]"
                }`}
              />
            </div>
          </div>
        </div>

        {/* Persentase halus di bawah kapsul */}
        <div className="mt-3.5 flex items-center gap-2 text-xs font-semibold tabular-nums text-[#64748B]">
          <span className="text-[#17365D]">{roundedPct}%</span>
          <span className="text-[#94A3B8]">Mohon tunggu sebentar</span>
        </div>
      </div>
    </div>
  );
}
