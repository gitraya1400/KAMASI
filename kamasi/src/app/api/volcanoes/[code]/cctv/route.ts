import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/db";
import { getServerConfig } from "@/lib/env";
import { fetchMagmaV2 } from "@/lib/magma/client";
import { isSafeMagmaAssetUrl } from "@/lib/security";
import { statusTextFromLevel } from "@/lib/siagaops/status";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 120_000; // 2 menit untuk cache normal
const REFRESH_COOLDOWN_MS = 25_000; // Cegah spam refresh manual ke API MAGMA

declare global {
  var __volcanoCctvLastFetch: Map<string, number> | undefined;
}

function getLastFetchMap(): Map<string, number> {
  if (!globalThis.__volcanoCctvLastFetch) {
    globalThis.__volcanoCctvLastFetch = new Map();
  }
  return globalThis.__volcanoCctvLastFetch;
}

function toProxyMediaUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || !isSafeMagmaAssetUrl(rawUrl)) return null;
  return `/api/proxy/media?url=${encodeURIComponent(rawUrl)}`;
}

/**
 * Mengambil feed CCTV visual resmi MAGMA PVMBG (/api/v2/volcano/visual?volcano_code=...)
 * dengan cache di tabel `visuals`, serta foto visual laporan VAR/VEN terbaru sebagai cadangan berlabel.
 */
