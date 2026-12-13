import { NextResponse } from "next/server";
import { getServerConfig } from "@/lib/env";
import { requireApi } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ALLOWED_WORKSPACES = ["pmbgi:", "stakeholder_pvmbg:"];
const ALLOWED_SRS = new Set(["EPSG:3857", "EPSG:4326"]);
const ALLOWED_FORMATS = new Set(["image/png", "image/jpeg", "image/webp"]);
const ALLOWED_RESPONSE_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/json",
  "text/plain",
]);
const MAX_WMS_BYTES = 10 * 1024 * 1024; // 10 MB

function parseDimension(raw: string | null, fallback = 256): number | null {
  if (!raw) return fallback;
  if (!/^\d{2,4}$/.test(raw)) return null;
  const n = Number.parseInt(raw, 10);
  if (!Number.isInteger(n) || n < 64 || n > 1024) return null;
  return n;
}

function isValidBbox(raw: string): boolean {
  const parts = raw.split(",");
  if (parts.length !== 4) return false;
  return parts.every((p) => /^-?\d+(?:\.\d+)?$/.test(p.trim()) && Number.isFinite(Number(p)));
}

/**
 * Proxy WMS GeoServer PVMBG agar frontend (Leaflet/Mapbox) tetap bersih,
 * terhindar dari isu CORS, dan hanya meneruskan parameter yang sah.
 */
export async function GET(req: Request) {
  const g = await requireApi(req);
  if (g.response) return g.response;
  const cfg = getServerConfig();
  const { searchParams } = new URL(req.url);

  const layers = searchParams.get("layers") || cfg.magmaWmsLayers;
  if (
    !layers ||
    layers.length > 200 ||
    !/^[A-Za-z0-9_:,.-]+$/.test(layers) ||
    !ALLOWED_WORKSPACES.some((ws) => layers.startsWith(ws))
  ) {
    return NextResponse.json(
      { error: "Parameter layers WMS harus menggunakan workspace pmbgi: atau stakeholder_pvmbg:." },
      { status: 400 }
    );
  }

  const bbox = searchParams.get("bbox");
  const srs = (searchParams.get("srs") || searchParams.get("crs") || "EPSG:3857").toUpperCase();
  const width = parseDimension(searchParams.get("width"));
  const height = parseDimension(searchParams.get("height"));
  const requestType = searchParams.get("request") || "GetMap";
  const format = (searchParams.get("format") || "image/png").toLowerCase();
  const styles = searchParams.get("styles") || "";

  if (!["GetMap", "GetFeatureInfo", "GetLegendGraphic"].includes(requestType)) {
    return NextResponse.json({ error: "Operasi WMS tidak diizinkan." }, { status: 400 });
  }
  if (!ALLOWED_SRS.has(srs)) {
    return NextResponse.json({ error: "Sistem koordinat WMS tidak diizinkan." }, { status: 400 });
  }
  if (width === null || height === null) {
    return NextResponse.json({ error: "Dimensi tile WMS harus antara 64 hingga 1024 piksel." }, { status: 400 });
  }
  if (!ALLOWED_FORMATS.has(format)) {
    return NextResponse.json({ error: "Format gambar WMS tidak diizinkan." }, { status: 400 });
  }
  if (!/^[A-Za-z0-9_:,.-]{0,120}$/.test(styles)) {
    return NextResponse.json({ error: "Parameter styles WMS tidak valid." }, { status: 400 });
  }
  if (requestType === "GetMap" && !bbox) {
    return NextResponse.json({ error: "Parameter bbox wajib untuk GetMap." }, { status: 400 });
  }
  if (bbox && !isValidBbox(bbox)) {
    return NextResponse.json({ error: "Format bbox WMS tidak valid." }, { status: 400 });
  }

  const target = new URL(`${cfg.magmaBaseUrl}/api/public/geohazard/map-layer/wms`);
  target.searchParams.set("service", "WMS");
  target.searchParams.set("version", "1.1.1");
  target.searchParams.set("request", requestType);
  target.searchParams.set("layers", layers);
  target.searchParams.set("styles", styles);
  target.searchParams.set("format", format);
  target.searchParams.set("transparent", "true");
  target.searchParams.set("tiled", "true");
  target.searchParams.set("srs", srs);
  target.searchParams.set("width", String(width));
  target.searchParams.set("height", String(height));
  if (bbox) target.searchParams.set("bbox", bbox);

  try {
    const resp = await fetch(target.toString(), {
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) {
      return NextResponse.json(
        { error: `WMS server mengembalikan status ${resp.status}.` },
        { status: resp.status === 404 ? 404 : 502 }
      );
    }
    const rawContentType = (resp.headers.get("content-type") || "image/png").split(";")[0].trim().toLowerCase();
    if (!ALLOWED_RESPONSE_MIME.has(rawContentType)) {
      return NextResponse.json({ error: "Tipe respons WMS tidak diizinkan." }, { status: 415 });
    }
    const declaredLen = Number(resp.headers.get("content-length") || "0");
    if (Number.isFinite(declaredLen) && declaredLen > MAX_WMS_BYTES) {
      return NextResponse.json({ error: "Ukuran respons WMS melebihi batas." }, { status: 413 });
    }
    const buf = await resp.arrayBuffer();
    if (buf.byteLength > MAX_WMS_BYTES) {
      return NextResponse.json({ error: "Ukuran respons WMS melebihi batas." }, { status: 413 });
    }
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": rawContentType,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Layanan WMS MAGMA sedang tidak dapat dijangkau." }, { status: 504 });
  }
}
