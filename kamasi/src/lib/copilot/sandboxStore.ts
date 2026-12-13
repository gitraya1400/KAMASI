import type { OpsRole } from "@/components/auth/AuthContext";
import type { DasborPayload, DasborRow, ReportRow } from "@/components/dasbor/types";
import type { BoardPayload, LaporanSaya, LembarRingkas, PenugasanView, PortalPayload, TugasView } from "@/components/penugasan/types";
import type { LembarDetail, PetaData } from "@/components/peta/types";
import type { DispatchView, KecPoint, LembarSummary, QueueItem, Stage } from "@/lib/ops/queue";
import { extractRecommendationActions } from "@/lib/siagaops/extractor";
import { MATRIX_SOURCE, TINGKAT_KRB_MATRIX } from "@/lib/siagaops/matrix";
import { TIER_RANK, lateness } from "@/lib/siagaops/score";
import { statusTextFromLevel, type StatusName } from "@/lib/siagaops/status";
import type {
  CopilotUiEvent,
  SandboxAuditRow,
  SandboxDispatchPatch,
  SandboxLaporanItem,
  SandboxOriginSession,
  SandboxPenugasanPatch,
  SandboxSimulatedEvent,
  SandboxState,
} from "@/lib/copilot/types";

export const SANDBOX_STORAGE_KEY = "siaga_copilot_sandbox_v1";
const UI_EVENT_NAME = "siaga:copilot-ui";
const STORE_EVENT_NAME = "siaga:copilot-store";

export const COPILOT_SIM_LEMBAR_ID = "lmb-copilot-mar-01";
export const COPILOT_SIM_DISPATCH_ID = "dsp-copilot-mar-1307";
export const COPILOT_SIM_TUGAS_ID = "tgs-copilot-agam-01";
export const COPILOT_SIM_PENUGASAN_ID = "png-copilot-agam-01";
export const COPILOT_SIM_LAPORAN_ID = "lpr-copilot-agam-01";

interface VolcanoPreset {
  code: string;
  name: string;
  lat: number;
  lon: number;
  radiusKm: number;
  officialNumber: string;
  officialText: string;
  kecamatan: Array<{
    kecCode: string;
    kecName: string;
    kabCode: string;
    kabName: string;
    lat: number;
    lon: number;
    popTotal: number;
    krb3Pop: number;
    krb2Pop: number;
    dispatchId: string;
    instansi: string;
    jabatan: string;
  }>;
}

