"use client";

import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { BrandIcon, HAZARD_BRAND_ICON } from "@/components/ui/bits";
import { HAZARD_VISUAL } from "@/components/ui/tokens";
import type { Hazard } from "@/lib/ops/admin";

export const HAZARD_LIST: Hazard[] = ["VOLCANO", "GROUNDMOVE", "QUAKE"];

export function HazardChip({ h, on = true, onClick }: { h: Hazard; on?: boolean; onClick?: () => void }) {
  const v = HAZARD_VISUAL[h];
  const Comp = onClick ? "button" : "span";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold transition ${onClick ? "cursor-pointer" : ""}`}
      style={on ? { color: v.color, backgroundColor: v.color + "14", borderColor: v.color + "40" } : { color: "#A1A1AA", backgroundColor: "#FAFAFA", borderColor: "#E4E4E7" }}
    >
      <BrandIcon name={HAZARD_BRAND_ICON[h] ?? "gunungApi"} size={16} className={on ? "" : "opacity-50 grayscale"} />
      {v.label}
    </Comp>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-black/50 p-2 backdrop-blur-sm sm:p-6" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#F4F4F5] px-4 py-3">
          <div className="text-base font-extrabold text-[#141417]">{title}</div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-[#71717A] hover:bg-[#F4F4F5]" aria-label="Tutup">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>,
    document.body
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-[#52525B]">{label}</span>
      {children}
    </label>
  );
}

export const inputCls =
  "w-full rounded-xl border border-[#E4E4E7] bg-white px-3 py-2 text-sm text-[#141417] outline-none focus:border-[#141417] focus:ring-2 focus:ring-[#141417]/10";

/** Kirim JSON ke API admin; mengembalikan pesan galat atau null. */
export async function sendJson(url: string, method: string, body?: unknown): Promise<string | null> {
  try {
    const r = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (r.ok) return null;
    const j = await r.json().catch(() => ({}));
    return j.error || `Gagal (HTTP ${r.status}).`;
  } catch {
    return "Server tidak dapat dihubungi.";
  }
}

export function useBusy() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    setErr(null);
    const e = await fn();
    setErr(e);
    setBusy(false);
    return e;
  };
  return { busy, err, setErr, run };
}
