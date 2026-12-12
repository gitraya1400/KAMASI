import type { DbExecutor } from "@/lib/db";

/** τ cadangan bila belum ada pengaturan sama sekali (asumsi simulasi, guide 7.1). */
export const FALLBACK_TAU_MENIT = 60;

/** τ untuk bahaya & kabupaten: aturan khusus kabupaten mengalahkan aturan umum bahaya. */
export async function getTauMenit(db: DbExecutor, hazard: string, kabCode: string | null): Promise<number> {
  const row = await db.queryOne<{ tau_menit: number }>(
    `SELECT tau_menit FROM pengaturan_tau
      WHERE hazard_type = $1 AND (kab_code = $2 OR kab_code IS NULL)
      ORDER BY kab_code NULLS LAST LIMIT 1`,
    [hazard, kabCode]
  );
  return row?.tau_menit ?? FALLBACK_TAU_MENIT;
}

/** Ambang pengingat sebagai fraksi τ (konvensi tim, guide 7.5): Tinggi lebih cepat diingatkan. */
export const REMINDER_AT = { tinggi: 0.25, lainnya: 0.5 } as const;
