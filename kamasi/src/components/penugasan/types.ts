import type { KebutuhanView, KecOption, LembarRingkas, PenugasanView, RelawanOption, TugasView } from "@/lib/ops/penugasan";
import type { ZoneCheck } from "@/lib/ops/zona";

export type { KebutuhanView, KecOption, LembarRingkas, PenugasanView, RelawanOption, TugasView, ZoneCheck };

export interface BoardPayload {
  kecamatan: KecOption[];
  lembar: LembarRingkas[];
  tugas: TugasView[];
  kebutuhan: KebutuhanView[];
  relawan: RelawanOption[];
  kategori: string[];
  readOnly?: boolean;
  scopeLevel?: "provinsi" | "kabupaten";
  userName?: string;
}

export type TugasSaya = TugasView & { saya: PenugasanView };

export interface LaporanSaya {
  id: string;
  kecName: string;
  kabCode: string;
  kabName: string;
  hazard: string;
  summary: string;
  needs: string[];
  urgency: "rendah" | "sedang" | "tinggi";
  hasPhoto: boolean;
  teknis: string;
  kebutuhan: string;
  catatan: string | null;
  dariTugas: boolean;
  createdAt: string;
}

export interface PortalPayload {
  kecamatan: KecOption[];
  tugasSaya: TugasSaya[];
  tugasTerbuka: TugasView[];
  lembar: Record<string, LembarRingkas>;
  laporanSaya: LaporanSaya[];
  kebutuhanOpsi: string[];
  user?: {
    name: string;
    institution: string;
    kabNames: string[];
  };
}

/** fetch JSON dengan pesan galat yang sudah ramah pengguna */
export async function callApi<T = Record<string, unknown>>(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  try {
    const res = await fetch(url, { cache: "no-store", ...init });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Server tidak dapat dihubungi." } as T & { error?: string } };
  }
}
