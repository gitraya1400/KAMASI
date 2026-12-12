import { z } from "zod";
import { parseJsonField, type DbExecutor } from "@/lib/db";

/**
 * Pengaturan Admin (guide 11.6 halaman 6, P1): kontak daerah berjenjang, wilayah kerja + nomor WA akun,
 * batas waktu τ, dan jejak audit. Semua perubahan ditulis ke audit_logs oleh rute API.
 */

export const HAZARDS = ["VOLCANO", "GROUNDMOVE", "QUAKE"] as const;
export type Hazard = (typeof HAZARDS)[number];

export interface AdminArea {
  code: string;
  name: string;
  level: "province" | "city" | "district";
  parentCode: string | null;
}

export interface KontakRow {
  id: string;
  kabCode: string;
  kabName: string;
  kecCode: string | null;
  kecName: string | null;
  jabatan: string;
  instansi: string;
  channel: string;
  userId: string | null;
  escalationLevel: number;
  eskalasiKeId: string | null;
  hazardScope: Hazard[];
  active: boolean;
  isSimulation: boolean;
}

export interface AkunRow {
  id: string;
  email: string;
  name: string;
  role: string;
  institution: string;
  waNumber: string | null;
  isActive: boolean;
  wilayah: string[];
}

export interface TauRow {
  id: number;
  hazard: Hazard;
  kabCode: string | null;
  tauMenit: number;
  atasArahan: string;
  diubahOleh: string;
  diubahAt: string;
  isSimulation: boolean;
}

export async function loadAdminSettings(db: DbExecutor) {
  const areas = await db.query<{ code: string; name: string; level: AdminArea["level"]; parent_code: string | null }>(
    "SELECT code, name, level, parent_code FROM admin_areas ORDER BY level, name"
  );
  const kontak = await db.query<{
    id: string; kab_code: string; kab_name: string; kec_code: string | null; kec_name: string | null; jabatan: string; instansi: string;
    channel: string; user_id: string | null; escalation_level: number; eskalasi_ke_id: string | null; hazard_scope: unknown; active: boolean; is_simulation: boolean;
  }>("SELECT * FROM kontak_daerah ORDER BY escalation_level DESC, kab_name, kec_name NULLS FIRST");
  const akun = await db.query<{ id: string; email: string; name: string; role: string; institution: string; wa_number: string | null; is_active: boolean; wilayah: string[] | null }>(
    `SELECT u.id, u.email, u.name, u.role, u.institution, u.wa_number, u.is_active,
            array_remove(array_agg(w.kab_code ORDER BY w.kab_code), NULL) AS wilayah
       FROM ops_users u LEFT JOIN wilayah_kerja w ON w.user_id = u.id
      GROUP BY u.id ORDER BY CASE u.role WHEN 'pemda' THEN 0 WHEN 'relawan' THEN 1 WHEN 'esdm' THEN 2 ELSE 3 END, u.name`
  );
  const tau = await db.query<{ id: number; hazard_type: Hazard; kab_code: string | null; tau_menit: number; atas_arahan: string; diubah_oleh: string; diubah_at: string; is_simulation: boolean }>(
    "SELECT * FROM pengaturan_tau ORDER BY hazard_type, kab_code NULLS FIRST"
  );
  return {
    areas: areas.map((a) => ({ code: a.code, name: a.name, level: a.level, parentCode: a.parent_code })),
    kontak: kontak.map<KontakRow>((k) => ({
      id: k.id,
      kabCode: k.kab_code,
      kabName: k.kab_name,
      kecCode: k.kec_code,
      kecName: k.kec_name,
      jabatan: k.jabatan,
      instansi: k.instansi,
      channel: k.channel,
      userId: k.user_id,
      escalationLevel: k.escalation_level,
      eskalasiKeId: k.eskalasi_ke_id,
      hazardScope: parseJsonField<Hazard[]>(k.hazard_scope, []),
      active: k.active,
      isSimulation: k.is_simulation,
    })),
    akun: akun.map<AkunRow>((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      institution: u.institution,
      waNumber: u.wa_number,
      isActive: u.is_active,
      wilayah: u.wilayah ?? [],
    })),
    tau: tau.map<TauRow>((t) => ({
      id: Number(t.id),
      hazard: t.hazard_type,
      kabCode: t.kab_code,
      tauMenit: t.tau_menit,
      atasArahan: t.atas_arahan,
      diubahOleh: t.diubah_oleh,
      diubahAt: t.diubah_at,
      isSimulation: t.is_simulation,
    })),
  };
}

