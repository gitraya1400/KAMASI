import { Ban, Check, CheckCheck, CircleDashed, Hand, Loader, Send, ShieldAlert, ShieldCheck, ShieldX, X, type LucideIcon } from "lucide-react";
import type { PenugasanStatus, TugasView } from "@/lib/ops/penugasan";
import type { ZoneLevel } from "@/lib/ops/zona";

export const ZONE_VISUAL: Record<ZoneLevel, { label: string; color: string; soft: string; icon: LucideIcon }> = {
  aman: { label: "Di luar zona larangan", color: "#15803D", soft: "#ECFDF5", icon: ShieldCheck },
  peringatan: { label: "Perlu perhatian", color: "#B45309", soft: "#FFFBEB", icon: ShieldAlert },
  blokir: { label: "Zona larangan", color: "#DC3F3F", soft: "#FEF2F2", icon: ShieldX },
};

export const TUGAS_VISUAL: Record<TugasView["status"], { label: string; color: string; soft: string; border: string }> = {
  dibuka: { label: "Dibuka", color: "#2563A6", soft: "#EAF3FA", border: "#BFDBFE" },
  berjalan: { label: "Berjalan", color: "#15803D", soft: "#ECFDF5", border: "#BBF7D0" },
  selesai: { label: "Selesai", color: "#334155", soft: "#F7F9FC", border: "#E2E8F0" },
  ditutup: { label: "Ditutup", color: "#64748B", soft: "#F7F9FC", border: "#E2E8F0" },
};

export const PENUGASAN_VISUAL: Record<PenugasanStatus, { label: string; color: string; soft: string; icon: LucideIcon }> = {
  ditawarkan: { label: "Menawarkan diri", color: "#17365D", soft: "#EAF3FA", icon: Hand },
  diminta: { label: "Diminta", color: "#2563A6", soft: "#EAF3FA", icon: Send },
  diterima: { label: "Siap", color: "#15803D", soft: "#ECFDF5", icon: Check },
  berjalan: { label: "Bertugas", color: "#FFFFFF", soft: "#26966F", icon: Loader },
  selesai: { label: "Selesai", color: "#FFFFFF", soft: "#17365D", icon: CheckCheck },
  ditolak_pemda: { label: "Tidak dipilih", color: "#DC3F3F", soft: "#FEF2F2", icon: X },
  ditolak_relawan: { label: "Menolak", color: "#64748B", soft: "#F7F9FC", icon: Ban },
};

export const URGENCY_VISUAL: Record<"rendah" | "sedang" | "tinggi", { label: string; color: string }> = {
  tinggi: { label: "Mendesak", color: "#DC3F3F" },
  sedang: { label: "Sedang", color: "#E99A27" },
  rendah: { label: "Rendah", color: "#2563A6" },
};

export const VERIF_VISUAL: Record<string, { label: string; color: string; soft: string; icon: LucideIcon }> = {
  belum: { label: "Menunggu", color: "#64748B", soft: "#F7F9FC", icon: CircleDashed },
  terverifikasi: { label: "Terverifikasi", color: "#FFFFFF", soft: "#26966F", icon: Check },
  ditolak: { label: "Ditolak", color: "#DC3F3F", soft: "#FEF2F2", icon: X },
  perlu_evaluasi_pvmbg: { label: "Evaluasi PVMBG", color: "#2563A6", soft: "#EAF3FA", icon: Send },
};

/** Label zona untuk kartu: "KRB II" dari peta MAGMA, "± KRB II" bila perkiraan per kecamatan. */
export function zonaLabel(zonaKrb: string | null, sumber: "magma" | "estimasi" | null): string | null {
  if (!zonaKrb) return null;
  return sumber === "magma" ? zonaKrb : `± ${zonaKrb}`;
}
