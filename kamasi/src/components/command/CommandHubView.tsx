"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  ClipboardCheck,
  Crosshair,
  Flame,
  Layers,
  MapPin,
  Mountain,
  RefreshCw,
  ShieldAlert,
  Users,
  Waves,
} from "lucide-react";
import GeohazardMap from "@/components/map/GeohazardMap";
import HazardAttributionFooter from "@/components/common/HazardAttributionFooter";
import { usePipelineStream } from "@/hooks/usePipelineStream";
import { useOpsAuth } from "@/components/auth/AuthContext";

interface OverviewData {
  freshness: {
    mode: "live" | "snapshot";
    fetchedAt: string;
    ageMinutes: number;
    level: "fresh" | "aging" | "stale";
    bannerText: string;
  };
  wmsConfigured: boolean;
  wmsLayers: string;
  levelCounts: Array<{ level: number; count: number }>;
  sumbarVolcanoes: Array<{
    code: string;
    name: string;
    kab: string | null;
    prov: string | null;
    lat: number;
    lon: number;
    status_level: number;
    status_text: string;
    status_since: string | null;
    var_rekomendasi: string | null;
  }>;
  allVolcanoes: Array<{
    code: string;
    name: string;
    kab: string | null;
    prov: string | null;
    lat: number;
    lon: number;
    status_level: number;
    status_text: string;
    status_since: string | null;
    var_rekomendasi: string | null;
  }>;
  vens: Array<{
    id: string;
    volcano_code: string;
    volcano_name: string;
    local_datetime: string | null;
    tingkat_aktivitas: string | null;
    visual_desc: string | null;
    share_url: string | null;
  }>;
  vonas: Array<{
    uuid: string;
    noticenumber: string;
    volcano_code: string;
    volcano_name: string;
    issued_at: string;
    cu_code: string | null;
    description: string | null;
    share_url: string | null;
  }>;
  quakes: Array<{
    id: string;
    judul: string;
    local_datetime: string | null;
    magnitude: number | null;
    kedalaman_km: number | null;
    lat: number | null;
    lon: number | null;
    kota_terdekat: string | null;
    berpotensi_tsunami: boolean | number;
    share_url: string | null;
  }>;
  groundMovements: Array<{
    id: string;
    judul: string;
    local_datetime: string | null;
    lat: number | null;
    lon: number | null;
    provinsi: string | null;
    kabupaten_kota: string | null;
    kecamatan: string | null;
    share_url: string | null;
  }>;
  opsSummary: {
    activeLembar: number;
    totalDispatches: number;
    pendingT2: number;
    escalatedCount: number;
    totalFieldReports: number;
    verifiedFieldReports: number;
    unverifiedFieldReports: number;
  };
}

interface PointZoneLookup {
  coordinate: { lat: number; lng: number };
  hazard: {
    provinsi: string | null;
    kab_kota: string | null;
    kecamatan_match?: string | null;
    volcano?: { namobj?: string; remark?: string } | null;
    ground_movement?: { unsur?: string } | null;
    earthquake?: { kelas?: string } | null;
    source_mode: string;
  };
  nearestVolcano: {
    code: string;
    name: string;
    status_text: string;
    distanceKm: number;
  } | null;
  matchedArea: { kec_code: string; kec_name: string; kab_name: string } | null;
}

function formatWibClock(d: Date) {
  const time = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
  const date = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
  return { time, date };
}

