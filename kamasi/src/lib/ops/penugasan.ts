import path from "node:path";
import type { DbExecutor } from "@/lib/db";
import { parseJsonField } from "@/lib/db";
import type { AffectedArea } from "@/lib/ops/queue";
import { lembarAreaFilter } from "@/lib/ops/scope";
import { laranganClauses, waspadaClauses } from "@/lib/ops/zona";
import { extractRadiusKm } from "@/lib/siagaops/extractor";
import { statusTextFromLevel } from "@/lib/siagaops/status";

/** Data halaman Penugasan (Pemda, guide F5) dan Portal Relawan (F3 + tugas F5). */

/** Kategori tugas aman untuk relawan (taksonomi guide 7.2 butir 3–4 + pendataan). Ditentukan Pemda. */
export const KATEGORI_TUGAS = ["Penyampaian informasi ke warga", "Kesiapsiagaan", "Pendataan lapangan", "Dukungan posko"] as const;

/** Folder foto laporan (di luar public/, disajikan lewat /api/laporan/[id]/foto setelah cek peran). */
export const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");

/** Pilihan cepat kebutuhan di form laporan relawan (boleh ditambah satu isian bebas). */
export const KEBUTUHAN_OPSI = [
  "Masker",
  "Air bersih",
  "Info ke warga",
  "Teks rekomendasi resmi",
  "Evakuasi kelompok rentan",
  "Logistik posko",
  "Layanan kesehatan",
  "Pantau alur sungai",
  "Evaluasi teknis Badan Geologi",
] as const;

export type PenugasanStatus ="ditawarkan" | "diminta" | "diterima" | "ditolak_pemda" | "ditolak_relawan" | "berjalan" | "selesai";
export const AKTIF: PenugasanStatus[] = ["diminta", "diterima", "berjalan"];

export interface LembarRingkas {
  id: string;
  title: string;
  status: string;
  hazard: string;
  officialText: string;
  officialNumber: string | null;
  shareUrl: string | null;
  t0: string;
  radiusKm: number | null;
  klausaLarangan: string[];
  klausaWaspada: string[];
  volcano: { code: string; name: string; lat: number; lon: number } | null;
  kabCodes: string[];
  isSimulation: boolean;
}

export interface PenugasanView {
  id: string;
  relawanId: string;
  relawanName: string;
  relawanInstitution: string;
  hasWa: boolean;
  asal: "tawaran_relawan" | "dipilih_pemda";
  status: PenugasanStatus;
  catatanRelawan: string | null;
  progres: string | null;
  progresAt: string | null;
  diputuskanAt: string | null;
  createdAt: string;
  waCount: number;
  waLastAt: string | null;
}

export interface TugasView {
  id: string;
  judul: string;
  kategori: string;
  deskripsi: string;
  kabCode: string;
  kabName: string;
  kecCode: string | null;
  kecName: string | null;
  lat: number | null;
  lon: number | null;
  kebutuhan: number;
  zonaKrb: string | null;
  /** magma = kelas dari peta KRB MAGMA di titik; estimasi = cadangan per kecamatan */
  zonaSumber: "magma" | "estimasi" | null;
  peringatan: string | null;
  status: "dibuka" | "berjalan" | "selesai" | "ditutup";
  lembarId: string | null;
  laporanId: string | null;
  dibuatOleh: string;
  createdAt: string;
  isSimulation: boolean;
  penugasan: PenugasanView[];
  terisi: number;
}

export interface KecOption {
  code: string;
  name: string;
  kabCode: string;
  kabName: string;
  lat: number;
  lon: number;
}

const LEMBAR_COLS = `l.id, l.title, l.hazard_type, l.status_label, l.status_level, l.official_text, l.official_number,
  l.official_share_url, l.t0_issued_at, l.affected_areas, l.is_simulation, l.volcano_code,
  v.name AS volcano_name, v.lat AS volcano_lat, v.lon AS volcano_lon`;

interface LembarRow {
  id: string;
  title: string;
  hazard_type: string;
  status_label: string;
  status_level: number | null;
  official_text: string;
  official_number: string | null;
  official_share_url: string | null;
  t0_issued_at: string;
  affected_areas: unknown;
  is_simulation: boolean;
  volcano_code: string | null;
  volcano_name: string | null;
  volcano_lat: number | null;
  volcano_lon: number | null;
}