export type AdminSettings = Awaited<ReturnType<typeof loadAdminSettings>>;

const teks = (max: number) => z.string().trim().min(2).max(max);

export const KontakInput = z.object({
  kabCode: z.string().regex(/^\d{2,4}$/),
  kecCode: z.string().regex(/^\d{7}$/).nullable(),
  jabatan: teks(120),
  instansi: teks(120),
  userId: z.string().max(60).nullable(),
  escalationLevel: z.number().int().min(1).max(3),
  eskalasiKeId: z.string().max(60).nullable(),
  hazardScope: z.array(z.enum(HAZARDS)).min(1),
  active: z.boolean(),
});
export type KontakInput = z.infer<typeof KontakInput>;

export const AkunInput = z.object({
  waNumber: z.string().max(30).nullable().optional(),
  wilayah: z.array(z.string().regex(/^\d{4}$/)).max(20).optional(),
});

export const TauInput = z.object({
  hazard: z.enum(HAZARDS),
  kabCode: z.string().regex(/^\d{4}$/).nullable(),
  tauMenit: z.number().int().min(5).max(7 * 24 * 60),
  atasArahan: z.enum(["ESDM", "Pemda"]),
});

/** Memeriksa rujukan kontak: wilayah ada, kecamatan di kabupaten itu, akun Pemda, tujuan eskalasi tidak berputar. */
export async function validateKontak(db: DbExecutor, input: KontakInput, selfId: string | null): Promise<string | null> {
  const kab = await db.queryOne<{ level: string }>("SELECT level FROM admin_areas WHERE code = $1", [input.kabCode]);
  if (!kab || kab.level === "district") return "Wilayah kabupaten/kota tidak dikenal.";
  if (input.kecCode) {
    const kec = await db.queryOne<{ parent_code: string | null }>("SELECT parent_code FROM admin_areas WHERE code = $1 AND level = 'district'", [input.kecCode]);
    if (!kec || kec.parent_code !== input.kabCode) return "Kecamatan tidak berada di kabupaten/kota itu.";
  }
  if (input.userId) {
    const u = await db.queryOne<{ role: string }>("SELECT role FROM ops_users WHERE id = $1", [input.userId]);
    if (!u || u.role !== "pemda") return "Akun penerima harus akun Pemda.";
  }
  if (input.eskalasiKeId) {
    if (input.eskalasiKeId === selfId) return "Kontak tidak boleh mengeskalasi ke dirinya sendiri.";
    // Ikuti rantai eskalasi tujuan; tolak bila kembali ke kontak ini
    let cur: string | null = input.eskalasiKeId;
    for (let i = 0; cur && i < 10; i++) {
      const row: { eskalasi_ke_id: string | null } | null | undefined = await db.queryOne<{ eskalasi_ke_id: string | null }>(
        "SELECT eskalasi_ke_id FROM kontak_daerah WHERE id = $1",
        [cur]
      );
      if (!row) return i === 0 ? "Tujuan eskalasi tidak ditemukan." : null;
      if (selfId && row.eskalasi_ke_id === selfId) return "Rantai eskalasi akan berputar kembali ke kontak ini.";
      cur = row.eskalasi_ke_id;
    }
  }
  return null;
}