export async function GET(req: Request, context: { params: Promise<{ code: string }> }) {
  const g = await requireApi(req);
  if (g.response) return g.response;

  const rawCode = (await context.params).code ?? "";
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{2,6}$/.test(code)) {
    return NextResponse.json({ error: "Kode gunung api tidak valid." }, { status: 400 });
  }

  const { searchParams } = new URL(req.url);
  const wantRefresh = searchParams.get("refresh") === "1";

  const db = await ensureDatabaseReady();
  const volcano = await db.queryOne<{
    code: string;
    name: string;
    kab: string | null;
    prov: string | null;
    elev_m: number | null;
    lat: number;
    lon: number;
    status_level: number;
    status_since: string | null;
    var_url: string | null;
  }>(
    `SELECT code, name, kab, prov, elev_m, lat, lon, status_level, status_since, var_url
       FROM volcanoes WHERE code = $1`,
    [code]
  );

  if (!volcano) {
    return NextResponse.json({ error: "Gunung api tidak ditemukan." }, { status: 404 });
  }

  const cfg = getServerConfig();
  let liveFetched = false;
  let liveError: string | null = null;

  // Pada DATA_MODE=live, tarik CCTV resmi MAGMA on-demand dengan cache & cooldown aman
  if (cfg.dataMode === "live") {
    const fetchMap = getLastFetchMap();
    const lastTry = fetchMap.get(code) ?? 0;
    const ageMs = Date.now() - lastTry;
    const canFetch = wantRefresh ? ageMs >= REFRESH_COOLDOWN_MS : ageMs >= CACHE_TTL_MS;

    if (canFetch) {
      fetchMap.set(code, Date.now());
      try {
        const payload = await fetchMagmaV2<{ data?: { data?: Array<Record<string, unknown>> } | Array<Record<string, unknown>> }>(
          `/api/v2/volcano/visual?volcano_code=${encodeURIComponent(code)}&page=0&size=12`
        );
        const list = Array.isArray(payload.data)
          ? payload.data
          : Array.isArray(payload.data?.data)
            ? payload.data.data
            : [];
        const nowIso = new Date().toISOString();

        for (const vis of list) {
          const urls = Array.isArray(vis.urls) ? (vis.urls as string[]) : [];
          const rawImg = urls[0] ?? (typeof vis.url === "string" ? vis.url : null);
          const id = String(vis.id ?? `${code}:${vis.station ?? "CAM"}:${vis.captured_at ?? nowIso}`);
          await db.execute(
            `
            INSERT INTO visuals (id, volcano_code, volcano_name, station, sensor, captured_at, image_url, fetched_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (id) DO UPDATE SET
              volcano_code = EXCLUDED.volcano_code,
              volcano_name = EXCLUDED.volcano_name,
              station = EXCLUDED.station,
              sensor = EXCLUDED.sensor,
              captured_at = EXCLUDED.captured_at,
              image_url = EXCLUDED.image_url,
              fetched_at = EXCLUDED.fetched_at
            `,
            [
              id,
              code,
              vis.volcano_name ? String(vis.volcano_name) : volcano.name,
              vis.station ? String(vis.station) : null,
              vis.sensor ? String(vis.sensor) : "CCTV",
              vis.captured_at ? String(vis.captured_at) : null,
              rawImg,
              nowIso,
            ]
          );
        }
        liveFetched = true;
      } catch (err) {
        liveError = err instanceof Error ? err.message : "Gagal menyegarkan CCTV dari MAGMA API.";
      }
    }
  }

  // Cari kode BPS provinsi/kabupaten pertama untuk menampilkan lambang daerah halus
  const firstProv = volcano.prov?.split(/[,&]| dan /i)[0]?.trim() || "";
  const [visualRows, latestVar, latestVen, provMatch] = await Promise.all([
    db.query<{
      id: string;
      station: string | null;
      sensor: string | null;
      captured_at: string | null;
      image_url: string | null;
      fetched_at: string;
    }>(
      `SELECT id, station, sensor, captured_at, image_url, fetched_at
         FROM visuals
        WHERE volcano_code = $1 AND image_url IS NOT NULL
        ORDER BY captured_at DESC NULLS LAST, station ASC
        LIMIT 12`,
      [code]
    ),
    db.queryOne<{
      noticenumber: string;
      tanggal: string | null;
      visual_text: string | null;
      klimatologi_text: string | null;
      rekomendasi: string | null;
      share_url: string | null;
      photo_url: string | null;
    }>(
      `SELECT noticenumber, tanggal, visual_text, klimatologi_text, rekomendasi, share_url, photo_url
         FROM var_reports
        WHERE volcano_code = $1
        ORDER BY tanggal DESC NULLS LAST, fetched_at DESC
        LIMIT 1`,
      [code]
    ),
    db.queryOne<{
      id: string;
      local_datetime: string | null;
      visual_desc: string | null;
      foto_url: string | null;
      share_url: string | null;
    }>(
      `SELECT id, local_datetime, visual_desc, foto_url, share_url
         FROM vens
        WHERE volcano_code = $1 AND foto_url IS NOT NULL
        ORDER BY occurred_at DESC
        LIMIT 1`,
      [code]
    ),
    firstProv
      ? db.queryOne<{ code: string; name: string }>(
          `SELECT code, name FROM admin_areas WHERE level = 'province' AND name ILIKE $1 LIMIT 1`,
          [`%${firstProv}%`]
        )
      : Promise.resolve(null),
  ]);

  const cameras = visualRows
    .map((v) => ({
      id: v.id,
      station: v.station || "Pos PGA",
      sensor: v.sensor || "CCTV",
      capturedAt: v.captured_at,
      fetchedAt: v.fetched_at,
      proxyUrl: toProxyMediaUrl(v.image_url),
    }))
    .filter((c) => Boolean(c.proxyUrl));

  return NextResponse.json({
    mode: cfg.dataMode,
    liveFetched,
    liveError,
    source: "MAGMA Indonesia, PVMBG",
    officialCctvPortal: "https://magma.esdm.go.id/v1/gunung-api/cctv",
    volcano: {
      ...volcano,
      status: statusTextFromLevel(volcano.status_level),
      provCode: provMatch?.code ?? null,
      provOfficialName: provMatch?.name ?? volcano.prov ?? null,
    },
    cameras,
    varVisual: latestVar
      ? {
          noticeNumber: latestVar.noticenumber,
          tanggal: latestVar.tanggal,
          visualText: latestVar.visual_text,
          klimatologiText: latestVar.klimatologi_text,
          rekomendasi: latestVar.rekomendasi,
          shareUrl: latestVar.share_url,
          proxyPhotoUrl: toProxyMediaUrl(latestVar.photo_url),
        }
      : null,
    venPhoto: latestVen
      ? {
          id: latestVen.id,
          localDatetime: latestVen.local_datetime,
          visualDesc: latestVen.visual_desc,
          shareUrl: latestVen.share_url,
          proxyPhotoUrl: toProxyMediaUrl(latestVen.foto_url),
        }
      : null,
  });
}
