import type { KecPoint, LembarSummary, QueueItem } from "@/lib/ops/queue";
import type { ScoreParams, SensitivityRow } from "@/lib/siagaops/score";
import type { StatusName } from "@/lib/siagaops/status";
import type { ExtractedActionItem } from "@/lib/siagaops/extractor";
import type { KrbZone } from "@/lib/siagaops/matrix";

export interface PetaData {
  generatedAt: string;
  canAct: boolean;
  lembar: LembarSummary[];
  items: QueueItem[];
  points: KecPoint[];
  volcanoes: Array<{
    code: string;
    name: string;
    lat: number;
    lon: number;
    status_level: number;
    status: StatusName;
    status_since?: string | null;
  }>;
  /** Asal data status gunung: mode, waktu terakhir diambil dari MAGMA, dan apakah sudah bukan data terkini */
  sumber?: { mode: "live" | "snapshot"; fetchedAt: string | null; stale: boolean };
  totals: {
    tinggi: number;
    sedang: number;
    rendah: number;
    terlambat: number;
    selesai: number;
    v: number;
    tanpaKontak: number;
  };
  params: ScoreParams;
  sensitivity: SensitivityRow[];
}

export interface LembarDetail {
  lembar: {
    id: string;
    title: string;
    hazardType: string;
    volcanoCode: string | null;
    volcanoName: string | null;
    status: StatusName | null;
    statusLabel: string;
    t0: string;
    berlakuSampai: string | null;
    isActive: boolean;
    isSimulation: boolean;
    source: { type: string; number: string | null; url: string | null; name: string };
    officialText: string;
    radiusKm: number | null;
    areas: Array<{ kab_code: string; kab_name: string; kec_codes: string[] }>;
  };
  matrix: { status: StatusName; row: Record<KrbZone, string>; source: string } | null;
  usulanB: ExtractedActionItem[];
  items: QueueItem[];
  reports: Array<{
    id: string;
    kec_name: string | null;
    kab_name: string | null;
    condition_summary: string;
    needs_list: string[];
    urgency: string;
    status_teknis: string;
    status_kebutuhan: string;
    created_at: string;
  }>;
  canAct: boolean;
}
