import Image from "next/image";

/* Maskot tarsius SIAGA OPS, satu per peran. Berkas: public/maskot/<nama>.webp (latar transparan). */

export type NamaMaskot = "esdm" | "pemda" | "relawan" | "admin";

/** Ukuran asli berkas (px), dipakai untuk menjaga perbandingan sisi */
const UKURAN: Record<NamaMaskot, { w: number; h: number }> = {
  esdm: { w: 949, h: 1274 },
  pemda: { w: 947, h: 1318 },
  relawan: { w: 986, h: 1234 },
  admin: { w: 967, h: 1253 },
};

/** Gambar maskot setinggi `tinggi` px. Bersifat hiasan; keterangannya selalu ditulis sebagai teks di dekatnya. */
export function Maskot({ nama, tinggi, className = "" }: { nama: NamaMaskot; tinggi: number; className?: string }) {
  const { w, h } = UKURAN[nama];
  const lebar = Math.round((tinggi * w) / h);
  return (
    <Image
      src={`/maskot/${nama}.webp`}
      alt=""
      width={lebar}
      height={tinggi}
      loading="eager"
      draggable={false}
      className={`pointer-events-none shrink-0 select-none object-contain ${className}`}
      style={{ width: lebar, height: tinggi }}
    />
  );
}
