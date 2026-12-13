"use client";

import { useId } from "react";

/* Ilustrasi berwarna untuk halaman Eskalasi otomatis (digambar sendiri, tanpa berkas luar). */

type P = { size?: number; className?: string };

/** Lembar peringatan: kertas dengan sudut terlipat dan pita oranye. */
export function IlustrasiLembar({ size = 56, className }: P) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}k`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E8EEF6" />
        </linearGradient>
        <linearGradient id={`${id}p`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F6A13A" />
          <stop offset="1" stopColor="#E0662A" />
        </linearGradient>
      </defs>
      <path d="M14 8a4 4 0 0 1 4-4h21l11 11v38a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z" fill={`url(#${id}k)`} stroke="#C9D6E6" strokeWidth="1.5" />
      <path d="M39 4v8a3 3 0 0 0 3 3h8z" fill="#D6E2F0" />
      <rect x="19" y="18" width="16" height="7" rx="2" fill={`url(#${id}p)`} />
      <path d="M27 19.5v3.2" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="27" cy="24" r=".9" fill="#fff" />
      <rect x="19" y="30" width="26" height="3" rx="1.5" fill="#B8C7DA" />
      <rect x="19" y="36" width="22" height="3" rx="1.5" fill="#B8C7DA" />
      <rect x="19" y="42" width="24" height="3" rx="1.5" fill="#B8C7DA" />
      <rect x="19" y="48" width="14" height="3" rx="1.5" fill="#B8C7DA" />
    </svg>
  );
}

/** Bel emas dengan kilau dan garis getar. */
export function IlustrasiBel({ size = 56, className, getar = true }: P & { getar?: boolean }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#C98A12" />
          <stop offset=".35" stopColor="#FFD66B" />
          <stop offset=".55" stopColor="#F5B82E" />
          <stop offset="1" stopColor="#B8770C" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E8A824" />
          <stop offset="1" stopColor="#A86A08" />
        </linearGradient>
        <radialGradient id={`${id}c`} cx=".35" cy=".35" r=".7">
          <stop offset="0" stopColor="#FFE9A8" />
          <stop offset="1" stopColor="#B8770C" />
        </radialGradient>
      </defs>
      {getar && (
        <g stroke="#F5B82E" strokeWidth="2.4" strokeLinecap="round" fill="none">
          <path d="M8 22c-2 4-2 10 0 14" />
          <path d="M3 18c-3.5 6-3.5 16 0 22" opacity=".55" />
          <path d="M56 22c2 4 2 10 0 14" />
          <path d="M61 18c3.5 6 3.5 16 0 22" opacity=".55" />
        </g>
      )}
      <circle cx="32" cy="8.5" r="3.6" fill={`url(#${id}c)`} />
      <path d="M32 11c-10 0-15.5 7.5-15.5 17v9.5c0 3-1.6 5.6-4.2 7.6-1 .8-.5 2.4.8 2.4h37.8c1.3 0 1.8-1.6.8-2.4-2.6-2-4.2-4.6-4.2-7.6V28C47.5 18.5 42 11 32 11z" fill={`url(#${id}b)`} />
      <path d="M24 18c-3 2.6-4.6 6.4-4.6 10.8v7" stroke="#FFF4C9" strokeWidth="2.6" strokeLinecap="round" fill="none" opacity=".8" />
      <rect x="11" y="45" width="42" height="5" rx="2.5" fill={`url(#${id}r)`} />
      <circle cx="32" cy="53.5" r="4.6" fill={`url(#${id}c)`} />
    </svg>
  );
}

