import { Ban, Check, CheckCheck, CircleDashed, Hand, Loader, Send, ShieldAlert, ShieldCheck, ShieldX, X, type LucideIcon } from "lucide-react";
import type { PenugasanStatus, TugasView } from "@/lib/ops/penugasan";
import type { ZoneLevel } from "@/lib/ops/zona";

export const ZONE_VISUAL: Record<ZoneLevel, { label: string; color: string; soft: string; icon: LucideIcon }> = {
  aman: { label: "Di luar zona larangan", color: "#0F8A5F", soft: "#E8F6EF", icon: ShieldCheck },
  peringatan: { label: "Perlu perhatian", color: "#B45309", soft: "#FEF3C7", icon: ShieldAlert },
  blokir: { label: "Zona larangan", color: "#DC2626", soft: "#FEE2E2", icon: ShieldX },
};

export const TUGAS_VISUAL: Record<TugasView["status"], { label: string; color: string; soft: string }> = {
  dibuka: { label: "Dibuka", color: "#1D4ED8", soft: "#DBEAFE" },
  berjalan: { label: "Berjalan", color: "#0F8A5F", soft: "#E8F6EF" },
  selesai: { label: "Selesai", color: "#3F3F46", soft: "#E4E4E7" },
  ditutup: { label: "Ditutup", color: "#71717A", soft: "#F4F4F5" },
};

export const PENUGASAN_VISUAL: Record<PenugasanStatus, { label: string; color: string; soft: string; icon: LucideIcon }> = {
  ditawarkan: { label: "Menawarkan diri", color: "#6D28D9", soft: "#EDE9FE", icon: Hand },
  diminta: { label: "Diminta", color: "#1D4ED8", soft: "#DBEAFE", icon: Send },
  diterima: { label: "Siap", color: "#0F8A5F", soft: "#E8F6EF", icon: Check },
  berjalan: { label: "Bertugas", color: "#fff", soft: "#0F8A5F", icon: Loader },
  selesai: { label: "Selesai", color: "#fff", soft: "#3F3F46", icon: CheckCheck },
  ditolak_pemda: { label: "Tidak dipilih", color: "#9F1239", soft: "#FFE4E6", icon: X },
  ditolak_relawan: { label: "Menolak", color: "#71717A", soft: "#F4F4F5", icon: Ban },
};

export const URGENCY_VISUAL: Record<"rendah" | "sedang" | "tinggi", { label: string; color: string }> = {
  tinggi: { label: "Mendesak", color: "#DC2626" },
  sedang: { label: "Sedang", color: "#F59E0B" },
  rendah: { label: "Rendah", color: "#3B82F6" },
};

export const VERIF_VISUAL: Record<string, { label: string; color: string; soft: string; icon: LucideIcon }> = {
  belum: { label: "Menunggu", color: "#52525B", soft: "#F4F4F5", icon: CircleDashed },
  terverifikasi: { label: "Terverifikasi", color: "#fff", soft: "#0F8A5F", icon: Check },
  ditolak: { label: "Ditolak", color: "#9F1239", soft: "#FFE4E6", icon: X },
  perlu_evaluasi_pvmbg: { label: "Evaluasi PVMBG", color: "#5B21B6", soft: "#EDE9FE", icon: Send },
};

/** Label zona untuk kartu: "KRB II" dari peta MAGMA, "± KRB II" bila perkiraan per kecamatan. */
export function zonaLabel(zonaKrb: string | null, sumber: "magma" | "estimasi" | null): string | null {
  if (!zonaKrb) return null;
  return sumber === "magma" ? zonaKrb : `± ${zonaKrb}`;
}
