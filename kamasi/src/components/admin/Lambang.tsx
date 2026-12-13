import Image from "next/image";
import { LAMBANG_DAERAH } from "@/components/admin/lambangDaerah";

/** Inisial nama daerah untuk daerah yang belum punya gambar lambang. */
function inisial(nama: string): string {
  const kata = nama
    .replace(/^(provinsi|kabupaten|kab\.|kota)\s+/i, "")
    .split(/\s+/)
    .filter((w) => /^[a-z]/i.test(w));
  if (kata.length === 0) return "?";
  if (kata.length === 1) return kata[0].slice(0, 2).toUpperCase();
  return (kata[0][0] + kata[1][0]).toUpperCase();
}

/**
 * Lambang daerah menurut kode BPS (provinsi 2 digit, kab/kota 4 digit) dari `public/lambang/`.
 * Sumber gambar: Wikimedia Commons (lihat public/lambang/README.md). Tanpa gambar: lencana inisial.
 * Gambar bersifat hiasan; nama daerah selalu ditulis di sebelahnya.
 */
export function Lambang({ kode, nama, size = 36 }: { kode: string; nama: string; size?: number }) {
  const ext = LAMBANG_DAERAH[kode];
  if (ext) {
    return (
      <Image
        src={`/lambang/${kode}.${ext}`}
        alt=""
        width={size}
        height={size}
        unoptimized
        loading="lazy"
        className="shrink-0 object-contain"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full border border-[#D6E6F5] bg-[#EAF3FA] font-bold text-[#2563A6]"
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.36)) }}
    >
      {inisial(nama)}
    </span>
  );
}