export function toLembarRingkas(l: LembarRow): LembarRingkas {
  return {
    id: l.id,
    title: l.title.replace(/^\[SIMULASI\]\s*/, ""),
    status: l.hazard_type === "VOLCANO" ? statusTextFromLevel(l.status_level) : l.status_label,
    hazard: l.hazard_type,
    officialText: l.official_text,
    officialNumber: l.official_number,
    shareUrl: l.official_share_url,
    t0: l.t0_issued_at,
    radiusKm: extractRadiusKm(l.official_text),
    klausaLarangan: laranganClauses(l.official_text),
    klausaWaspada: waspadaClauses(l.official_text),
    volcano:
      l.volcano_code && l.volcano_name && l.volcano_lat !== null && l.volcano_lon !== null
        ? { code: l.volcano_code, name: l.volcano_name, lat: l.volcano_lat, lon: l.volcano_lon }
        : null,
    kabCodes: parseJsonField<AffectedArea[]>(l.affected_areas, []).map((a) => a.kab_code),
    isSimulation: l.is_simulation,
  };
}

export async function loadLembarAktif(db: DbExecutor, scope: string[] | null): Promise<LembarRingkas[]> {
  const rows = await db.query<LembarRow>(
    `SELECT ${LEMBAR_COLS}
       FROM lembar_rekomendasi l LEFT JOIN volcanoes v ON v.code = l.volcano_code
      WHERE l.is_active = TRUE AND ${lembarAreaFilter("l", 1)}
      ORDER BY l.t0_issued_at DESC`,
    [scope]
  );
  return rows.map(toLembarRingkas);
}

export async function loadLembarById(db: DbExecutor, id: string): Promise<(LembarRingkas & { statusLevel: number | null; volcanoCode: string | null }) | null> {
  const row = await db.queryOne<LembarRow>(
    `SELECT ${LEMBAR_COLS} FROM lembar_rekomendasi l LEFT JOIN volcanoes v ON v.code = l.volcano_code WHERE l.id = $1`,
    [id]
  );
  return row ? { ...toLembarRingkas(row), statusLevel: row.status_level, volcanoCode: row.volcano_code } : null;
}

export async function loadKecamatan(db: DbExecutor, scope: string[]): Promise<KecOption[]> {
  const rows = await db.query<{ kec_code: string; kec_name: string; kab_code: string; kab_name: string; lat: number; lon: number }>(
    "SELECT kec_code, kec_name, kab_code, kab_name, lat, lon FROM wilayah_paparan WHERE kab_code = ANY($1::text[]) ORDER BY kab_code, kec_name",
    [scope]
  );
  return rows.map((r) => ({ code: r.kec_code, name: r.kec_name, kabCode: r.kab_code, kabName: r.kab_name, lat: r.lat, lon: r.lon }));
}

async function loadTugas(db: DbExecutor, where: string, params: unknown[]): Promise<TugasView[]> {
  const tugas = await db.query<{
    id: string;
    judul: string;
    kategori: string;
    deskripsi_tugas: string;
    kab_code: string;
    kab_name: string;
    kec_code: string | null;
    kec_name: string | null;
    lat: number | null;
    lon: number | null;
    kebutuhan_relawan: number;
    zona_krb: string | null;
    zona_sumber: TugasView["zonaSumber"];
    alasan_larangan: string | null;
    status: TugasView["status"];
    lembar_id: string | null;
    laporan_id: string | null;
    dibuat_oleh: string;
    created_at: string;
    is_simulation: boolean;
  }>(
    `SELECT id, judul, kategori, deskripsi_tugas, kab_code, kab_name, kec_code, kec_name, lat, lon, kebutuhan_relawan,
            zona_krb, zona_sumber, alasan_larangan, status, lembar_id, laporan_id, dibuat_oleh, created_at, is_simulation
       FROM tugas_relawan t WHERE ${where}
      ORDER BY CASE status WHEN 'dibuka' THEN 0 WHEN 'berjalan' THEN 1 WHEN 'selesai' THEN 2 ELSE 3 END, created_at DESC`,
    params
  );
  if (tugas.length === 0) return [];

  const pen = await db.query<{
    id: string;
    tugas_id: string;
    relawan_id: string;
    name: string;
    institution: string;
    wa_number: string | null;
    asal: PenugasanView["asal"];
    status: PenugasanStatus;
    catatan_relawan: string | null;
    progres_catatan: string | null;
    progres_at: string | null;
    diputuskan_at: string | null;
    created_at: string;
    wa_count: number;
    wa_last: string | null;
  }>(
    `SELECT p.id, p.tugas_id, p.relawan_id, u.name, u.institution, u.wa_number, p.asal, p.status, p.catatan_relawan,
            p.progres_catatan, p.progres_at, p.diputuskan_at, p.created_at,
            (SELECT COUNT(*)::int FROM pesan_wa w WHERE w.penugasan_id = p.id) AS wa_count,
            (SELECT MAX(w.dibuat_at) FROM pesan_wa w WHERE w.penugasan_id = p.id) AS wa_last
       FROM penugasan p JOIN ops_users u ON u.id = p.relawan_id
      WHERE p.tugas_id = ANY($1::text[])
      ORDER BY p.created_at`,
    [tugas.map((t) => t.id)]
  );

  return tugas.map((t) => {
    const list: PenugasanView[] = pen
      .filter((p) => p.tugas_id === t.id)
      .map((p) => ({
        id: p.id,
        relawanId: p.relawan_id,
        relawanName: p.name,
        relawanInstitution: p.institution,
        hasWa: Boolean(p.wa_number),
        asal: p.asal,
        status: p.status,
        catatanRelawan: p.catatan_relawan,
        progres: p.progres_catatan,
        progresAt: p.progres_at,
        diputuskanAt: p.diputuskan_at,
        createdAt: p.created_at,
        waCount: Number(p.wa_count),
        waLastAt: p.wa_last,
      }));
    return {
      id: t.id,
      judul: t.judul,
      kategori: t.kategori,
      deskripsi: t.deskripsi_tugas,
      kabCode: t.kab_code,
      kabName: t.kab_name,
      kecCode: t.kec_code,
      kecName: t.kec_name,
      lat: t.lat,
      lon: t.lon,
      kebutuhan: t.kebutuhan_relawan,
      zonaKrb: t.zona_krb,
      zonaSumber: t.zona_sumber,
      peringatan: t.alasan_larangan,
      status: t.status,
      lembarId: t.lembar_id,
      laporanId: t.laporan_id,
      dibuatOleh: t.dibuat_oleh,
      createdAt: t.created_at,
      isSimulation: t.is_simulation,
      penugasan: list,
      terisi: list.filter((p) => p.status === "diterima" || p.status === "berjalan" || p.status === "selesai").length,
    };
  });
}

