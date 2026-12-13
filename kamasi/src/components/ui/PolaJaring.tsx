import type { CSSProperties } from "react";

// Ubin pola jaring (Delaunay) di public/pola/jaring.svg, 768 x 665 px, bisa diulang tanpa sambungan.
// Ubin dipakai sebagai mask, jadi warnanya diatur lewat prop `warna`.
const UBIN = "url(/pola/jaring.svg)";
const LEBAR = 768;
const TINGGI = 665;

/**
 * Latar dekoratif berpola jaring. Letakkan di dalam wadah `relative`;
 * pola memenuhi wadah dan tidak menangkap klik.
 */
export function PolaJaring({
  warna = "#ADD3E2",
  skala = 1,
  className = "",
  style,
}: {
  warna?: string;
  skala?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const ukuran = `${Math.round(LEBAR * skala)}px ${Math.round(TINGGI * skala)}px`;
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${className}`}
      style={{
        backgroundColor: warna,
        WebkitMaskImage: UBIN,
        maskImage: UBIN,
        WebkitMaskRepeat: "repeat",
        maskRepeat: "repeat",
        WebkitMaskSize: ukuran,
        maskSize: ukuran,
        ...style,
      }}
    />
  );
}
