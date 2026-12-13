"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ExternalLink, Image as ImageIcon, Loader2, RefreshCw } from "lucide-react";
import { fmtDateTime } from "@/components/ui/tokens";

export interface VolcanoCctvPayload {
  mode: "live" | "snapshot";
  liveFetched: boolean;
  liveError: string | null;
  source: string;
  officialCctvPortal: string;
  volcano: {
    code: string;
    name: string;
    kab: string | null;
    prov: string | null;
    elev_m: number | null;
    lat: number;
    lon: number;
    status_level: number;
    status: "Normal" | "Waspada" | "Siaga" | "Awas";
    status_since: string | null;
    var_url: string | null;
    provCode: string | null;
    provOfficialName: string | null;
  };
  cameras: Array<{
    id: string;
    station: string;
    sensor: string;
    capturedAt: string | null;
    fetchedAt: string;
    proxyUrl: string | null;
  }>;
  varVisual: {
    noticeNumber: string;
    tanggal: string | null;
    visualText: string | null;
    klimatologiText: string | null;
    rekomendasi: string | null;
    shareUrl: string | null;
    proxyPhotoUrl: string | null;
  } | null;
  venPhoto: {
    id: string;
    localDatetime: string | null;
    visualDesc: string | null;
    shareUrl: string | null;
    proxyPhotoUrl: string | null;
  } | null;
}