const VOLCANO_PRESETS: Record<string, VolcanoPreset> = {
  MAR: {
    code: "MAR",
    name: "Marapi",
    lat: -0.381,
    lon: 100.473,
    radiusKm: 4.5,
    officialNumber: "VAR-SIM/MAR/COPILOT-01",
    officialText:
      "1. Masyarakat di sekitar G. Marapi dan pendaki/pengunjung/wisatawan agar tidak memasuki dan tidak melakukan kegiatan di dalam wilayah radius 4,5 km dari pusat erupsi (Kawah Verbeek).\n" +
      "2. Masyarakat yang bermukim di sekitar lembah/aliran/bantaran sungai-sungai yang berhulu di puncak G. Marapi agar selalu mewaspadai potensi ancaman bahaya lahar yang dapat terjadi terutama di saat musim hujan.\n" +
      "3. Jika terjadi hujan abu maka masyarakat diimbau untuk menggunakan masker penutup hidung dan mulut untuk menghindari gangguan saluran pernapasan (ISPA).",
    kecamatan: [
      {
        kecCode: "1307090",
        kecName: "Sungai Pua",
        kabCode: "1307",
        kabName: "KABUPATEN AGAM",
        lat: -0.352,
        lon: 100.415,
        popTotal: 27450,
        krb3Pop: 5400,
        krb2Pop: 14200,
        dispatchId: COPILOT_SIM_DISPATCH_ID,
        instansi: "BPBD Kabupaten Agam",
        jabatan: "Kalaksa BPBD Kab. Agam",
      },
      {
        kecCode: "1307080",
        kecName: "Banuhampu",
        kabCode: "1307",
        kabName: "KABUPATEN AGAM",
        lat: -0.335,
        lon: 100.389,
        popTotal: 39120,
        krb3Pop: 2800,
        krb2Pop: 18600,
        dispatchId: "dsp-copilot-mar-1307b",
        instansi: "BPBD Kabupaten Agam",
        jabatan: "Kabid Kedaruratan BPBD Agam",
      },
      {
        kecCode: "1305020",
        kecName: "Sepuluh Koto",
        kabCode: "1305",
        kabName: "KABUPATEN TANAH DATAR",
        lat: -0.447,
        lon: 100.422,
        popTotal: 46800,
        krb3Pop: 4100,
        krb2Pop: 16400,
        dispatchId: "dsp-copilot-mar-1305",
        instansi: "BPBD Kabupaten Tanah Datar",
        jabatan: "Kalaksa BPBD Tanah Datar",
      },
    ],
  },
  MER: {
    code: "MER",
    name: "Merapi",
    lat: -7.541,
    lon: 110.446,
    radiusKm: 7,
    officialNumber: "VAR-SIM/MER/COPILOT-01",
    officialText:
      "1. Potensi bahaya saat ini berupa guguran lava dan awanpanas pada sektor selatan–barat daya meliputi Sungai Boyong, Bedog, Krasak, dan Bebeng sejauh maksimal 7 km.\n" +
      "2. Masyarakat agar tidak melakukan kegiatan apa pun di daerah potensi bahaya serta mewaspadai bahaya lahar dan awanpanas guguran terutama saat terjadi hujan di seputar G. Merapi.\n" +
      "3. Masyarakat agar mengantisipasi gangguan akibat abu vulkanik dari erupsi G. Merapi dengan memakai masker.",
    kecamatan: [
      {
        kecCode: "3404160",
        kecName: "Pakem",
        kabCode: "3404",
        kabName: "KABUPATEN SLEMAN",
        lat: -7.6467,
        lon: 110.4127,
        popTotal: 38200,
        krb3Pop: 6100,
        krb2Pop: 15800,
        dispatchId: "dsp-copilot-mer-3404",
        instansi: "BPBD Kabupaten Sleman",
        jabatan: "Kalaksa BPBD Sleman",
      },
    ],
  },
  SMR: {
    code: "SMR",
    name: "Semeru",
    lat: -8.108,
    lon: 112.922,
    radiusKm: 8,
    officialNumber: "VAR-SIM/SMR/COPILOT-01",
    officialText:
      "1. Tidak melakukan aktivitas apa pun di sektor tenggara di sepanjang Besuk Kobokan sejauh 8 km dari puncak (pusat erupsi).\n" +
      "2. Mewaspadai potensi awan panas, guguran lava, dan lahar di sepanjang aliran sungai/lembah yang berhulu di puncak G. Semeru.",
    kecamatan: [
      {
        kecCode: "3508150",
        kecName: "Pasrujambe",
        kabCode: "3508",
        kabName: "KABUPATEN LUMAJANG",
        lat: -8.1191,
        lon: 113.0802,
        popTotal: 36500,
        krb3Pop: 5200,
        krb2Pop: 12900,
        dispatchId: "dsp-copilot-smr-3508",
        instansi: "BPBD Kabupaten Lumajang",
        jabatan: "Kalaksa BPBD Lumajang",
      },
    ],
  },
  AWU: {
    code: "AWU",
    name: "Awu",
    lat: 3.682,
    lon: 125.455,
    radiusKm: 5,
    officialNumber: "VAR-SIM/AWU/COPILOT-01",
    officialText:
      "1. Masyarakat dan pengunjung/wisatawan agar tidak mendekati dan beraktivitas di dalam radius 5 km dari kawah puncak G. Awu.\n" +
      "2. Masyarakat agar tetap tenang, tidak terpancing isu, dan selalu mengikuti arahan resmi BPBD serta PVMBG.",
    kecamatan: [
      {
        kecCode: "7103090",
        kecName: "Tahuna",
        kabCode: "7103",
        kabName: "KABUPATEN KEPULAUAN SANGIHE",
        lat: 3.6146,
        lon: 125.4836,
        popTotal: 19400,
        krb3Pop: 3400,
        krb2Pop: 9100,
        dispatchId: "dsp-copilot-awu-7103",
        instansi: "BPBD Kab. Kep. Sangihe",
        jabatan: "Kalaksa BPBD Sangihe",
      },
    ],
  },
};

export function createEmptySandboxState(origin: SandboxOriginSession): SandboxState {
  return {
    active: true,
    stepIndex: 0,
    autoPlay: true,
    minimized: false,
    completedStepIds: [],
    adegan: { jenis: "interlude", bab: 0, fase: 0 },
    origin,
    currentActor: {
      id: "usr-esdm-pvmbg",
      email: "esdm.pvmbg@siagaops.local",
      name: "Tim Mitigasi PVMBG & Pos PGA",
      role: "esdm",
      institution: "PVMBG / Pos PGA",
    },
    simulatedEvents: [],
    dispatchOverrides: {},
    virtualTugas: [],
    tugasPatches: {},
    penugasanPatches: {},
    virtualLaporan: [],
    laporanPatches: {},
    auditRows: [],
    lastWaMessage: null,
  };
}

