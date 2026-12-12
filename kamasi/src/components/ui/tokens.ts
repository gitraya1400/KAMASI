import { Activity, Layers, Mountain, type LucideIcon } from "lucide-react";
import type { Stage } from "@/lib/ops/queue";
import type { Tier } from "@/lib/siagaops/score";

export const TIER_VISUAL: Record<Tier, { label: string; color: string; soft: string; ink: string }> = {
  tinggi: { label: "Tinggi", color: "#DC2626", soft: "#FEE2E2", ink: "#991B1B" },
  sedang: { label: "Sedang", color: "#F59E0B", soft: "#FEF3C7", ink: "#92400E" },
  rendah: { label: "Rendah", color: "#3B82F6", soft: "#DBEAFE", ink: "#1E40AF" },
};

export const NO_TIER_COLOR = "#A1A1AA";

export const STAGES: Array<{ id: Stage; label: string; short: string }> = [
  { id: "T0", label: "Terbit", short: "Terbit" },
  { id: "T1", label: "Diterima", short: "Terima" },
  { id: "T2", label: "Ditindaklanjuti", short: "Tindak" },
  { id: "T3", label: "Selesai", short: "Selesai" },
];

export const STAGE_INDEX: Record<Stage, number> = { T0: 0, T1: 1, T2: 2, T3: 3 };
export const PROGRESS_COLOR = "#0F8A5F";
export const LATE_COLOR = "#DC2626";

export const HAZARD_VISUAL: Record<string, { label: string; icon: LucideIcon; color: string }> = {
  VOLCANO: { label: "Gunung api", icon: Mountain, color: "#D45D18" },
  GROUNDMOVE: { label: "Gerakan tanah", icon: Layers, color: "#92400E" },
  QUAKE: { label: "Gempa bumi", icon: Activity, color: "#7C3AED" },
};

const WIB = "Asia/Jakarta";

export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return "–";
  return new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: WIB });
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "–";
  return new Date(iso).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: WIB,
  });
}

/** "45 mnt", "1 j 20 m", "2 hr" */
export function fmtDur(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return "–";
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} mnt`;
  if (m < 60 * 24) return m % 60 === 0 ? `${m / 60} j` : `${Math.floor(m / 60)} j ${m % 60} m`;
  return `${Math.round(m / 60 / 24)} hr`;
}

export function minutesBetween(a: string | null | undefined, b: string | null | undefined): number | null {
  if (!a || !b) return null;
  return (new Date(b).getTime() - new Date(a).getTime()) / 60_000;
}

export function fmtNum(n: number): string {
  return Math.round(n).toLocaleString("id-ID");
}