export interface KebutuhanView {
  id: string;
  kecCode: string;
  kecName: string;
  kabCode: string;
  kabName: string;
  lat: number;
  lon: number;
  summary: string;
  needs: string[];
  urgency: "rendah" | "sedang" | "tinggi";
  lembarId: string | null;
  reporterName: string;
  createdAt: string;
  tugasId: string | null;
  isSimulation: boolean;
}

export interface RelawanOption {
  id: string;
  name: string;
  institution: string;
  kabCodes: string[];
  kabNames: string[];
  hasWa: boolean;
  aktif: number;
}

export async function loadPenugasanBoard(db: DbExecutor, scope: string[]) {
  const [kecamatan, lembar, tugas, kebutuhanRows, relawanRows] = await Promise.all([
    loadKecamatan(db, scope),
    loadLembarAktif(db, scope),
    loadTugas(db, "t.kab_code = ANY($1::text[])", [scope]),
    db.query<{
      id: string;
      kec_code: string;
      kec_name: string;
      kab_code: string;
      kab_name: string;
      lat: number;
      lon: number;
      condition_summary: string;
      needs_list: unknown;
      urgency: KebutuhanView["urgency"];
      lembar_id: string | null;
      reporter_name: string;
      created_at: string;
      tugas_id: string | null;
      is_simulation: boolean;
    }>(
      `SELECT r.id, r.kec_code, r.kec_name, r.kab_code, r.kab_name, r.lat, r.lon, r.condition_summary, r.needs_list,
              r.urgency, r.lembar_id, r.reporter_name, r.created_at, r.is_simulation,
              (SELECT t.id FROM tugas_relawan t WHERE t.laporan_id = r.id ORDER BY t.created_at DESC LIMIT 1) AS tugas_id
         FROM laporan_lapangan r
        WHERE r.status_kebutuhan = 'terverifikasi' AND r.kab_code = ANY($1::text[])
        ORDER BY CASE r.urgency WHEN 'tinggi' THEN 0 WHEN 'sedang' THEN 1 ELSE 2 END, r.created_at DESC`,
      [scope]
    ),
    db.query<{ id: string; name: string; institution: string; wa_number: string | null; kab_codes: string[]; kab_names: string[]; aktif: number }>(
      `SELECT u.id, u.name, u.institution, u.wa_number,
              ARRAY(SELECT w.kab_code FROM wilayah_kerja w WHERE w.user_id = u.id ORDER BY w.kab_code) AS kab_codes,
              ARRAY(
                SELECT COALESCE(a.name, w.kab_code)
                  FROM wilayah_kerja w LEFT JOIN admin_areas a ON a.code = w.kab_code
                 WHERE w.user_id = u.id
                 ORDER BY w.kab_code
              ) AS kab_names,
              (SELECT COUNT(*)::int FROM penugasan p WHERE p.relawan_id = u.id AND p.status = ANY($2::text[])) AS aktif
         FROM ops_users u
        WHERE u.role = 'relawan' AND u.is_active = TRUE
          AND EXISTS (SELECT 1 FROM wilayah_kerja w WHERE w.user_id = u.id AND w.kab_code = ANY($1::text[]))
        ORDER BY u.name`,
      [scope, AKTIF]
    ),
  ]);

  const kebutuhan: KebutuhanView[] = kebutuhanRows.map((r) => ({
    id: r.id,
    kecCode: r.kec_code,
    kecName: r.kec_name,
    kabCode: r.kab_code,
    kabName: r.kab_name,
    lat: r.lat,
    lon: r.lon,
    summary: r.condition_summary,
    needs: parseJsonField<string[]>(r.needs_list, []),
    urgency: r.urgency,
    lembarId: r.lembar_id,
    reporterName: r.reporter_name,
    createdAt: r.created_at,
    tugasId: r.tugas_id,
    isSimulation: r.is_simulation,
  }));

  const relawan: RelawanOption[] = relawanRows.map((r) => ({
    id: r.id,
    name: r.name,
    institution: r.institution,
    kabCodes: r.kab_codes,
    kabNames: r.kab_names,
    hasWa: Boolean(r.wa_number),
    aktif: Number(r.aktif),
  }));

  return { kecamatan, lembar, tugas, kebutuhan, relawan };
}

