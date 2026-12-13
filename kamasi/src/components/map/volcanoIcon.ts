"use client";

import { STATUS_COLOR, type StatusName } from "@/lib/siagaops/status";

const VOLCANO_SIZE: Record<StatusName, { w: number; h: number }> = {
  Normal: { w: 24, h: 22 },
  Waspada: { w: 28, h: 26 },
  Siaga: { w: 34, h: 32 },
  Awas: { w: 40, h: 38 },
};

export function volcanoZIndex(status: StatusName): string {
  switch (status) {
    case "Awas":
      return "12";
    case "Siaga":
      return "9";
    case "Waspada":
      return "6";
    default:
      return "3";
  }
}

/**
 * Membangun elemen marker SVG gunung api bertingkat (Normal / Waspada / Siaga / Awas)
 * dengan animasi CSS GPU ringan sesuai tingkat kewaspadaan PVMBG (Permen ESDM 15/2011).
 * Catatan: root element sengaja TIDAK diset `position` agar `position: absolute` bawaan Mapbox GL tetap sticky.
 */
export function buildVolcanoMarkerEl(
  status: StatusName,
  options?: { interactive?: boolean; title?: string }
): HTMLDivElement {
  const { w, h } = VOLCANO_SIZE[status];
  const fill = STATUS_COLOR[status];
  const interactive = options?.interactive ?? true;

  const root = document.createElement("div");
  root.className = interactive ? "siaga-mb-volcano cursor-pointer" : "siaga-mb-volcano";
  root.style.width = `${w}px`;
  root.style.height = `${h}px`;
  if (!interactive) root.style.pointerEvents = "none";
  if (options?.title) root.title = options.title;

  const inner = document.createElement("div");
  inner.className = `siaga-volc-inner siaga-volc-${status.toLowerCase()}`;

  // Ring radar di dasar gunung sesuai tingkat urgensi (Normal diam total)
  if (status === "Waspada") {
    inner.insertAdjacentHTML("beforeend", `<span class="siaga-volc-ring siaga-volc-ring-waspada" aria-hidden="true"></span>`);
  } else if (status === "Siaga") {
    inner.insertAdjacentHTML("beforeend", `<span class="siaga-volc-ring siaga-volc-ring-siaga" aria-hidden="true"></span>`);
  } else if (status === "Awas") {
    inner.insertAdjacentHTML(
      "beforeend",
      `<span class="siaga-volc-ring siaga-volc-ring-awas" aria-hidden="true"></span>
       <span class="siaga-volc-ring siaga-volc-ring-awas siaga-volc-ring-delay" aria-hidden="true"></span>`
    );
  }

  // Detail kawah / asap / lava berdasarkan tingkat aktivitas
  const craterAccent =
    status === "Awas"
      ? `
        <path class="siaga-volc-plume-fast" d="M16 12 C15 7, 18.5 5, 20 3 C21.5 5, 25 7, 24 12 Z" fill="#FCA5A5" opacity="0.85"/>
        <path class="siaga-volc-lava" d="M16.5 14 L20 10.5 L23.5 14 L22 18.5 L20 15.5 L18 19 Z" fill="#FEF08A"/>
        <circle class="siaga-volc-spark" cx="15" cy="8" r="1.4" fill="#FDE047"/>
        <circle class="siaga-volc-spark-2" cx="25" cy="7" r="1.3" fill="#FDBA74"/>
      `
      : status === "Siaga"
        ? `
        <path class="siaga-volc-plume" d="M17 12.5 C16.5 8.5, 19 7, 20 5.5 C21 7, 23.5 8.5, 23 12.5 Z" fill="#FDBA74" opacity="0.8"/>
        <path class="siaga-volc-lava" d="M17.2 14 L20 11.4 L22.8 14 L21.4 16.5 L20 14.8 L18.6 16.5 Z" fill="#FEF08A"/>
      `
        : status === "Waspada"
          ? `
        <path class="siaga-volc-smoke" d="M18 12.5 C17.8 9.8, 19.5 8.8, 20.5 7.2 C21.8 8.8, 22.8 10.2, 22 12.5 Z" fill="#FEF3C7" opacity="0.85"/>
        <ellipse cx="20" cy="14" rx="2.6" ry="1.1" fill="#FEF9C3"/>
      `
          : `
        <ellipse cx="20" cy="14.2" rx="2.2" ry="0.9" fill="#DCFCE7" opacity="0.9"/>
      `;

  // Siluet gunung api berkerucut dengan kawah di puncak (viewBox 40x38)
  const svg = `
    <svg class="siaga-volc-svg" width="${w}" height="${h}" viewBox="0 0 40 38" aria-hidden="true">
      ${craterAccent}
      <path
        d="M5 34 L15.8 14.2 L17.6 15.2 L20 13.6 L22.4 15.2 L24.2 14.2 L35 34 Z"
        fill="${fill}"
        stroke="#FFFFFF"
        stroke-width="2.6"
        stroke-linejoin="round"
      />
      ${
        status === "Awas" || status === "Siaga"
          ? `<path d="M17.8 15.6 L20 22 L21.2 17.8 L22.4 20.5" fill="none" stroke="#FEF08A" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`
          : ""
      }
    </svg>
  `;

  inner.insertAdjacentHTML("beforeend", svg);
  root.appendChild(inner);
  return root;
}
