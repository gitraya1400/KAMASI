/** Statistik kecil tanpa dependensi: persentil, Kendall tau-b, uji permutasi. */

export function percentile(values: number[], p: number): number | null {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return null;
  if (v.length === 1) return v[0];
  const idx = (p / 100) * (v.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return v[lo] + (v[hi] - v[lo]) * (idx - lo);
}

export function median(values: number[]): number | null {
  return percentile(values, 50);
}

/** Kendall tau-b antara dua deret skor berpasangan (menangani nilai seri). */
export function kendallTauB(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length);
  if (n < 2) return null;
  let concordant = 0;
  let discordant = 0;
  let tiesA = 0;
  let tiesB = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const da = Math.sign(a[i] - a[j]);
      const db = Math.sign(b[i] - b[j]);
      if (da === 0 && db === 0) continue;
      if (da === 0) tiesA++;
      else if (db === 0) tiesB++;
      else if (da === db) concordant++;
      else discordant++;
    }
  }
  const denom = Math.sqrt((concordant + discordant + tiesA) * (concordant + discordant + tiesB));
  return denom === 0 ? null : (concordant - discordant) / denom;
}

/** Generator acak deterministik (mulberry32) agar hasil uji permutasi dapat diulang. */
function rng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Uji permutasi satu arah: peluang tau acak >= tau teramati bila urutan skor diacak.
 * Dengan n kecil (8–10 kabupaten) ini lebih jujur daripada nilai-p asimtotik.
 */
export function permutationPValue(score: number[], truth: number[], iterations = 5000, seed = 20261212): number | null {
  const observed = kendallTauB(score, truth);
  if (observed === null) return null;
  const rand = rng(seed);
  const perm = [...score];
  let atLeast = 0;
  for (let it = 0; it < iterations; it++) {
    for (let i = perm.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    const t = kendallTauB(perm, truth);
    if (t !== null && t >= observed - 1e-12) atLeast++;
  }
  return (atLeast + 1) / (iterations + 1);
}

/**
 * Uji permutasi eksak satu arah: semua n! urutan skor dicoba (layak untuk n ≤ 9).
 * Mengembalikan peluang tau ≥ tau teramati bila skor tidak berkaitan dengan kebenaran dasar.
 */
export function exactPermutationPValue(score: number[], truth: number[]): number | null {
  const n = Math.min(score.length, truth.length);
  if (n < 2 || n > 9) return null;
  const observed = kendallTauB(score.slice(0, n), truth.slice(0, n));
  if (observed === null) return null;
  const a = score.slice(0, n);
  const c = new Array<number>(n).fill(0);
  let total = 1;
  let atLeast = (kendallTauB(a, truth) ?? -Infinity) >= observed - 1e-12 ? 1 : 0;
  // Algoritma Heap (iteratif)
  let i = 0;
  while (i < n) {
    if (c[i] < i) {
      if (i % 2 === 0) [a[0], a[i]] = [a[i], a[0]];
      else [a[c[i]], a[i]] = [a[i], a[c[i]]];
      total += 1;
      const t = kendallTauB(a, truth);
      if (t !== null && t >= observed - 1e-12) atLeast += 1;
      c[i] += 1;
      i = 0;
    } else {
      c[i] = 0;
      i += 1;
    }
  }
  return atLeast / total;
}
