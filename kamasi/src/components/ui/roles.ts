import { HardHat, Landmark, Mountain, Settings2, type LucideIcon } from "lucide-react";
import type { OpsRole } from "@/components/auth/AuthContext";

export interface RoleVisual {
  label: string;
  tagline: string;
  icon: LucideIcon;
  /** warna utama (hex) untuk aksen, latar lembut, dan teks */
  color: string;
  soft: string;
  ink: string;
}

export const ROLE_VISUAL: Record<OpsRole, RoleVisual> = {
  esdm: {
    label: "ESDM",
    tagline: "Pantau semua wilayah",
    icon: Mountain,
    color: "#D45D18",
    soft: "#FFF1E6",
    ink: "#9A3B0E",
  },
  pemda: {
    label: "Pemda",
    tagline: "Tindak lanjut di wilayah",
    icon: Landmark,
    color: "#0F8A5F",
    soft: "#E8F6EF",
    ink: "#0B5E41",
  },
  relawan: {
    label: "Relawan",
    tagline: "Tugas & laporan lapangan",
    icon: HardHat,
    color: "#2563EB",
    soft: "#EAF1FE",
    ink: "#1E3A8A",
  },
  admin: {
    label: "Admin",
    tagline: "Kontak, wilayah & jejak",
    icon: Settings2,
    color: "#475569",
    soft: "#EEF2F6",
    ink: "#1E293B",
  },
};

/** Menyingkat nama wilayah BPS: "KABUPATEN AGAM" -> "Agam", "KOTA PADANG" -> "Kota Padang". */
export function shortKabName(name: string): string {
  const lower = name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  return lower.replace(/^Kabupaten\s+/, "").trim();
}