/** Lampu sirene merah: lembar naik ke atasan. */
export function IlustrasiSirene({ size = 56, className }: P) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}d`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#B91C1C" />
          <stop offset=".4" stopColor="#FF6B6B" />
          <stop offset=".6" stopColor="#EF4444" />
          <stop offset="1" stopColor="#991B1B" />
        </linearGradient>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#475569" />
          <stop offset="1" stopColor="#1E293B" />
        </linearGradient>
      </defs>
      <g stroke="#EF4444" strokeWidth="2.6" strokeLinecap="round">
        <path d="M32 3v6" />
        <path d="M10 12l4.5 4.2" />
        <path d="M54 12l-4.5 4.2" />
        <path d="M3 30h6" opacity=".7" />
        <path d="M61 30h-6" opacity=".7" />
      </g>
      <path d="M18 46V32a14 14 0 0 1 28 0v14z" fill={`url(#${id}d)`} />
      <path d="M24.5 26a8.5 8.5 0 0 1 6-5.8" stroke="#FFD0D0" strokeWidth="3" strokeLinecap="round" fill="none" />
      <rect x="22" y="31" width="20" height="4" rx="2" fill="#FFFFFF" opacity=".28" />
      <rect x="12" y="46" width="40" height="10" rx="3" fill={`url(#${id}a)`} />
      <rect x="16" y="49.5" width="32" height="2.4" rx="1.2" fill="#94A3B8" opacity=".55" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Pemandangan per jenis bencana (240 x 160)                          */
/* ------------------------------------------------------------------ */

function Langit({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#BFDDF2" />
          <stop offset="1" stopColor="#F2F8FD" />
        </linearGradient>
      </defs>
      <rect width="240" height="160" fill={`url(#${id}sky)`} />
    </>
  );
}

/** Gunung api meletus: kerucut, kawah menyala, aliran lava, kolom abu. */
export function PemandanganGunungApi({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 240 160" className={className} role="img" aria-label="Gunung api meletus">
      <Langit id={id} />
      <defs>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5A4130" />
          <stop offset=".45" stopColor="#8C6A4F" />
          <stop offset="1" stopColor="#4A3526" />
        </linearGradient>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE07A" />
          <stop offset=".4" stopColor="#FF8A1F" />
          <stop offset="1" stopColor="#C8321A" />
        </linearGradient>
        <radialGradient id={`${id}g`} cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#FFB347" stopOpacity=".9" />
          <stop offset="1" stopColor="#FF6A00" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}t`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#86AE5E" />
          <stop offset="1" stopColor="#5C8541" />
        </linearGradient>
      </defs>
      {/* kolom abu */}
      <g>
        <circle cx="122" cy="44" r="20" fill="#8E97A1" />
        <circle cx="104" cy="34" r="15" fill="#A9B1BA" />
        <circle cx="142" cy="30" r="17" fill="#9AA3AD" />
        <circle cx="124" cy="18" r="14" fill="#BCC3CA" />
        <circle cx="160" cy="18" r="11" fill="#C6CCD2" />
        <circle cx="88" cy="22" r="9" fill="#C6CCD2" />
        <circle cx="176" cy="30" r="8" fill="#D2D7DC" />
      </g>
      <path d="M0 120 Q50 98 100 116 T240 110 V160 H0Z" fill="#A7C796" />
      <path d="M28 142 L104 64 Q120 57 136 64 L212 142 Z" fill={`url(#${id}m)`} />
      <path d="M120 66 L116 142" stroke="#3B2A1E" strokeWidth="2" opacity=".25" />
      <path d="M134 70 L160 142" stroke="#3B2A1E" strokeWidth="1.5" opacity=".2" />
      <ellipse cx="120" cy="63" rx="30" ry="13" fill={`url(#${id}g)`} />
      <path d="M104 64 Q120 72 136 64 Q120 59 104 64Z" fill="#E2531F" />
      <path d="M114 66 Q109 86 98 100 Q91 111 93 124" stroke={`url(#${id}l)`} strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M127 66 Q133 84 143 98 Q148 106 147 116" stroke={`url(#${id}l)`} strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cx="108" cy="50" r="2.4" fill="#FF8A1F" />
      <circle cx="134" cy="47" r="2" fill="#FFB347" />
      <circle cx="116" cy="42" r="1.8" fill="#FF8A1F" />
      <path d="M0 138 Q120 128 240 138 V160 H0Z" fill={`url(#${id}t)`} />
    </svg>
  );
}

/** Gerakan tanah: lereng longsor, tanah cokelat, pohon miring, puing di jalan. */
export function PemandanganGerakanTanah({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 240 160" className={className} role="img" aria-label="Lereng longsor">
      <Langit id={id} />
      <defs>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#82B860" />
          <stop offset="1" stopColor="#4C8838" />
        </linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#C08A52" />
          <stop offset=".6" stopColor="#9A6536" />
          <stop offset="1" stopColor="#6E4524" />
        </linearGradient>
      </defs>
      <path d="M150 70 Q190 60 240 66 V160 H150Z" fill="#B5D2A2" />
      <path d="M0 34 Q60 26 108 58 Q166 96 240 112 V160 H0Z" fill={`url(#${id}h)`} />
      {/* bidang longsor */}
      <path d="M62 36 Q92 40 110 60 Q132 82 152 104 Q164 122 182 144 L118 146 Q100 124 90 100 Q78 72 62 36Z" fill={`url(#${id}s)`} />
      <path d="M70 44 Q86 52 98 68" stroke="#5C3A1E" strokeWidth="2" fill="none" opacity=".45" />
      <path d="M96 84 Q112 100 124 120" stroke="#5C3A1E" strokeWidth="2" fill="none" opacity=".4" />
      <path d="M118 70 Q136 92 150 112" stroke="#E2B98A" strokeWidth="1.6" fill="none" opacity=".6" strokeDasharray="4 4" />
      {/* pohon tegak */}
      <g>
        <rect x="27" y="44" width="3" height="10" fill="#6B4A2B" />
        <path d="M28.5 26 L38 46 H19Z" fill="#2F6B2A" />
        <rect x="44" y="40" width="3" height="10" fill="#6B4A2B" />
        <path d="M45.5 22 L55 42 H36Z" fill="#3A7A32" />
        <rect x="196" y="98" width="3" height="10" fill="#6B4A2B" />
        <path d="M197.5 80 L207 100 H188Z" fill="#3A7A32" />
      </g>
      {/* pohon ikut longsor (miring) */}
      <g transform="rotate(28 104 92)">
        <rect x="102.5" y="86" width="3" height="10" fill="#6B4A2B" />
        <path d="M104 68 L113 88 H95Z" fill="#3A7A32" />
      </g>
      <g transform="rotate(-24 140 118)">
        <rect x="138.5" y="112" width="3" height="10" fill="#6B4A2B" />
        <path d="M140 96 L148 114 H132Z" fill="#2F6B2A" />
      </g>
      {/* jalan dan puing */}
      <rect x="0" y="146" width="240" height="14" fill="#8A9097" />
      <path d="M0 153 H240" stroke="#F1F5F9" strokeWidth="1.6" strokeDasharray="10 8" />
      <g fill="#7B5434">
        <ellipse cx="150" cy="146" rx="22" ry="6" />
        <circle cx="132" cy="143" r="4" fill="#8E949B" />
        <circle cx="168" cy="144" r="5" fill="#7A8087" />
        <circle cx="178" cy="148" r="3" fill="#8E949B" />
      </g>
    </svg>
  );
}

/** Gempa bumi: tanah retak, gedung miring, garis getar. */
export function PemandanganGempa({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 240 160" className={className} role="img" aria-label="Gempa bumi">
      <Langit id={id} />
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#B39674" />
          <stop offset="1" stopColor="#7E6246" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#E3E8EE" />
          <stop offset="1" stopColor="#BAC4CF" />
        </linearGradient>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9CC3E6" />
          <stop offset="1" stopColor="#5F87AE" />
        </linearGradient>
      </defs>
      <path d="M0 112 Q60 100 120 108 T240 104 V160 H0Z" fill="#C9D8C0" />
      {/* gedung kiri miring */}
      <g transform="rotate(-7 58 120)">
        <rect x="34" y="52" width="48" height="68" fill={`url(#${id}b)`} />
        <rect x="34" y="52" width="48" height="5" fill="#9AA6B3" />
        {[0, 1, 2, 3].map((r) =>
          [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={40 + c * 14} y={63 + r * 14} width="8" height="9" fill={`url(#${id}w)`} />)
        )}
      </g>
      {/* gedung tengah */}
      <rect x="98" y="38" width="44" height="82" fill={`url(#${id}b)`} />
      <rect x="98" y="38" width="44" height="5" fill="#9AA6B3" />
      {[0, 1, 2, 3, 4].map((r) => [0, 1, 2].map((c) => <rect key={`m${r}${c}`} x={104 + c * 13} y={49 + r * 14} width="7" height="9" fill={`url(#${id}w)`} />))}
      <path d="M120 40 L114 62 L124 78 L117 98" stroke="#5B6573" strokeWidth="1.6" fill="none" />
      {/* gedung kanan miring */}
      <g transform="rotate(6 186 120)">
        <rect x="164" y="66" width="44" height="54" fill={`url(#${id}b)`} />
        <rect x="164" y="66" width="44" height="5" fill="#9AA6B3" />
        {[0, 1, 2].map((r) => [0, 1, 2].map((c) => <rect key={`k${r}${c}`} x={170 + c * 13} y={77 + r * 13} width="7" height="8" fill={`url(#${id}w)`} />))}
      </g>
      {/* garis getar */}
      <g stroke="#5B6573" strokeWidth="2" strokeLinecap="round" fill="none" opacity=".55">
        <path d="M22 60 q-6 8 0 16" />
        <path d="M14 56 q-8 12 0 24" />
        <path d="M222 74 q6 8 0 16" />
        <path d="M230 70 q8 12 0 24" />
      </g>
      {/* tanah retak */}
      <path d="M0 120 H240 V160 H0Z" fill={`url(#${id}g)`} />
      <path d="M126 120 L118 132 L130 140 L120 150 L128 160 H112 L104 150 L114 141 L102 132 L110 120Z" fill="#3B2A1C" />
      <path d="M60 128 L74 134 L66 142" stroke="#5A4330" strokeWidth="2" fill="none" />
      <path d="M180 130 L168 138 L178 146" stroke="#5A4330" strokeWidth="2" fill="none" />
      <g fill="#8E949B">
        <circle cx="40" cy="126" r="3" />
        <circle cx="50" cy="130" r="2" />
        <circle cx="200" cy="125" r="2.6" />
      </g>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Tab Wilayah & WA                                                   */
/* ------------------------------------------------------------------ */

/** Peta lipat dengan pin: wilayah kerja. */
export function IlustrasiPeta({ size = 56, className }: P) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#BFE3C8" />
          <stop offset="1" stopColor="#8CCB9E" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E4F4E8" />
          <stop offset="1" stopColor="#B9E0C3" />
        </linearGradient>
        <linearGradient id={`${id}p`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FF7A6B" />
          <stop offset="1" stopColor="#C62828" />
        </linearGradient>
      </defs>
      <path d="M6 24 L22 19 L22 57 L6 62Z" fill={`url(#${id}a)`} />
      <path d="M22 19 L42 24 L42 62 L22 57Z" fill={`url(#${id}b)`} />
      <path d="M42 24 L58 19 L58 57 L42 62Z" fill={`url(#${id}a)`} />
      <path d="M6 46 Q14 41 22 45 T42 47 T58 41" stroke="#6FB1E6" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M9 33 L22 37 L33 32 L42 38 L55 33" stroke="#FFFFFF" strokeWidth="1.8" fill="none" strokeDasharray="2.5 2.5" strokeLinecap="round" />
      <path d="M32 4c-7.4 0-13.4 5.8-13.4 13C18.6 26.8 32 39 32 39s13.4-12.2 13.4-22C45.4 9.8 39.4 4 32 4z" fill={`url(#${id}p)`} />
      <path d="M25.5 11.5a8 8 0 0 1 5-4" stroke="#FFD2CC" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="17" r="5" fill="#FFFFFF" />
    </svg>
  );
}

/** Ponsel dengan gelembung pesan hijau: nomor WhatsApp. */
export function IlustrasiPonselPesan({ size = 56, className }: P) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#475569" />
          <stop offset="1" stopColor="#0F172A" />
        </linearGradient>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F8FAFC" />
          <stop offset="1" stopColor="#E2E8F0" />
        </linearGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5EE08A" />
          <stop offset="1" stopColor="#1E9E55" />
        </linearGradient>
      </defs>
      <rect x="12" y="3" width="32" height="56" rx="7" fill={`url(#${id}h)`} />
      <rect x="15" y="9" width="26" height="44" rx="3" fill={`url(#${id}l)`} />
      <rect x="24" y="5.5" width="8" height="1.8" rx=".9" fill="#94A3B8" />
      <rect x="18" y="14" width="15" height="6" rx="3" fill="#FFFFFF" stroke="#D5DEE8" strokeWidth=".8" />
      <rect x="22" y="23" width="16" height="6" rx="3" fill="#C9F2D6" />
      <rect x="18" y="32" width="12" height="6" rx="3" fill="#FFFFFF" stroke="#D5DEE8" strokeWidth=".8" />
      <path d="M38 34h17a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H45l-6 5v-5h-1a5 5 0 0 1-5-5v-8a5 5 0 0 1 5-5z" fill={`url(#${id}g)`} />
      <path d="M38.5 37.5a3 3 0 0 1 2.4-1.2" stroke="#C9F7D9" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <circle cx="41" cy="43" r="1.9" fill="#FFFFFF" />
      <circle cx="46.5" cy="43" r="1.9" fill="#FFFFFF" />
      <circle cx="52" cy="43" r="1.9" fill="#FFFFFF" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Tab Integrasi data                                                 */
/* ------------------------------------------------------------------ */

/** Tabung basis data bertingkat dengan lampu status hijau. */
export function IlustrasiDatabase({ size = 96, className }: P) {
  const id = useId();
  return (
    <svg width={size} height={(size * 100) / 96} viewBox="0 0 96 100" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#163E6E" />
          <stop offset=".32" stopColor="#3D7FC6" />
          <stop offset=".58" stopColor="#2563A6" />
          <stop offset="1" stopColor="#14325A" />
        </linearGradient>
        <linearGradient id={`${id}t`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#A9D2F5" />
          <stop offset="1" stopColor="#4F8FD3" />
        </linearGradient>
      </defs>
      <path d="M10 14V86A38 11 0 0 0 86 86V14Z" fill={`url(#${id}s)`} />
      <path d="M10 38A38 11 0 0 0 86 38" stroke="#A9D2F5" strokeWidth="1.6" fill="none" opacity=".55" />
      <path d="M10 62A38 11 0 0 0 86 62" stroke="#A9D2F5" strokeWidth="1.6" fill="none" opacity=".55" />
      <rect x="19" y="20" width="6" height="66" rx="3" fill="#FFFFFF" opacity=".16" />
      <ellipse cx="48" cy="14" rx="38" ry="11" fill={`url(#${id}t)`} />
      <ellipse cx="44" cy="12" rx="22" ry="5" fill="#FFFFFF" opacity=".3" />
      {[30, 54, 78].map((y) => (
        <g key={y}>
          <rect x="54" y={y - 1.5} width="12" height="3" rx="1.5" fill="#A9D2F5" opacity=".7" />
          <circle cx="73" cy={y} r="2.8" fill="#5EE08A" />
        </g>
      ))}
    </svg>
  );
}
