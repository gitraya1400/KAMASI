import crypto from "node:crypto";
import { getServerConfig } from "@/lib/env";

const HTML_ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&ndash;": "–",
  "&mdash;": "—",
  "&deg;": "°",
  "&emsp;": " ",
  "&ensp;": " ",
  "&rdquo;": '"',
  "&ldquo;": '"',
  "&rsquo;": "'",
  "&lsquo;": "'",
};

/**
 * Mengonversi HTML mentah dari API eksternal menjadi teks bersih yang aman
 * untuk dirender di React JSX tanpa dangerouslySetInnerHTML (anti-XSS).
 */
export function stripHtmlToText(html: string | null | undefined): string {
  if (!html) return "";
  let text = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<\/t[dh]>/gi, " | ")
    .replace(/<[^>]+>/g, "");

  for (const [entity, char] of Object.entries(HTML_ENTITIES)) {
    text = text.replaceAll(entity, char);
  }
  text = text.replace(/&#(\d+);/g, (_, num) => {
    const code = Number.parseInt(num, 10);
    return Number.isFinite(code) ? String.fromCharCode(code) : "";
  });

  return text
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function sanitizeTextInput(input: string, maxLen = 1500): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, maxLen);
}

export function hashUserIdentifier(raw: string): string {
  const { phonePepper } = getServerConfig();
  return crypto
    .createHmac("sha256", phonePepper)
    .update(raw.trim().toLowerCase())
    .digest("hex");
}

/**
 * Memvalidasi file gambar berdasarkan magic bytes (bukan ekstensi/MIME header saja).
 */
export function validateImageMagicBytes(buf: Buffer): "image/jpeg" | "image/png" | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }
  return null;
}

const ALLOWED_MAGMA_IMAGE_HOSTS = new Set([
  "vsi.esdm.go.id",
  "magma.esdm.go.id",
  "magma.vsi.esdm.go.id",
]);

export function isSafeMagmaAssetUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    return parsed.protocol === "https:" && ALLOWED_MAGMA_IMAGE_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

export function formatWib(input?: string | Date | null): string {
  if (!input) return "Belum tersedia";
  const d = typeof input === "string" ? new Date(input.includes("T") || input.endsWith("Z") ? input : input.replace(" ", "T") + "+07:00") : input;
  if (Number.isNaN(d.getTime())) {
    return typeof input === "string" ? input : "Waktu tidak valid";
  }
  const formatted = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return `${formatted} WIB`;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
