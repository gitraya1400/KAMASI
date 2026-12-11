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
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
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

/**
 * Menghapus segmen EXIF / XMP / komentar teks dari berkas JPEG & PNG sebelum disimpan
 * agar metadata GPS/perangkat pelapor tidak bocor (Kepatuhan Privasi Bagian 13).
 */
export function stripImageExifMetadata(buf: Buffer, mime: "image/jpeg" | "image/png"): Buffer {
  if (mime === "image/jpeg") {
    const out: Buffer[] = [buf.subarray(0, 2)]; // SOI FF D8
    let offset = 2;
    while (offset + 1 < buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1];
      // Start of Scan (FF DA) atau EOI (FF D9): salin sisa berkas apa adanya
      if (marker === 0xda || marker === 0xd9) {
        out.push(buf.subarray(offset));
        return Buffer.concat(out);
      }
      // Standalone markers tanpa length (RST0-RST7, TEM)
      if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        out.push(buf.subarray(offset, offset + 2));
        offset += 2;
        continue;
      }
      if (offset + 4 > buf.length) break;
      const segLen = buf.readUInt16BE(offset + 2);
      if (segLen < 2 || offset + 2 + segLen > buf.length) break;

      // Buang APP1..APP15 (FF E1..FF EF, mencakup EXIF/XMP/IPTC) dan COM (FF FE); pertahankan APP0 (JFIF) & segmen gambar
      const isMetadataSeg = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
      if (!isMetadataSeg) {
        out.push(buf.subarray(offset, offset + 2 + segLen));
      }
      offset += 2 + segLen;
    }
    return Buffer.concat(out);
  }

  // PNG: buang chunk eXIf, tEXt, zTXt, iTXt
  const STRIP_CHUNKS = new Set(["eXIf", "tEXt", "zTXt", "iTXt"]);
  const out: Buffer[] = [buf.subarray(0, 8)];
  let offset = 8;
  while (offset + 12 <= buf.length) {
    const chunkLen = buf.readUInt32BE(offset);
    const totalLen = 12 + chunkLen;
    if (offset + totalLen > buf.length) break;
    const chunkType = buf.subarray(offset + 4, offset + 8).toString("ascii");
    if (!STRIP_CHUNKS.has(chunkType)) {
      out.push(buf.subarray(offset, offset + totalLen));
    }
    offset += totalLen;
    if (chunkType === "IEND") break;
  }
  return Buffer.concat(out);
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
  const d =
    typeof input === "string"
      ? new Date(
          input.includes("T") || input.endsWith("Z")
            ? input
            : input.replace(" ", "T") + "+07:00"
        )
      : input;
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