let memoryState: SandboxState | null = null;

export function readSandboxState(): SandboxState | null {
  if (typeof window === "undefined") return null;
  if (memoryState) return memoryState;
  try {
    const raw = window.sessionStorage.getItem(SANDBOX_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SandboxState;
    if (!parsed || typeof parsed !== "object" || !parsed.active) return null;
    memoryState = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function isSandboxActive(): boolean {
  return Boolean(readSandboxState()?.active);
}

export function writeSandboxState(next: SandboxState | null): void {
  memoryState = next;
  if (typeof window === "undefined") return;
  try {
    if (!next) {
      window.sessionStorage.removeItem(SANDBOX_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    /* abaikan jika quota sessionStorage penuh */
  }
  window.dispatchEvent(new CustomEvent(STORE_EVENT_NAME));
}

export function mutateSandboxState(updater: (cur: SandboxState) => SandboxState): SandboxState | null {
  const cur = readSandboxState();
  if (!cur) return null;
  const next = updater(cur);
  writeSandboxState(next);
  return next;
}

export function subscribeSandboxStore(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => listener();
  window.addEventListener(STORE_EVENT_NAME, handler);
  return () => window.removeEventListener(STORE_EVENT_NAME, handler);
}

export function dispatchCopilotUiEvent(detail: CopilotUiEvent): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<CopilotUiEvent>(UI_EVENT_NAME, { detail }));
}

export function subscribeCopilotUiEvent(handler: (evt: CopilotUiEvent) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (e: Event) => {
    const ce = e as CustomEvent<CopilotUiEvent>;
    if (ce.detail) handler(ce.detail);
  };
  window.addEventListener(UI_EVENT_NAME, listener);
  return () => window.removeEventListener(UI_EVENT_NAME, listener);
}

export function appendSandboxAudit(
  state: SandboxState,
  action: string,
  entityType: string,
  entityId: string,
  beforeJson: unknown,
  afterJson: unknown,
  actorOverride?: { email: string; role: OpsRole }
): SandboxAuditRow[] {
  const actor = actorOverride ?? { email: state.currentActor.email, role: state.currentActor.role };
  const row: SandboxAuditRow = {
    id: `9900${String(state.auditRows.length + 1).padStart(3, "0")}`,
    actor_email: actor.email,
    actor_role: actor.role,
    action,
    entity_type: entityType,
    entity_id: entityId,
    before_json: beforeJson,
    after_json:
      typeof afterJson === "object" && afterJson !== null
        ? { ...(afterJson as Record<string, unknown>), mode: "SIMULASI_COPILOT_CACHE" }
        : { nilai: afterJson, mode: "SIMULASI_COPILOT_CACHE" },
    created_at: new Date().toISOString(),
  };
  return [row, ...state.auditRows];
}

export function buildSimulatedVolcanoEvent(volcanoCode: string, statusLevel: number): SandboxSimulatedEvent {
  const code = volcanoCode.toUpperCase();
  const preset = VOLCANO_PRESETS[code] ?? VOLCANO_PRESETS.MAR;
  const level = Math.min(4, Math.max(2, Math.round(statusLevel || 3)));
  const status: StatusName = statusTextFromLevel(level);
  const nowIso = new Date().toISOString();
  const t0Iso = new Date(Date.now() - 18 * 60_000).toISOString();
  const lembarId = code === "MAR" ? COPILOT_SIM_LEMBAR_ID : `lmb-copilot-${code.toLowerCase()}-${Date.now().toString(36)}`;
  const title = `[SIMULASI] G. ${preset.name} - Kenaikan Aktivitas Level ${level === 4 ? "IV (Awas)" : level === 3 ? "III (Siaga)" : "II (Waspada)"}`;
  const tauMenit = level >= 4 ? 30 : level === 3 ? 45 : 90;

  const areasMap = new Map<string, { kab_code: string; kab_name: string; kec_codes: string[] }>();
  for (const k of preset.kecamatan) {
    const cur = areasMap.get(k.kabCode) ?? { kab_code: k.kabCode, kab_name: k.kabName, kec_codes: [] };
    cur.kec_codes.push(k.kecCode);
    areasMap.set(k.kabCode, cur);
  }
  const areas = [...areasMap.values()];

  const lembar: LembarSummary = {
    id: lembarId,
    title,
    hazardType: "VOLCANO",
    volcanoCode: preset.code,
    statusLabel: status,
    statusLevel: level,
    t0: t0Iso,
    berlakuSampai: null,
    sourceType: "VAR",
    officialNumber: preset.officialNumber,
    shareUrl: `https://magma.esdm.go.id/v1/gunung-api/laporan`,
    isSimulation: true,
    areas,
  };

  const items: QueueItem[] = preset.kecamatan.map((k, idx) => {
    const rScore = idx === 0 ? 0.89 : idx === 1 ? 0.74 : 0.68;
    const tier = idx === 0 ? "tinggi" : "sedang";
    const dispatch: DispatchView = {
      id: k.dispatchId,
      stage: "T0",
      status: "terkirim",
      t0: t0Iso,
      t1: null,
      t2: null,
      t3: null,
      t2Note: null,
      t3Note: null,
      kendala: null,
      pengingatAt: null,
      escalatedAt: null,
      eskalasiKe: null,
      penanggungJawab: null,
      kontakJabatan: k.jabatan,
      kontakInstansi: `${k.instansi} [SIMULASI]`,
      tauMenit,
    };
    return {
      key: `${lembarId}:${k.kecCode}`,
      lembarId,
      lembarTitle: title,
      hazard: "VOLCANO",
      statusLabel: status,
      kecCode: k.kecCode,
      kecName: k.kecName,
      kabCode: k.kabCode,
      kabName: k.kabName,
      lat: k.lat,
      lon: k.lon,
      popTotal: k.popTotal,
      exposure: {
        x: k.krb3Pop * 1.0 + k.krb2Pop * 0.67,
        basis: "krb",
        parts: [
          { zona: "KRB III", penduduk: k.krb3Pop, s: 1 },
          { zona: "KRB II", penduduk: k.krb2Pop, s: 0.67 },
        ],
      },
      isEstimate: false,
      r: rScore,
      tier,
      L: lateness(t0Iso, null, tauMenit),
      tauMenit,
      minutesSinceT0: 18,
      stage: "T0",
      overdue: false,
      dispatch,
      v: false,
      vCount: 0,
    };
  });

  const points: KecPoint[] = items.map((it) => ({
    kecCode: it.kecCode,
    kecName: it.kecName,
    kabCode: it.kabCode,
    kabName: it.kabName,
    lat: it.lat,
    lon: it.lon,
    popTotal: it.popTotal,
    tier: it.tier,
    stage: it.stage,
    overdue: it.overdue,
    v: it.v,
    itemKey: it.key,
  }));

  const extracted = extractRecommendationActions(preset.officialText, level, "VOLCANO");
  const detail: LembarDetail = {
    lembar: {
      id: lembarId,
      title,
      hazardType: "VOLCANO",
      volcanoCode: preset.code,
      volcanoName: preset.name,
      status,
      statusLabel: status,
      t0: t0Iso,
      berlakuSampai: null,
      isActive: true,
      isSimulation: true,
      source: {
        type: "VAR",
        number: preset.officialNumber,
        url: "https://magma.esdm.go.id/v1/gunung-api/laporan",
        name: "MAGMA Indonesia - PVMBG (Simulasi Co-Pilot)",
      },
      officialText: preset.officialText,
      radiusKm: preset.radiusKm,
      areas,
    },
    matrix: {
      status,
      row: TINGKAT_KRB_MATRIX[status],
      source: MATRIX_SOURCE,
    },
    usulanB: extracted.actions,
    items,
    reports: [],
    canAct: true,
  };

  void nowIso;
  return {
    lembar,
    detail,
    items,
    points,
    volcanoCode: preset.code,
    statusLevel: level,
  };
}

function applyDispatchPatchToItem(item: QueueItem, overrides: Record<string, SandboxDispatchPatch>): QueueItem {
  if (!item.dispatch) return item;
  const patch = overrides[item.dispatch.id];
  if (!patch) return item;
  const nextDispatch: DispatchView = {
    ...item.dispatch,
    stage: patch.stage,
    status: patch.status,
    t1: patch.t1 !== undefined ? patch.t1 : item.dispatch.t1,
    t2: patch.t2 !== undefined ? patch.t2 : item.dispatch.t2,
    t3: patch.t3 !== undefined ? patch.t3 : item.dispatch.t3,
    t2Note: patch.t2Note !== undefined ? patch.t2Note : item.dispatch.t2Note,
    t3Note: patch.t3Note !== undefined ? patch.t3Note : item.dispatch.t3Note,
    kendala: patch.kendala !== undefined ? patch.kendala : item.dispatch.kendala,
    penanggungJawab: patch.penanggungJawab !== undefined ? patch.penanggungJawab : item.dispatch.penanggungJawab,
  };
  const done = patch.stage === "T2" || patch.stage === "T3";
  return {
    ...item,
    stage: patch.stage,
    overdue: done ? false : item.overdue,
    L: done ? 0 : item.L,
    dispatch: nextDispatch,
  };
}

function applyPenugasanPatch(p: PenugasanView, patch?: SandboxPenugasanPatch): PenugasanView {
  if (!patch) return p;
  return {
    ...p,
    status: patch.status ?? p.status,
    catatanRelawan: patch.catatanRelawan !== undefined ? patch.catatanRelawan : p.catatanRelawan,
    progres: patch.progres !== undefined ? patch.progres : p.progres,
    progresAt: patch.progresAt !== undefined ? patch.progresAt : p.progresAt,
    diputuskanAt: patch.diputuskanAt !== undefined ? patch.diputuskanAt : p.diputuskanAt,
    waCount: p.waCount + (patch.waCountDelta ?? 0),
    waLastAt: patch.waLastAt ?? p.waLastAt,
  };
}

function applyTugasPatches(t: TugasView, state: SandboxState): TugasView {
  const tp = state.tugasPatches[t.id];
  const mergedPenugasan = [...t.penugasan, ...(tp?.addedPenugasan ?? [])].map((p) =>
    applyPenugasanPatch(p, state.penugasanPatches[p.id])
  );
  const terisi = mergedPenugasan.filter((p) => ["diminta", "diterima", "berjalan", "selesai"].includes(p.status)).length;
  const anyRunning = mergedPenugasan.some((p) => p.status === "berjalan");
  const status = tp?.status ?? (t.status === "dibuka" && anyRunning ? "berjalan" : t.status);
  return {
    ...t,
    status,
    penugasan: mergedPenugasan,
    terisi,
  };
}

function applyLaporanPatch(rep: SandboxLaporanItem, state: SandboxState): SandboxLaporanItem {
  const patch = state.laporanPatches[rep.id];
  if (!patch) return rep;
  return {
    ...rep,
    teknis: patch.teknis ?? rep.teknis,
    kebutuhan: patch.kebutuhan ?? rep.kebutuhan,
  };
}

export function mergePetaData(raw: PetaData, state: SandboxState): PetaData {
  const visibleKabs = new Set<string>();
  if (raw.canAct) {
    for (const p of raw.points) visibleKabs.add(p.kabCode);
    for (const it of raw.items) visibleKabs.add(it.kabCode);
  }
  const inScope = (kabCode: string) => !raw.canAct || visibleKabs.size === 0 || visibleKabs.has(kabCode);

  const verifiedKecCounts = new Map<string, number>();
  for (const rawRep of state.virtualLaporan) {
    const rep = applyLaporanPatch(rawRep, state);
    if (rep.teknis.status === "terverifikasi") {
      verifiedKecCounts.set(rep.kecCode, (verifiedKecCounts.get(rep.kecCode) ?? 0) + 1);
    }
  }

  const simLembar: LembarSummary[] = [];
  const simItems: QueueItem[] = [];
  const simPoints: KecPoint[] = [];
  const simVolcanoLevel = new Map<string, number>();

  for (const ev of state.simulatedEvents) {
    const scopedItems = ev.items.filter((i) => inScope(i.kabCode));
    const scopedPoints = ev.points.filter((p) => inScope(p.kabCode));
    if (scopedItems.length > 0) {
      simLembar.push(ev.lembar);
      simItems.push(...scopedItems);
      simPoints.push(...scopedPoints);
    }
    const prev = simVolcanoLevel.get(ev.volcanoCode) ?? 0;
    if (ev.statusLevel > prev) simVolcanoLevel.set(ev.volcanoCode, ev.statusLevel);
  }

  const existingLembarIds = new Set(raw.lembar.map((l) => l.id));
  const mergedLembar = [...simLembar.filter((l) => !existingLembarIds.has(l.id)), ...raw.lembar];

  const existingKeys = new Set(raw.items.map((i) => i.key));
  const combinedItems = [...simItems.filter((i) => !existingKeys.has(i.key)), ...raw.items]
    .map((it) => applyDispatchPatchToItem(it, state.dispatchOverrides))
    .map((it) => {
      const extraV = verifiedKecCounts.get(it.kecCode) ?? 0;
      if (extraV <= 0) return it;
      return { ...it, v: true, vCount: it.vCount + extraV };
    })
    .sort((a, b) => {
      const tr = TIER_RANK[a.tier] - TIER_RANK[b.tier];
      if (tr !== 0) return tr;
      if (b.L !== a.L) return b.L - a.L;
      return b.r - a.r;
    });

  const itemByKec = new Map<string, QueueItem>();
  for (const it of combinedItems) {
    if (!itemByKec.has(it.kecCode)) itemByKec.set(it.kecCode, it);
  }

  const pointMap = new Map<string, KecPoint>();
  for (const p of raw.points) pointMap.set(p.kecCode, p);
  for (const p of simPoints) pointMap.set(p.kecCode, p);

  const mergedPoints = [...pointMap.values()].map((p) => {
    const top = itemByKec.get(p.kecCode);
    if (!top) return p;
    return {
      ...p,
      tier: top.tier,
      stage: top.stage,
      overdue: top.overdue,
      v: top.v,
      itemKey: top.key,
    };
  });

  const mergedVolcanoes = raw.volcanoes.map((v) => {
    const lvl = Math.max(v.status_level, simVolcanoLevel.get(v.code) ?? 0);
    return { ...v, status_level: lvl, status: statusTextFromLevel(lvl) };
  });

  const totals = {
    tinggi: combinedItems.filter((i) => i.tier === "tinggi").length,
    sedang: combinedItems.filter((i) => i.tier === "sedang").length,
    rendah: combinedItems.filter((i) => i.tier === "rendah").length,
    terlambat: combinedItems.filter((i) => i.overdue).length,
    selesai: combinedItems.filter((i) => i.stage === "T3").length,
    v: combinedItems.filter((i) => i.v).length,
    tanpaKontak: combinedItems.filter((i) => !i.dispatch).length,
  };

  return {
    ...raw,
    generatedAt: new Date().toISOString(),
    lembar: mergedLembar,
    items: combinedItems,
    points: mergedPoints,
    volcanoes: mergedVolcanoes,
    totals,
  };
}

export function getSandboxLembarDetail(lembarId: string, raw: LembarDetail | null, state: SandboxState): LembarDetail | null {
  const sim = state.simulatedEvents.find((e) => e.lembar.id === lembarId);
  const base = sim ? sim.detail : raw;
  if (!base) return null;

  const extraReports = state.virtualLaporan
    .map((r) => applyLaporanPatch(r, state))
    .filter((r) => !r.lembarId || r.lembarId === lembarId)
    .map((r) => ({
      id: r.id,
      kec_name: r.kecName,
      kab_name: r.kabName,
      condition_summary: r.summary,
      needs_list: r.needs,
      urgency: r.urgency,
      status_teknis: r.teknis.status,
      status_kebutuhan: r.kebutuhan.status,
      created_at: r.createdAt,
    }));

  return {
    ...base,
    canAct: state.currentActor.role === "pemda",
    items: base.items.map((it) => applyDispatchPatchToItem(it, state.dispatchOverrides)),
    reports: [...extraReports, ...base.reports],
  };
}

function simulatedLembarToRingkas(ev: SandboxSimulatedEvent): LembarRingkas {
  const preset = VOLCANO_PRESETS[ev.volcanoCode] ?? VOLCANO_PRESETS.MAR;
  return {
    id: ev.lembar.id,
    title: ev.lembar.title,
    status: ev.lembar.statusLabel,
    hazard: ev.lembar.hazardType,
    officialText: ev.detail.lembar.officialText,
    officialNumber: ev.lembar.officialNumber,
    shareUrl: ev.lembar.shareUrl,
    t0: ev.lembar.t0,
    radiusKm: ev.detail.lembar.radiusKm,
    klausaLarangan: [`Tidak memasuki dan tidak beraktivitas di dalam radius ${preset.radiusKm} km dari pusat erupsi G. ${preset.name}.`],
    klausaWaspada: ["Waspadai potensi lahar di lembah/aliran sungai berhulu puncak saat hujan serta siapkan masker jika hujan abu."],
    volcano: { code: preset.code, name: preset.name, lat: preset.lat, lon: preset.lon },
    kabCodes: ev.lembar.areas.map((a) => a.kab_code),
    isSimulation: true,
  };
}

export function mergePenugasanBoard(raw: BoardPayload, state: SandboxState): BoardPayload {
  const kabs = new Set(raw.kecamatan.map((k) => k.kabCode));
  const inScope = (kabCode: string) => kabs.size === 0 || kabs.has(kabCode);

  const existingTugasIds = new Set(raw.tugas.map((t) => t.id));
  const simTugas = state.virtualTugas.filter((t) => inScope(t.kabCode) && !existingTugasIds.has(t.id));
  const mergedTugas = [...simTugas, ...raw.tugas].map((t) => applyTugasPatches(t, state));

  const existingLembarIds = new Set(raw.lembar.map((l) => l.id));
  const simLembar = state.simulatedEvents
    .map(simulatedLembarToRingkas)
    .filter((l) => !existingLembarIds.has(l.id) && l.kabCodes.some(inScope));

  return {
    ...raw,
    lembar: [...simLembar, ...raw.lembar],
    tugas: mergedTugas,
  };
}

export function mergeRelawanPortal(raw: PortalPayload, state: SandboxState): PortalPayload {
  const kabs = new Set(raw.kecamatan.map((k) => k.kabCode));
  const actorId = state.currentActor.id;

  const extraTugasSaya: PortalPayload["tugasSaya"] = [];
  const extraTugasTerbuka: TugasView[] = [];
  const existingSayaIds = new Set(raw.tugasSaya.map((t) => t.id));
  const existingTerbukaIds = new Set(raw.tugasTerbuka.map((t) => t.id));

  for (const rawT of state.virtualTugas) {
    const t = applyTugasPatches(rawT, state);
    const mine = t.penugasan.find((p) => p.relawanId === actorId) ?? (actorId === "usr-relawan-agam" ? t.penugasan[0] : undefined);
    if (mine && !existingSayaIds.has(t.id)) {
      extraTugasSaya.push({ ...t, saya: mine });
    } else if (!mine && kabs.has(t.kabCode) && !existingTerbukaIds.has(t.id)) {
      extraTugasTerbuka.push(t);
    }
  }

  const mergedTugasSaya = [
    ...extraTugasSaya,
    ...raw.tugasSaya.map((t) => {
      const patched = applyTugasPatches(t, state);
      const saya = applyPenugasanPatch(t.saya, state.penugasanPatches[t.saya.id]);
      return { ...patched, saya };
    }),
  ];

  const mergedLembar: Record<string, LembarRingkas> = { ...raw.lembar };
  for (const ev of state.simulatedEvents) {
    mergedLembar[ev.lembar.id] = simulatedLembarToRingkas(ev);
  }

  const extraLaporan: LaporanSaya[] = state.virtualLaporan
    .map((r) => applyLaporanPatch(r, state))
    .map((r) => ({
      id: r.id,
      kecName: r.kecName,
      kabCode: r.kabCode,
      kabName: r.kabName,
      hazard: r.hazard,
      summary: r.summary,
      needs: r.needs,
      urgency: r.urgency,
      hasPhoto: false,
      teknis: r.teknis.status,
      kebutuhan: r.kebutuhan.status,
      catatan: r.teknis.catatan || r.kebutuhan.catatan,
      dariTugas: r.dariTugas,
      createdAt: r.createdAt,
    }));

  const existingLapIds = new Set(raw.laporanSaya.map((l) => l.id));

  return {
    ...raw,
    tugasSaya: mergedTugasSaya,
    tugasTerbuka: [...extraTugasTerbuka, ...raw.tugasTerbuka],
    lembar: mergedLembar,
    laporanSaya: [...extraLaporan.filter((l) => !existingLapIds.has(l.id)), ...raw.laporanSaya],
  };
}

export function mergeDasborPayload(raw: DasborPayload, state: SandboxState): DasborPayload {
  // Bangun peta kec+lembar yang dipatch dari dispatchOverrides (termasuk simulatedEvents)
  const patchedByKey = new Map<string, { stage: Stage; d1: number | null; d2: number | null; d3: number | null }>();
  for (const ev of state.simulatedEvents) {
    for (const it of ev.items) {
      if (it.dispatch && state.dispatchOverrides[it.dispatch.id]) {
        const p = state.dispatchOverrides[it.dispatch.id];
        patchedByKey.set(it.key, {
          stage: p.stage,
          d1: p.t1 ? 4 : null,
          d2: p.t2 ? 9 : null,
          d3: p.t3 ? 16 : null,
        });
      }
    }
  }

  // Tambahkan baris simulasi ke byKab bila ada
  const byKabMap = new Map(raw.byKab.map((k) => [k.kabCode, { ...k, stages: { ...k.stages }, rows: [...k.rows] }]));
  for (const ev of state.simulatedEvents) {
    for (const rawIt of ev.items) {
      const it = applyDispatchPatchToItem(rawIt, state.dispatchOverrides);
      const kab = byKabMap.get(it.kabCode);
      if (!kab) continue;
      if (kab.rows.some((r) => r.key === it.key)) continue;
      const done = it.stage === "T2" || it.stage === "T3";
      const row: DasborRow = {
        key: it.key,
        lembarId: it.lembarId,
        lembarTitle: it.lembarTitle,
        hazard: it.hazard,
        statusLabel: it.statusLabel,
        kecName: it.kecName,
        kabCode: it.kabCode,
        kabName: it.kabName,
        tier: it.tier,
        stage: it.stage,
        hasContact: Boolean(it.dispatch),
        kontak: it.dispatch?.kontakInstansi ?? null,
        t0: it.dispatch?.t0 ?? ev.lembar.t0,
        d1: it.dispatch?.t1 ? 4 : null,
        d2: it.dispatch?.t2 ? 9 : null,
        d3: it.dispatch?.t3 ? 15 : null,
        minutesSinceT0: it.minutesSinceT0,
        tauMenit: it.tauMenit,
        L: it.L,
        overdue: it.overdue,
        lateDone: false,
        escalated: false,
        eskalasiKe: null,
        kendala: it.dispatch?.kendala ?? null,
        v: it.v,
      };
      kab.rows.unshift(row);
      kab.total += 1;
      kab.stages[it.stage] += 1;
      if (done && kab.medianD2 === null) kab.medianD2 = 9;
    }
  }

  const byKab = [...byKabMap.values()];
  const allRows = byKab.flatMap((k) => k.rows);
  const totals = {
    wilayah: allRows.length,
    tanpaKontak: allRows.filter((r) => !r.hasContact).length,
    terlambat: allRows.filter((r) => r.overdue).length,
    eskalasi: allRows.filter((r) => r.escalated).length,
    selesai: allRows.filter((r) => r.stage === "T3").length,
    dalamTau: allRows.filter((r) => r.d2 !== null && !r.lateDone).length,
    denganT2: allRows.filter((r) => r.d2 !== null).length,
  };

  const extraReports: ReportRow[] = state.virtualLaporan
    .map((r) => applyLaporanPatch(r, state))
    .map((r) => ({
      id: r.id,
      reporterName: r.reporterName,
      lembarTitle: r.lembarTitle,
      kabCode: r.kabCode,
      kabName: r.kabName,
      kecName: r.kecName,
      hazard: r.hazard,
      summary: r.summary,
      needs: r.needs,
      urgency: r.urgency,
      hasPhoto: false,
      createdAt: r.createdAt,
      teknis: r.teknis,
      kebutuhan: r.kebutuhan,
      isSimulation: true,
    }));

  const existingIds = new Set(raw.reports.map((r) => r.id));
  const mergedReports = [
    ...extraReports.filter((r) => !existingIds.has(r.id)),
    ...raw.reports.map((r) => {
      const patch = state.laporanPatches[r.id];
      if (!patch) return r;
      return {
        ...r,
        teknis: patch.teknis ?? r.teknis,
        kebutuhan: patch.kebutuhan ?? r.kebutuhan,
      };
    }),
  ];

  void patchedByKey;
  return {
    ...raw,
    generatedAt: new Date().toISOString(),
    totals,
    byKab,
    ranking: {
      ...raw.ranking,
      cepat: allRows
        .filter((r) => r.d2 !== null)
        .sort((a, b) => (a.d2 ?? 9999) - (b.d2 ?? 9999))
        .slice(0, 8),
    },
    reports: mergedReports,
  };
}

export function mergeAdminAudit(
  raw: { rows: SandboxAuditRow[]; nextBefore: string | null; actions: Array<{ action: string; n: number }>; total: number },
  state: SandboxState,
  searchParams: URLSearchParams
) {
  const actionF = searchParams.get("action")?.trim() || null;
  const roleF = searchParams.get("role")?.trim() || null;
  const qF = searchParams.get("q")?.trim().toLowerCase() || null;
  const beforeF = searchParams.get("before");

  // Jangan selipkan ulang pada halaman pagination lanjutan
  const matchingVirtual = beforeF
    ? []
    : state.auditRows.filter((r) => {
        if (actionF && r.action !== actionF) return false;
        if (roleF && r.actor_role !== roleF) return false;
        if (qF) {
          const hay = `${r.actor_email} ${r.entity_id} ${r.entity_type} ${r.action}`.toLowerCase();
          if (!hay.includes(qF)) return false;
        }
        return true;
      });

  const actionCounts = new Map(raw.actions.map((a) => [a.action, a.n]));
  for (const r of state.auditRows) {
    actionCounts.set(r.action, (actionCounts.get(r.action) ?? 0) + 1);
  }

  return {
    ...raw,
    rows: [...matchingVirtual, ...raw.rows],
    actions: [...actionCounts.entries()]
      .map(([action, n]) => ({ action, n }))
      .sort((a, b) => b.n - a.n),
    total: raw.total + state.auditRows.length,
  };
}