export default function VolcanoCctvPanel({
  volcanoCode,
  compact = false,
  onLoaded,
}: {
  volcanoCode: string;
  compact?: boolean;
  onLoaded?: (payload: VolcanoCctvPayload) => void;
}) {
  const [data, setData] = useState<VolcanoCctvPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [camIdx, setCamIdx] = useState(0);
  const [imgErr, setImgErr] = useState(false);
  const [cacheBust, setCacheBust] = useState(0);
  const onLoadedRef = useRef(onLoaded);

  useEffect(() => {
    onLoadedRef.current = onLoaded;
  }, [onLoaded]);

  const load = useCallback(
    async (refresh = false) => {
      if (refresh) setRefreshing(true);
      else setLoading(true);
      setErr(null);
      try {
        const r = await fetch(`/api/volcanoes/${encodeURIComponent(volcanoCode)}/cctv${refresh ? "?refresh=1" : ""}`, {
          cache: "no-store",
        });
        const j = await r.json();
        if (!r.ok) {
          setErr(j.error || "Gagal memuat visual CCTV.");
        } else {
          const payload = j as VolcanoCctvPayload;
          setData(payload);
          setCamIdx(0);
          setImgErr(false);
          if (refresh) setCacheBust(Date.now());
          onLoadedRef.current?.(payload);
        }
      } catch {
        setErr("Server tidak dapat dihubungi.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [volcanoCode]
  );

  useEffect(() => {
    const t = setTimeout(() => void load(false), 0);
    return () => clearTimeout(t);
  }, [load]);

  if (loading) {
    return (
      <div className="flex h-40 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#64748B]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#2563A6]" />
        Memuat pantauan CCTV MAGMA…
      </div>
    );
  }

  if (err || !data) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#64748B]">
        <p className="font-semibold text-[#334155]">{err || "Visual belum tersedia."}</p>
        <button
          type="button"
          onClick={() => void load(true)}
          className="mt-2 inline-flex items-center gap-1 font-bold text-[#2563A6] hover:underline"
        >
          <RefreshCw className="h-3 w-3" /> Coba muat ulang
        </button>
      </div>
    );
  }

  const activeCam = data.cameras[camIdx] ?? null;
  const fallbackPhoto = data.venPhoto?.proxyPhotoUrl ?? data.varVisual?.proxyPhotoUrl ?? null;
  const displayUrl = activeCam?.proxyUrl ?? fallbackPhoto;
  const fullSrc = displayUrl ? `${displayUrl}${cacheBust ? `&t=${cacheBust}` : ""}` : null;

  return (
    <div className="space-y-2.5">
      {/* Header status & segarkan */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#17365D]">
          {activeCam ? (
            <>
              <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
              <span>CCTV {activeCam.station}</span>
              <span className="rounded bg-[#EAF3FA] px-1.5 py-0.5 text-[10px] font-semibold text-[#2563A6]">
                {data.mode === "live" ? "Live API" : "Snapshot MAGMA"}
              </span>
            </>
          ) : fallbackPhoto ? (
            <>
              <ImageIcon className="h-3.5 w-3.5 text-[#2563A6]" />
              <span>Visual Resmi {data.venPhoto?.proxyPhotoUrl ? "VEN" : "VAR"}</span>
            </>
          ) : (
            <>
              <Camera className="h-3.5 w-3.5 text-[#64748B]" />
              <span>Belum ada stasiun CCTV di cache</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => void load(true)}
          disabled={refreshing}
          title="Segarkan gambar CCTV dari server MAGMA"
          className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-semibold text-[#334155] transition hover:border-[#2563A6] hover:text-[#17365D] disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
          Segarkan
        </button>
      </div>

      {/* Pilihan stasiun CCTV bila lebih dari 1 kamera */}
      {data.cameras.length > 1 && (
        <div className="flex flex-wrap gap-1">
          {data.cameras.map((cam, idx) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => {
                setCamIdx(idx);
                setImgErr(false);
              }}
              className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                idx === camIdx
                  ? "bg-[#17365D] text-white"
                  : "border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#94A3B8]"
              }`}
            >
              {cam.station} {idx > 0 && cam.station === data.cameras[idx - 1]?.station ? `#${idx + 1}` : ""}
            </button>
          ))}
        </div>
      )}

      {/* Frame gambar 16:9 */}
      {fullSrc && !imgErr ? (
        <div className="relative overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#0F172A]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={fullSrc}
            alt={`Visual pemantauan G. ${data.volcano.name}`}
            onError={() => setImgErr(true)}
            className={`w-full object-cover ${compact ? "h-44" : "h-52"}`}
          />
          <div className="flex items-center justify-between gap-2 bg-[#0F172A]/85 px-2.5 py-1.5 text-[10px] text-white/90">
            <span className="truncate font-medium">
              {activeCam
                ? `${activeCam.sensor} (${activeCam.capturedAt ? fmtDateTime(activeCam.capturedAt) + " WIB" : "Waktu terbaru"})`
                : data.venPhoto?.proxyPhotoUrl
                  ? `Foto letusan VEN (${data.venPhoto.localDatetime || "-"})`
                  : `Foto pengamatan VAR (${data.varVisual?.tanggal || "-"})`}
            </span>
            <span className="shrink-0 text-white/70">MAGMA PVMBG</span>
          </div>
        </div>
      ) : (
        <div className="flex h-36 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 text-center text-xs text-[#64748B]">
          <Camera className="h-5 w-5 text-[#94A3B8]" />
          <p className="font-semibold text-[#334155]">
            {imgErr ? "Gambar CCTV tidak dapat dimuat saat ini" : "Belum ada tangkapan CCTV tersimpan untuk gunung ini"}
          </p>
          <p className="text-[11px]">
            Aktifkan <code>DATA_MODE=live</code> untuk menarik feed <code>/api/v2/volcano/visual</code> secara langsung.
          </p>
        </div>
      )}

      {/* Keterangan visual & tautan resmi */}
      {!activeCam && fallbackPhoto && (
        <p className="text-[11px] leading-relaxed text-[#64748B]">
          Stasiun CCTV belum tersedia pada snapshot lokal gunung ini; menampilkan foto visual resmi{" "}
          <strong>{data.venPhoto?.proxyPhotoUrl ? "VEN" : "VAR"}</strong> MAGMA PVMBG.
        </p>
      )}
      {data.liveError && (
        <p className="text-[11px] text-amber-700">Catatan live API: {data.liveError}</p>
      )}

      <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
        <span className="text-[#64748B]">Sumber: {data.source}</span>
        <a
          href={data.varVisual?.shareUrl || data.volcano.var_url || data.officialCctvPortal}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-[#2563A6] hover:underline"
        >
          Portal MAGMA <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
