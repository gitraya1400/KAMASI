/** Istilah tingkat aktivitas gunung api (Permen ESDM 15/2011), tanpa angka romawi. Aman dipakai di klien. */
export type StatusName = "Normal" | "Waspada" | "Siaga" | "Awas";

export function statusTextFromLevel(level: number | null | undefined): StatusName {
  switch (level) {
    case 4:
      return "Awas";
    case 3:
      return "Siaga";
    case 2:
      return "Waspada";
    default:
      return "Normal";
  }
}

export const STATUS_COLOR: Record<StatusName, string> = {
  Normal: "#16A34A",
  Waspada: "#EAB308",
  Siaga: "#EA580C",
  Awas: "#DC2626",
};
