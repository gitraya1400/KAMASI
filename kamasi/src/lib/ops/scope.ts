/**
 * Potongan SQL penyaring wilayah. Parameter berupa `text[]` atau NULL (NULL = semua wilayah, untuk ESDM).
 * Contoh: `WHERE ${kabFilter("p.kab_code", 1)}` dengan params `[readScope(session)]`.
 */
export function kabFilter(column: string, paramIndex: number): string {
  return `($${paramIndex}::text[] IS NULL OR ${column} = ANY($${paramIndex}::text[]))`;
}

/** Lembar relevan bagi wilayah: salah satu affected_areas.kab_code ada di cakupan. */
export function lembarAreaFilter(alias: string, paramIndex: number): string {
  return `($${paramIndex}::text[] IS NULL OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(${alias}.affected_areas) AS area
     WHERE area->>'kab_code' = ANY($${paramIndex}::text[])))`;
}
