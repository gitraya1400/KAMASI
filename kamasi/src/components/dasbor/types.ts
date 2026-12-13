import type { DasborData } from "@/lib/ops/dasbor";

export type { DasborRow, KabSummary, ReportRow, DurationStat } from "@/lib/ops/dasbor";

export interface DasborPayload extends DasborData {
  role: "esdm" | "pemda";
  lane: "teknis" | "kebutuhan";
  scopeLevel?: "nasional" | "provinsi" | "kabupaten";
  userName?: string;
}
