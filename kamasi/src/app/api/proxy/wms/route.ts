import { NextResponse } from "next/server";
import { getServerConfig } from "@/lib/env";
import { requireApi } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ALLOWED_WORKSPACES = ["pmbgi:", "stakeholder_pvmbg:"];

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
  if (!layers || !ALLOWED_WORKSPACES.some((ws) => layers.startsWith(ws))) {
    return NextResponse.json(
      { error: "Parameter layers WMS harus menggunakan workspace pmbgi: atau stakeholder_pvmbg:." },
      { status: 400 }
    );
  }

  const bbox = searchParams.get("bbox");
  const srs = searchParams.get("srs") || searchParams.get("crs") || "EPSG:3857";
  const width = searchParams.get("width") || "256";
  const height = searchParams.get("height") || "256";
  const requestType = searchParams.get("request") || "GetMap";

  if (!["GetMap", "GetFeatureInfo", "GetLegendGraphic"].includes(requestType)) {
    return NextResponse.json({ error: "Operasi WMS tidak diizinkan." }, { status: 400 });
  }

  if (requestType === "GetMap" && !bbox) {
    return NextResponse.json({ error: "Parameter bbox wajib untuk GetMap." }, { status: 400 });
  }

  const target = new URL(`${cfg.magmaBaseUrl}/api/public/geohazard/map-layer/wms`);
  target.searchParams.set("service", "WMS");
  target.searchParams.set("version", "1.1.1");
  target.searchParams.set("request", requestType);
  target.searchParams.set("layers", layers);
  target.searchParams.set("styles", searchParams.get("styles") || "");
  target.searchParams.set("format", searchParams.get("format") || "image/png");
  target.searchParams.set("transparent", "true");
  target.searchParams.set("tiled", "true");
  target.searchParams.set("srs", srs);
  target.searchParams.set("width", width);
  target.searchParams.set("height", height);
  if (bbox) target.searchParams.set("bbox", bbox);

  try {
    const resp = await fetch(target.toString(), {
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) {
      return NextResponse.json(
        { error: `WMS server mengembalikan status ${resp.status}.` },
        { status: resp.status === 404 ? 404 : 502 }
      );
    }
    const buf = await resp.arrayBuffer();
    const contentType = resp.headers.get("content-type") || "image/png";
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=300",
      },
    });
  } catch {
    return NextResponse.json({ error: "Layanan WMS MAGMA sedang tidak dapat dijangkau." }, { status: 504 });
  }
}
