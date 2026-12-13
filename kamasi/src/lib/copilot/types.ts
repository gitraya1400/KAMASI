import type { OpsRole } from "@/components/auth/AuthContext";
import type { LembarDetail } from "@/components/peta/types";
import type { KecPoint, LembarSummary, QueueItem, Stage } from "@/lib/ops/queue";
import type { LaporanSaya, PenugasanView, TugasView } from "@/components/penugasan/types";
import type { PenugasanStatus } from "@/lib/ops/penugasan";
import type { WaMessage } from "@/components/penugasan/WaModal";

export interface SandboxDispatchPatch {
  stage: Stage;
  status: string;
  t1?: string | null;
  t2?: string | null;
  t3?: string | null;
  t2Note?: string | null;
  t3Note?: string | null;
  kendala?: string | null;
  penanggungJawab?: string | null;
}

export interface SandboxPenugasanPatch {
  status?: PenugasanStatus;
  catatanRelawan?: string | null;
  progres?: string | null;
  progresAt?: string | null;
  diputuskanAt?: string | null;
  waCountDelta?: number;
  waLastAt?: string | null;
}

export interface SandboxTugasPatch {
  status?: TugasView["status"];
  addedPenugasan?: PenugasanView[];
}

export interface SandboxLaporanItem {
  id: string;
  reporterId: string;
  reporterName: string;
  lembarId: string | null;
  lembarTitle: string | null;
  kabCode: string;
  kabName: string;
  kecCode: string;
  kecName: string;
  lat: number;
  lon: number;
  hazard: string;
  summary: string;
  needs: string[];
  urgency: "rendah" | "sedang" | "tinggi";
  hasPhoto: boolean;
  dariTugas: boolean;
  createdAt: string;
  teknis: { status: string; oleh: string | null; at: string | null; catatan: string | null };
  kebutuhan: { status: string; oleh: string | null; at: string | null; catatan: string | null };
}

export interface SandboxLaporanPatch {
  teknis?: { status: string; oleh: string | null; at: string | null; catatan: string | null };
  kebutuhan?: { status: string; oleh: string | null; at: string | null; catatan: string | null };
}

export interface SandboxAuditRow {
  id: string;
  actor_email: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  before_json: unknown;
  after_json: unknown;
  created_at: string;
}

export interface SandboxSimulatedEvent {
  lembar: LembarSummary;
  detail: LembarDetail;
  items: QueueItem[];
  points: KecPoint[];
  volcanoCode: string;
  statusLevel: number;
}

export interface SandboxOriginSession {
  userId: string | null;
  role: OpsRole | null;
  path: string;
}

/** Adegan yang sedang tampil di auto-demo: interlude antarperan, langkah aksi, atau penutup */
export type CopilotAdegan =
  | { jenis: "interlude"; bab: number; fase: number }
  | { jenis: "langkah" }
  | { jenis: "penutup" };

export interface SandboxState {
  active: boolean;
  stepIndex: number;
  autoPlay: boolean;
  minimized: boolean;
  completedStepIds: string[];
  /** Opsional agar cache lama di sessionStorage tetap terbaca */
  adegan?: CopilotAdegan;
  origin: SandboxOriginSession;
  currentActor: {
    id: string;
    email: string;
    name: string;
    role: OpsRole;
    institution: string;
  };
  simulatedEvents: SandboxSimulatedEvent[];
  dispatchOverrides: Record<string, SandboxDispatchPatch>;
  virtualTugas: TugasView[];
  tugasPatches: Record<string, SandboxTugasPatch>;
  penugasanPatches: Record<string, SandboxPenugasanPatch>;
  virtualLaporan: SandboxLaporanItem[];
  laporanPatches: Record<string, SandboxLaporanPatch>;
  auditRows: SandboxAuditRow[];
  lastWaMessage: { relawanName: string; msg: WaMessage } | null;
}

export type CopilotUiEvent =
  | { type: "peta:refresh" }
  | { type: "peta:set-tab"; tab: "antrean" | "kejadian" }
  | { type: "peta:open-volcano"; volcanoCode: string }
  | { type: "peta:open-first-item"; kabCode?: string; lembarId?: string }
  | { type: "peta:close-drawers" }
  | { type: "penugasan:refresh" }
  | { type: "penugasan:open-tugas"; tugasId: string }
  | { type: "penugasan:open-wa"; relawanName: string; msg: WaMessage }
  | { type: "penugasan:close-modals" }
  | { type: "relawan:refresh" }
  | { type: "relawan:set-tab"; tab: "tugas" | "lapor" | "laporan" }
  | { type: "dasbor:refresh" }
  | { type: "dasbor:set-tab"; tab: "waktu" | "verifikasi" }
  | { type: "admin:refresh" };

export interface CopilotTourStep {
  id: string;
  chapter: string;
  title: string;
  role: OpsRole;
  demoUserId: string;
  actorLabel: string;
  route: string;
  /** Atribut data-tour pada elemen target yang disorot (opsional) */
  targetSelector?: string;
  /** Penjelasan singkat maskot (1-2 kalimat) */
  narration: string;
  /** Ringkasan apa yang terjadi di balik layar / nilai tambah sistem */
  highlight: string;
  /** Label tombol aksi otomatis langkah ini */
  actionLabel: string;
  /** Label setelah aksi langkah ini dijalankan */
  actionDoneLabel: string;
  /** Petunjuk bernomor di dekat elemen target (maks. 2 baris pendek) */
  petunjuk: string[];
}

export type { LaporanSaya };