export async function loadRelawanPortal(db: DbExecutor, userId: string, scope: string[]) {
  const [kecamatan, mine, open, laporan] = await Promise.all([
    loadKecamatan(db, scope),
    loadTugas(db, "EXISTS (SELECT 1 FROM penugasan p WHERE p.tugas_id = t.id AND p.relawan_id = $1)", [userId]),
    loadTugas(
      db,
      `t.kab_code = ANY($1::text[]) AND t.status IN ('dibuka', 'berjalan')
         AND NOT EXISTS (SELECT 1 FROM penugasan p WHERE p.tugas_id = t.id AND p.relawan_id = $2)`,
      [scope, userId]
    ),
    db.query<{
      id: string;
      kec_name: string;
      kab_code: string;
      kab_name: string;
      hazard_type: string;
      condition_summary: string;
      needs_list: unknown;
      urgency: string;
      photo_path: string | null;
      status_teknis: string;
      status_kebutuhan: string;
      teknis_catatan: string | null;
      kebutuhan_catatan: string | null;
      penugasan_id: string | null;
      created_at: string;
    }>(
      `SELECT id, kec_name, kab_code, kab_name, hazard_type, condition_summary, needs_list, urgency, photo_path, status_teknis,
              status_kebutuhan, teknis_catatan, kebutuhan_catatan, penugasan_id, created_at
         FROM laporan_lapangan WHERE reporter_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [userId]
    ),
  ]);

  // Teks A hanya untuk lembar yang terkait tugas yang terlihat oleh relawan ini (DATABASE.md §5)
  const lembarIds = [...new Set([...mine, ...open].map((t) => t.lembarId).filter((x): x is string => Boolean(x)))];
  const lembar: Record<string, LembarRingkas> = {};
  for (const id of lembarIds) {
    const l = await loadLembarById(db, id);
    if (l) lembar[id] = l;
  }

  const myId = (t: TugasView) => t.penugasan.find((p) => p.relawanId === userId);
  return {
    kecamatan,
    tugasSaya: mine
      .map((t) => {
        const p = myId(t)!;
        // Relawan hanya melihat penugasannya sendiri, bukan daftar relawan lain
        return { ...t, penugasan: [], saya: p };
      })
      .sort((a, b) => Number(!AKTIF.includes(a.saya.status)) - Number(!AKTIF.includes(b.saya.status))),
    tugasTerbuka: open.filter((t) => t.terisi < t.kebutuhan).map((t) => ({ ...t, penugasan: [] })),
    lembar,
    laporanSaya: laporan.map((r) => ({
      id: r.id,
      kecName: r.kec_name,
      kabCode: r.kab_code,
      kabName: r.kab_name,
      hazard: r.hazard_type,
      summary: r.condition_summary,
      needs: parseJsonField<string[]>(r.needs_list, []),
      urgency: r.urgency,
      hasPhoto: Boolean(r.photo_path),
      teknis: r.status_teknis,
      kebutuhan: r.status_kebutuhan,
      catatan: r.kebutuhan_catatan || r.teknis_catatan,
      dariTugas: Boolean(r.penugasan_id),
      createdAt: r.created_at,
    })),
  };
}