export default function CommandHubView() {
  const { user, openLoginModal } = useOpsAuth();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [clock, setClock] = useState(() => formatWibClock(new Date()));

  const [mapCenter, setMapCenter] = useState<[number, number]>([-0.68, 100.55]);
  const [mapZoom, setMapZoom] = useState(8);
  const [showVolcanoes, setShowVolcanoes] = useState(true);
  const [showQuakes, setShowQuakes] = useState(true);
  const [showGm, setShowGm] = useState(true);
  const [showWms, setShowWms] = useState(false);

  const [selectedCoord, setSelectedCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [zoneInfo, setZoneInfo] = useState<PointZoneLookup | null>(null);
  const [zoneLoading, setZoneLoading] = useState(false);

  const fetchOverview = useCallback(async () => {
    try {
      const r = await fetch("/api/overview", { cache: "no-store" });
      if (r.ok) {
        const json = (await r.json()) as OverviewData;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    const id = setInterval(() => {
      setClock(formatWibClock(new Date()));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  usePipelineStream({
    onEvent: (evt) => {
      if (evt.type !== "heartbeat") {
        void fetchOverview();
      }
    },
  });

  const handleMapClick = useCallback(async (lat: number, lng: number) => {
    setSelectedCoord({ lat, lng });
    setZoneLoading(true);
    try {
      const r = await fetch(`/api/geo/my-location?lat=${lat}&lng=${lng}`);
      if (r.ok) {
        setZoneInfo((await r.json()) as PointZoneLookup);
      }
    } finally {
      setZoneLoading(false);
    }
  }, []);

  const latestFeed = useMemo(() => {
    if (!data) return [];
    const items: Array<{
      id: string;
      kind: "VONA" | "VEN" | "Gempa" | "Gerakan tanah";
      title: string;
      meta: string;
      url: string | null;
    }> = [];

    for (const vn of data.vonas.slice(0, 2)) {
      items.push({
        id: `vona-${vn.uuid}`,
        kind: "VONA",
        title: `${vn.volcano_name} — kode warna ${vn.cu_code || "-"}, ${(vn.description || "notice penerbangan abu vulkanik").slice(0, 75)}`,
        meta: `${vn.issued_at.slice(0, 16).replace("T", " ")} · MAGMA Nyata`,
        url: vn.share_url,
      });
    }
    for (const e of data.vens.slice(0, 2)) {
      items.push({
        id: `ven-${e.id}`,
        kind: "VEN",
        title: `G. ${e.volcano_name} — ${(e.visual_desc || "laporan kejadian letusan resmi").slice(0, 82)}`,
        meta: `${e.local_datetime || "-"} · MAGMA Nyata`,
        url: e.share_url,
      });
    }
    for (const q of data.quakes.slice(0, 2)) {
      items.push({
        id: `q-${q.id}`,
        kind: "Gempa",
        title: `M ${q.magnitude ?? "-"} — ${q.kota_terdekat || q.judul.slice(0, 70)}, kedalaman ${q.kedalaman_km ?? "-"} km`,
        meta: `${q.local_datetime || "-"} · Kajian MAGMA`,
        url: q.share_url,
      });
    }
    for (const g of data.groundMovements.slice(0, 2)) {
      items.push({
        id: `gm-${g.id}`,
        kind: "Gerakan tanah",
        title: `${g.judul.slice(0, 78)}${g.kabupaten_kota ? `, ${g.kabupaten_kota}` : ""}`,
        meta: `${g.local_datetime || "-"} · Kajian MAGMA`,
        url: g.share_url,
      });
    }
    return items.slice(0, 7);
  }, [data]);

  const sumbarElevatedCount = useMemo(
    () => (data?.sumbarVolcanoes ?? []).filter((v) => v.status_level >= 2).length,
    [data]
  );

  const formattedUpdated = useMemo(() => {
    if (!data?.freshness?.fetchedAt) return "Memuat...";
    const d = new Date(data.freshness.fetchedAt);
    if (Number.isNaN(d.getTime())) return data.freshness.fetchedAt;
    return `${new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d)} WIB`;
  }, [data]);

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="h-[620px] animate-pulse rounded-2xl bg-white border border-[#E6E4DF] lg:col-span-3" />
          <div className="h-[620px] animate-pulse rounded-2xl bg-white border border-[#E6E4DF] lg:col-span-6" />
          <div className="h-[620px] animate-pulse rounded-2xl bg-white border border-[#E6E4DF] lg:col-span-3" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 space-y-4">
      {/* Main 3-Column Light Bento Command Grid */}
      <section className="grid gap-4 lg:grid-cols-12 items-stretch">
        {/* LEFT RAIL: Volcanic Gradient Hero + 3 KPI Tiles + Langkah Cepat */}
        <div className="siaga-panel p-4 flex flex-col gap-4 lg:col-span-3">
          <div className="siaga-hero-card rounded-2xl p-4 text-white">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full border border-white/25 bg-white/15 px-3 py-1 font-mono text-xs font-medium tracking-wider text-white backdrop-blur-sm">
                {clock.time}
              </span>
              <span className="font-mono text-xs text-orange-50/90">{clock.date}</span>
            </div>

            <h1 className="mt-6 text-xl font-bold leading-snug tracking-tight text-white">
              SIAGA OPS · Mitigasi Bencana Geologi
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-orange-50/90">
              Jalur cepat &amp; terukur tindak lanjut rekomendasi resmi MAGMA PVMBG antara ESDM, Pemda, dan Relawan.
            </p>
          </div>

          {/* 3 Compact Light KPI Tiles */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="siaga-subcard p-3">
              <div className="text-2xl font-bold tracking-tight text-[#D45D18]">
                {data?.sumbarVolcanoes.length ?? 4}
              </div>
              <div className="mt-1 text-[11px] leading-tight text-[#64646E]">
                Gunung
                <br />
                Sumbar
              </div>
            </div>
            <div className="siaga-subcard p-3">
              <div className="text-2xl font-bold tracking-tight text-[#D45D18]">
                {sumbarElevatedCount}
              </div>
              <div className="mt-1 text-[11px] leading-tight text-[#64646E]">
                Level
                <br />
                Waspada+
              </div>
            </div>
            <div className="siaga-subcard p-3">
              <div className="text-2xl font-bold tracking-tight text-[#D45D18]">
                {data?.opsSummary.pendingT2 ?? 0}
              </div>
              <div className="mt-1 text-[11px] leading-tight text-[#64646E]">
                Menunggu
                <br />
                Konf. T2
              </div>
            </div>
          </div>

          {/* Langkah Cepat */}
          <div className="flex-1 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold tracking-wide text-[#27272A]">Langkah Cepat</h2>
              <span className="text-[10px] text-[#787882]">Alur F1–F7</span>
            </div>

            <Link
              href="/lembar"
              className="siaga-subcard group flex items-start gap-3 p-3 transition hover:border-[#E86C24]/50 hover:bg-[#FFF9F4]"
            >
              <div className="siaga-icon-box flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
                <ClipboardCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#C85312] group-hover:text-[#E0651C]">
                  Lembar &amp; Konfirmasi T1–T3
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#64646E]">
                  Teks rekomendasi resmi PVMBG (utuh), daftar usulan tindakan, &amp; eskalasi SLA daerah.
                </p>
              </div>
            </Link>

            <Link
              href="/prioritas"
              className="siaga-subcard group flex items-start gap-3 p-3 transition hover:border-[#E86C24]/50 hover:bg-[#FFF9F4]"
            >
              <div className="siaga-icon-box flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
                <Layers className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#C85312] group-hover:text-[#E0651C]">
                  Prioritas MCDA &amp; Ringkasan F7
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#64646E]">
                  Urutan perhatian ber-Pintu (Z, E, L, V), uji sensitivitas Dirichlet, &amp; brief 1 halaman.
                </p>
              </div>
            </Link>

            <Link
              href="/lapangan"
              className="siaga-subcard group flex items-start gap-3 p-3 transition hover:border-[#E86C24]/50 hover:bg-[#FFF9F4]"
            >
              <div className="siaga-icon-box flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
                <Users className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#C85312] group-hover:text-[#E0651C]">
                  Laporan Lapangan &amp; Kolaborasi
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#64646E]">
                  Laporan terstruktur relawan diverifikasi ESDM/Pemda &amp; penugasan aman di luar zona larangan.
                </p>
              </div>
            </Link>

            <Link
              href="/dasbor"
              className="siaga-subcard group flex items-start gap-3 p-3 transition hover:border-[#E86C24]/50 hover:bg-[#FFF9F4]"
            >
              <div className="siaga-icon-box flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
                <BarChart3 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#C85312] group-hover:text-[#E0651C]">
                  Dasbor ESDM &amp; Pengukuran M1–M6
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#64646E]">
                  Median T0–T3 per daerah, kerangka IMBG, uji mundur Flores 2026, &amp; audit log.
                </p>
              </div>
            </Link>
          </div>
        </div>

        {/* CENTER STAGE: Clean Light Geohazard Map */}
        <div className="relative flex flex-col lg:col-span-6">
          <div className="relative flex-1 min-h-[540px] rounded-2xl border border-[#E6E4DF] bg-[#E9EEF3] overflow-hidden shadow-sm">
            {/* Floating Top-Left Layer Controls */}
            <div className="absolute left-3 top-3 z-[400] flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowVolcanoes((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold shadow-sm backdrop-blur-md transition ${
                  showVolcanoes
                    ? "border-[#F5C29B] bg-[#FFF1E6]/95 text-[#C85312]"
                    : "border-[#E6E4DF] bg-white/90 text-[#64646E]"
                }`}
              >
                <Mountain className="h-3 w-3" />
                Gunung Api ({data?.allVolcanoes.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setShowQuakes((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold shadow-sm backdrop-blur-md transition ${
                  showQuakes
                    ? "border-[#F5C29B] bg-[#FFF1E6]/95 text-[#C85312]"
                    : "border-[#E6E4DF] bg-white/90 text-[#64646E]"
                }`}
              >
                <Waves className="h-3 w-3" />
                Gempa
              </button>
              <button
                type="button"
                onClick={() => setShowGm((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold shadow-sm backdrop-blur-md transition ${
                  showGm
                    ? "border-[#F5C29B] bg-[#FFF1E6]/95 text-[#C85312]"
                    : "border-[#E6E4DF] bg-white/90 text-[#64646E]"
                }`}
              >
                <ShieldAlert className="h-3 w-3" />
                Gerakan Tanah
              </button>
              {data?.wmsConfigured && (
                <button
                  type="button"
                  onClick={() => setShowWms((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold shadow-sm backdrop-blur-md transition ${
                    showWms
                      ? "border-emerald-300 bg-emerald-50/95 text-emerald-700"
                      : "border-[#E6E4DF] bg-white/90 text-[#64646E]"
                  }`}
                >
                  WMS KRB
                </button>
              )}
            </div>

            {/* Floating Top-Right Focus Buttons */}
            <div className="absolute right-3 top-3 z-[400] flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setMapCenter([-0.68, 100.55]);
                  setMapZoom(8);
                }}
                className="rounded-xl border border-[#E6E4DF] bg-white/92 px-2.5 py-1.5 text-[11px] font-semibold text-[#27272A] shadow-sm backdrop-blur-md hover:border-[#D45D18] hover:text-[#C85312]"
              >
                Fokus Sumbar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMapCenter([-2.5, 117.5]);
                  setMapZoom(5);
                }}
                className="rounded-xl border border-[#E6E4DF] bg-white/92 px-2.5 py-1.5 text-[11px] font-semibold text-[#27272A] shadow-sm backdrop-blur-md hover:border-[#D45D18] hover:text-[#C85312]"
              >
                Nasional
              </button>
            </div>

            <GeohazardMap
              center={mapCenter}
              zoom={mapZoom}
              heightClassName="h-full min-h-[540px]"
              volcanoes={(data?.allVolcanoes ?? []).map((v) => ({
                code: v.code,
                name: v.name,
                lat: v.lat,
                lon: v.lon,
                statusLevel: v.status_level,
                statusText: v.status_text,
                statusSince: v.status_since,
                kab: v.kab,
                prov: v.prov,
                rekomendasi: v.var_rekomendasi,
              }))}
              quakes={(data?.quakes ?? [])
                .filter((q) => q.lat !== null && q.lon !== null)
                .map((q) => ({
                  id: q.id,
                  judul: q.judul,
                  lat: q.lat!,
                  lon: q.lon!,
                  magnitude: q.magnitude,
                  kedalamanKm: q.kedalaman_km,
                  berpotensiTsunami: Boolean(q.berpotensi_tsunami),
                  localDatetime: q.local_datetime,
                  kotaTerdekat: q.kota_terdekat,
                }))}
              groundMovements={(data?.groundMovements ?? [])
                .filter((g) => g.lat !== null && g.lon !== null)
                .map((g) => ({
                  id: g.id,
                  judul: g.judul,
                  lat: g.lat!,
                  lon: g.lon!,
                  provinsi: g.provinsi,
                  kabupatenKota: g.kabupaten_kota,
                  localDatetime: g.local_datetime,
                }))}
              selectedCoord={selectedCoord}
              showVolcanoes={showVolcanoes}
              showQuakes={showQuakes}
              showGroundMovements={showGm}
              showWmsLayer={showWms}
              wmsLayers={data?.wmsLayers ?? ""}
              onCoordinatePick={handleMapClick}
            />

            {/* Floating Bottom Hint + Disclaimer */}
            <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2">
              <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-[#E6E4DF] bg-white/92 px-3 py-1.5 text-[11px] font-medium text-[#3F3F46] shadow-sm backdrop-blur-md">
                <Crosshair className="h-3.5 w-3.5 text-[#D45D18]" />
                Klik titik mana pun di peta untuk lookup zona PostGIS / my-location
              </div>
              <div className="rounded-xl border border-[#E6E4DF] bg-white/92 px-3 py-1.5 text-[10px] font-medium text-[#64646E] shadow-sm backdrop-blur-md">
                Peta operasional referensi · Bukan kanal peringatan resmi PVMBG
              </div>
            </div>
          </div>

          {/* Contextual PostGIS Zone Lookup Bar */}
          {(zoneLoading || zoneInfo) && (
            <div className="mt-3 siaga-panel p-3.5">
              {zoneLoading ? (
                <div className="flex items-center gap-2 text-xs text-[#64646E]">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#D45D18]" />
                  Memeriksa zona bahaya (my-location) &amp; jarak gunung api terdekat via PostGIS...
                </div>
              ) : (
                zoneInfo && (
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5">
                      <div className="siaga-icon-box flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
                        <MapPin className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="font-bold text-[#141417]">
                          {zoneInfo.matchedArea
                            ? `${zoneInfo.matchedArea.kec_name}, ${zoneInfo.matchedArea.kab_name}`
                            : `${zoneInfo.hazard.kab_kota || "Titik Koordinat"} (${zoneInfo.coordinate.lat}, ${zoneInfo.coordinate.lng})`}
                        </div>
                        <div className="mt-0.5 flex flex-wrap gap-2 text-[11px] text-[#52525B]">
                          <span>
                            Zona Gunung Api:{" "}
                            <strong className="text-[#C85312]">
                              {zoneInfo.hazard.volcano?.namobj || "Di luar KRB terdata"}
                            </strong>
                          </span>
                          <span>•</span>
                          <span>
                            Gerakan Tanah:{" "}
                            <strong className="text-[#141417]">
                              {zoneInfo.hazard.ground_movement?.unsur || "-"}
                            </strong>
                          </span>
                          {zoneInfo.nearestVolcano && (
                            <>
                              <span>•</span>
                              <span>
                                Terdekat (PostGIS):{" "}
                                <strong className="text-[#141417]">
                                  G. {zoneInfo.nearestVolcano.name} ({zoneInfo.nearestVolcano.distanceKm} km,{" "}
                                  {zoneInfo.nearestVolcano.status_text})
                                </strong>
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setZoneInfo(null);
                        setSelectedCoord(null);
                      }}
                      className="rounded-lg border border-[#E6E4DF] bg-[#FAF9F7] px-2.5 py-1 text-[11px] font-medium text-[#52525B] hover:text-[#141417]"
                    >
                      Tutup
                    </button>
                  </div>
                )
              )}
            </div>
          )}
        </div>

        {/* RIGHT RAIL: Kejadian Terbaru */}
        <div className="siaga-panel p-4 flex flex-col gap-3 lg:col-span-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#141417]">Kejadian Terbaru</h2>
              <p className="text-[11px] text-[#787882]">VONA, VEN, kajian gempa, gerakan tanah</p>
            </div>
            <Link
              href="/lembar"
              title="Buka seluruh Lembar Rekomendasi F1–F2"
              className="rounded-lg border border-[#E6E4DF] bg-[#FAF9F7] p-1.5 text-[#64646E] hover:border-[#D45D18] hover:text-[#C85312]"
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto pr-0.5 max-h-[430px]">
            {latestFeed.map((item) => {
              const Icon =
                item.kind === "VONA"
                  ? Activity
                  : item.kind === "VEN"
                  ? Flame
                  : item.kind === "Gempa"
                  ? Waves
                  : ShieldAlert;

              return (
                <div
                  key={item.id}
                  className="siaga-subcard flex items-start gap-3 p-3 transition hover:border-[#F5C29B] hover:bg-[#FFF9F4]"
                >
                  <div className="siaga-icon-box mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs leading-snug text-[#27272A]">
                      <span className="font-bold text-[#141417]">{item.kind}</span>
                      <span className="mx-1 text-[#A1A1AA]">·</span>
                      <span>{item.title}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-[#787882]">
                      <span className="truncate">{item.meta}</span>
                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0 font-semibold text-[#C85312] hover:underline"
                        >
                          MAGMA ↗
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Operational Status Footer inside Right Rail */}
          <div className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#64646E]">Lembar Aktif / Eskalasi</span>
              <span className="font-mono font-semibold text-[#141417]">
                {data?.opsSummary.activeLembar ?? 0} aktif ·{" "}
                <span className="text-rose-600">{data?.opsSummary.escalatedCount ?? 0} eskalasi</span>
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#64646E]">Laporan Lapangan (F3)</span>
              <span className="font-mono text-[#27272A]">
                {data?.opsSummary.verifiedFieldReports ?? 0} verif /{" "}
                <span className="text-amber-700 font-semibold">
                  {data?.opsSummary.unverifiedFieldReports ?? 0} antre
                </span>
              </span>
            </div>
            {!user && (
              <button
                type="button"
                onClick={openLoginModal}
                className="mt-1 w-full rounded-xl bg-[#D45D18] py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#E86C24]"
              >
                Masuk Peran (ESDM / Pemda / Relawan)
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Bottom Compact Strip: 4 Gunung Api Fokus Sumbar */}
      <section className="siaga-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-bold text-[#141417]">Status Resmi Gunung Api Fokus Sumatera Barat</h2>
            <p className="text-[11px] text-[#64646E]">
              Disalin apa adanya dari MAGMA PVMBG — klik untuk memusatkan peta
            </p>
          </div>
          <Link href="/lembar" className="text-xs font-semibold text-[#C85312] hover:underline">
            Buka Lembar Rekomendasi Lengkap →
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(data?.sumbarVolcanoes ?? []).map((v) => (
            <button
              key={v.code}
              type="button"
              onClick={() => {
                setMapCenter([v.lat, v.lon]);
                setMapZoom(10);
              }}
              className="siaga-subcard p-3.5 text-left transition hover:border-[#E86C24]/50 hover:bg-[#FFF9F4]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#141417]">G. {v.name}</span>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                    v.status_level >= 3
                      ? "bg-rose-50 text-rose-700 border border-rose-200"
                      : v.status_level === 2
                      ? "bg-[#FFF1E6] text-[#C85312] border border-[#F6C8A6]"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  }`}
                >
                  {v.status_text}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[#64646E] truncate">{v.kab || v.prov}</div>
              <div className="mt-1.5 text-[10px] text-[#82828C]">
                Berlaku sejak: {v.status_since || "-"} · Kode: {v.code}
              </div>
            </button>
          ))}
        </div>

        <HazardAttributionFooter
          updatedAtWib={formattedUpdated}
          dataMode={data?.freshness.mode ?? "snapshot"}
        />
      </section>
    </div>
  );
}
