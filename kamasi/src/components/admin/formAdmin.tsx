"use client";

import type { ReactNode } from "react";
import { Bot, CircleAlert, type LucideIcon } from "lucide-react";
import { ROLE_VISUAL } from "@/components/ui/roles";
import type { OpsRole } from "@/components/auth/AuthContext";

/* Gaya formulir bersama tab Admin (palet DESIGN.md, tinggi sentuh 44 px, teks min. 13 px). */

/** Palet DESIGN.md: satu-satunya sumber warna badge admin */
export const PALET = {
  navy: "#17365D",
  biru: "#2563A6",
  teal: "#168C8C",
  langit: "#EAF3FA",
  latar: "#F7F9FC",
  garis: "#E2E8F0",
  teksLemah: "#64748B",
  teks: "#334155",
  bahaya: "#DC3F3F",
  waspada: "#E99A27",
  aman: "#26966F",
} as const;

export type Nada = "info" | "netral" | "navy" | "teal" | "waspada" | "bahaya" | "aman";

/* Warna peringatan dipakai di ikon, garis tepi, dan latar tipis; teksnya navy agar kontras tetap cukup */
const NADA: Record<Nada, { latar: string; garis: string; ikon: string; teks: string }> = {
  info: { latar: PALET.langit, garis: PALET.biru + "40", ikon: PALET.biru, teks: PALET.biru },
  netral: { latar: PALET.latar, garis: PALET.garis, ikon: PALET.teksLemah, teks: PALET.teks },
  navy: { latar: PALET.navy + "12", garis: PALET.navy + "33", ikon: PALET.navy, teks: PALET.navy },
  teal: { latar: PALET.teal + "17", garis: PALET.teal + "4D", ikon: PALET.teal, teks: PALET.navy },
  waspada: { latar: PALET.waspada + "1F", garis: PALET.waspada + "80", ikon: PALET.waspada, teks: PALET.navy },
  bahaya: { latar: PALET.bahaya + "14", garis: PALET.bahaya + "4D", ikon: PALET.bahaya, teks: PALET.navy },
  aman: { latar: PALET.aman + "17", garis: PALET.aman + "4D", ikon: PALET.aman, teks: PALET.navy },
};
export const warnaNada = (n: Nada) => NADA[n];

export function Lencana({ nada = "netral", ikon: Ikon, children, className = "", title }: { nada?: Nada; ikon?: LucideIcon; children: ReactNode; className?: string; title?: string }) {
  const c = NADA[nada];
  return (
    <span
      title={title}
      className={`inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[13px] font-semibold ${className}`}
      style={{ backgroundColor: c.latar, borderColor: c.garis, color: c.teks }}
    >
      {Ikon && <Ikon className="size-3.5 shrink-0" style={{ color: c.ikon }} aria-hidden />}
      {children}
    </span>
  );
}

export function ChipSimulasi({ children = "SIMULASI", className = "", title = "Data contoh untuk demonstrasi" }: { children?: ReactNode; className?: string; title?: string }) {
  return (
    <Lencana nada="waspada" title={title} className={`tracking-wide ${className}`}>
      {children}
    </Lencana>
  );
}

/* Peran memakai warna non-peringatan dari DESIGN.md: ESDM navy, Pemda biru, Relawan teal, Admin netral */
const NADA_PERAN: Record<string, Nada> = { esdm: "navy", pemda: "info", relawan: "teal", admin: "netral" };

export function visualPeranAdmin(role: string) {
  const rv = ROLE_VISUAL[role as OpsRole];
  const nada = NADA_PERAN[role] ?? "netral";
  return { label: rv?.label ?? (role === "system" ? "Sistem" : role), icon: rv?.icon ?? Bot, nada, ...NADA[nada] };
}

export function LencanaPeran({ role, className = "" }: { role: string; className?: string }) {
  const v = visualPeranAdmin(role);
  return (
    <Lencana nada={v.nada} ikon={v.icon} className={className}>
      {v.label}
    </Lencana>
  );
}

export function IkonPeran({ role, size = 36 }: { role: string; size?: number }) {
  const v = visualPeranAdmin(role);
  return (
    <span className="grid shrink-0 place-items-center rounded-xl border" style={{ width: size, height: size, backgroundColor: v.latar, borderColor: v.garis, color: v.ikon }}>
      <v.icon className="size-[55%]" />
    </span>
  );
}

export const inputCls =
  "h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-[15px] text-[#17365D] outline-none transition placeholder:text-[#64748B] focus:border-[#2563A6] focus:ring-2 focus:ring-[#2563A6]/20 disabled:bg-[#F7F9FC] disabled:text-[#64748B]";

export const btnPrimary =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#17365D] px-5 text-[15px] font-semibold text-white transition hover:bg-[#1F4677] disabled:pointer-events-none disabled:opacity-40";

export const btnOutline =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 text-[15px] font-semibold text-[#17365D] transition hover:bg-[#F7F9FC] disabled:pointer-events-none disabled:opacity-40";

export const btnGhost = "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold text-[#334155] transition hover:bg-[#F7F9FC]";

export const iconBtn = "grid size-10 place-items-center rounded-xl text-[#64748B] transition hover:bg-[#EAF3FA] hover:text-[#2563A6]";

const SINGKATAN = new Set(["DKI", "DI"]);

/** "KABUPATEN LIMA PULUH KOTA" → "Kabupaten Lima Puluh Kota"; singkatan (DKI, DI) tetap kapital. */
export function namaRapi(nama: string): string {
  return nama
    .split(/\s+/)
    .map((w) => (SINGKATAN.has(w.toUpperCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(" ");
}

/** "KABUPATEN AGAM" → "Agam", "KOTA PADANG" → "Kota Padang" */
export const namaPendek = (nama: string) => namaRapi(nama).replace(/^Kabupaten\s+/, "");

export function Label({ htmlFor, children }: { htmlFor?: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[14px] font-semibold text-[#17365D]">
      {children}
    </label>
  );
}

export function Galat({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#DC3F3F]/30 bg-[#DC3F3F]/8 px-3 py-2.5 text-[14px] font-semibold text-[#17365D]">
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-[#DC3F3F]" aria-hidden />
      <span className="min-w-0">{children}</span>
    </div>
  );
}

/** Pilihan tunggal berbentuk tombol (radiogroup). */
export function Segmented<V extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
  cols,
}: {
  options: Array<{ value: V; label: ReactNode }>;
  value: V;
  onChange: (v: V) => void;
  ariaLabel: string;
  cols?: number;
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols ?? options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`h-11 rounded-xl border px-2 text-[15px] font-semibold transition ${
              on ? "border-[#17365D] bg-[#17365D] text-white" : "border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F7F9FC]"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Angka besar dengan keterangan pendek. */
export function Statistik({ angka, label, warna = "#17365D", ikon }: { angka: ReactNode; label: string; warna?: string; ikon?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3">
      {ikon && (
        <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: warna + "14", color: warna }}>
          {ikon}
        </span>
      )}
      <div className="min-w-0">
        <div className="text-[26px] font-bold leading-none tabular-nums" style={{ color: warna }}>
          {angka}
        </div>
        <div className="mt-1 truncate text-[13px] text-[#64748B]">{label}</div>
      </div>
    </div>
  );
}
