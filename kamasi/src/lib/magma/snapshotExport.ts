import fs from "node:fs/promises";
import path from "node:path";
import { fetchMagmaV2 } from "@/lib/magma/client";

/**
 * Pengekspor snapshot MAGMA (Fase 3.2): mengambil data terbaru dari MAGMA Open API v2 satu kali,
 * lalu menulis ulang data/snapshot/magma_snapshot.json dengan kunci yang sama seperti yang dibaca seed.
 * Bagian yang gagal diambil tetap memakai isi snapshot lama dan dicatat di snapshot_meta.parts.
 * Hanya bisa jalan pada DATA_MODE=live (fetchMagmaV2 menolak di mode snapshot).
 */

export const SNAPSHOT_PATH = path.resolve(process.cwd(), "data", "snapshot", "magma_snapshot.json");

type Obj = Record<string, unknown>;

/** Membuka bungkus respons MAGMA: array langsung, { data: [] }, atau { data: { data: [] } }. */
function asList(resp: unknown): Obj[] {
  if (Array.isArray(resp)) return resp as Obj[];
  const d = (resp as { data?: unknown } | null)?.data;
  if (Array.isArray(d)) return d as Obj[];
  const dd = (d as { data?: unknown } | null)?.data;
  if (Array.isArray(dd)) return dd as Obj[];
  return [];
}

function asObject(resp: unknown): Obj | null {
  if (!resp || typeof resp !== "object" || Array.isArray(resp)) return null;
  return resp as Obj;
}

export interface SnapshotExportResult {
  ok: boolean;
  path: string;
  fetchedAt: string;
  backupPath: string | null;
  parts: Record<string, { status: "baru" | "lama"; jumlah?: number; error?: string }>;
  requests: number;
}

export async function exportMagmaSnapshot(): Promise<SnapshotExportResult> {
  let old: Obj = {};
  try {
    old = JSON.parse(await fs.readFile(SNAPSHOT_PATH, "utf8")) as Obj;
  } catch {
    old = {};
  }

  const next: Obj = { ...old };
  const parts: SnapshotExportResult["parts"] = {};
  let requests = 0;

  // Berurutan (bukan paralel) agar tidak menabrak batas lokal 40 permintaan/menit
  async function take<T>(key: string, endpoint: string, pick: (resp: unknown) => T | null, count?: (v: T) => number) {
    try {
      requests += 1;
      const resp = await fetchMagmaV2<unknown>(endpoint);
      const value = pick(resp);
      if (value === null || (Array.isArray(value) && value.length === 0)) {
        parts[key] = { status: "lama", error: "respons kosong" };
        return;
      }
      next[key] = value;
      parts[key] = { status: "baru", jumlah: count ? count(value) : Array.isArray(value) ? value.length : undefined };
    } catch (err) {
      parts[key] = { status: "lama", error: err instanceof Error ? err.message : String(err) };
    }
  }

  await take("volcanoes", "/api/v2/volcano/list", asList);
  await take("status_date", "/api/v2/volcano/list/status-date", (resp) => {
    const o = asObject(resp);
    if (!o) return null;
    if (Array.isArray(o.latest)) return o;
    const inner = asObject(o.data);
    if (inner && Array.isArray(inner.latest)) return inner;
    if (Array.isArray(o.data)) return { url: "https://vsi.esdm.go.id", latest: o.data };
    return null;
  }, (v) => ((v as { latest?: unknown[] }).latest ?? []).length);
  await take("vars", "/api/v2/volcano/var", asList);
  await take("vens", "/api/v2/volcano/ven?page=1", asList);
  await take("vonas", "/api/v2/volcano/vona?page=1", asList);
  await take("quakes", "/api/v2/earthquake-tsunami?page=1", asList);
  await take("ground_movements", "/api/v2/ground-movement?page=1", asList);
  await take("visuals", "/api/v2/volcano/visual?page=0&size=30", asList);
  await take("helicorders", "/api/v2/volcano/helicorder?page=0&size=20", asList);
  await take("rektek", "/api/v2/geohazard-dashboard/rektek", asObject, (v) => Object.keys(v).length);
  await take("statistics", "/api/v2/geohazard-dashboard/statistics?period=7", asObject, (v) => Object.keys(v).length);

  // Siaran pers: daftar 10 terbaru + isi lengkap (dipakai ekstraksi dan deteksi klarifikasi hoaks)
  try {
    requests += 1;
    const list = asList(await fetchMagmaV2<unknown>("/api/v2/press-release?limit=10")).slice(0, 10);
    if (list.length > 0) {
      const withContent: Obj[] = [];
      for (const p of list) {
        const route = typeof p.route === "string" ? p.route : "";
        let content = typeof p.content === "string" ? p.content : "";
        if (route && !content) {
          try {
            requests += 1;
            const detail = await fetchMagmaV2<{ data?: { content?: string } }>(
              `/api/v2/press-release/${encodeURIComponent(route)}`
            );
            content = detail.data?.content ?? "";
          } catch {
            // isi kosong; metadata tetap disimpan
          }
        }
        withContent.push({ ...p, content });
      }
      next.press_releases = withContent;
      parts.press_releases = { status: "baru", jumlah: withContent.length };
    } else {
      parts.press_releases = { status: "lama", error: "respons kosong" };
    }
  } catch (err) {
    parts.press_releases = { status: "lama", error: err instanceof Error ? err.message : String(err) };
  }

  const fetchedAt = new Date().toISOString();
  const fresh = Object.values(parts).filter((p) => p.status === "baru").length;
  next.snapshot_meta = {
    fetched_at: fetchedAt,
    source: "MAGMA Indonesia, PVMBG (MAGMA Open API v2, diambil langsung oleh SIAGA OPS)",
    note: "Snapshot untuk DATA_MODE=snapshot (demo offline/pasca-lomba). Bagian berstatus 'lama' memakai isi snapshot sebelumnya.",
    parts,
    previous_fetched_at: (old.snapshot_meta as { fetched_at?: string } | undefined)?.fetched_at ?? null,
  };
  // Titik contoh my-location dipertahankan dari snapshot lama (endpoint wilayah tidak diambil di sini)
  if (old.sample_mylocation) next.sample_mylocation = old.sample_mylocation;

  if (fresh === 0) {
    return { ok: false, path: SNAPSHOT_PATH, fetchedAt, backupPath: null, parts, requests };
  }

  let backupPath: string | null = null;
  if (Object.keys(old).length > 0) {
    const stamp = String((old.snapshot_meta as { fetched_at?: string } | undefined)?.fetched_at ?? "lama")
      .slice(0, 10)
      .replace(/[^0-9-]/g, "");
    backupPath = SNAPSHOT_PATH.replace(/\.json$/, `.${stamp || "lama"}.bak.json`);
    await fs.writeFile(backupPath, JSON.stringify(old, null, 2), "utf8");
  }
  await fs.writeFile(SNAPSHOT_PATH, JSON.stringify(next, null, 2), "utf8");

  return { ok: true, path: SNAPSHOT_PATH, fetchedAt, backupPath, parts, requests };
}
