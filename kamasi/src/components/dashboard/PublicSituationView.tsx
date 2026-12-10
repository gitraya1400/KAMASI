"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Compass,
  Flame,
  MapPin,
  MessageSquareText,
  RefreshCw,
  ShieldAlert,
  Waves,
} from "lucide-react";
import GeohazardMap from "@/components/map/GeohazardMap";
import HazardAttributionFooter from "@/components/common/HazardAttributionFooter";
import type { LocationAnalysisResponse } from "@/lib/geo/mylocation";

interface OverviewResponse {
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
    elev_m: number | null;
    lat: number;
    lon: number;
    status_level: number;
    status_text: string;
    status_since: string | null;
    var_noticenumber: string | null;
    var_tanggal: string | null;
    var_visual_text: string | null;
    var_rekomendasi: string | null;
    var_share_url: string | null;
    var_photo_url: string | null;
    fetched_at: string;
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
    rekomendasi: string | null;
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
  pressReleases: Array<{
    id: string;
    title: string;
    letter_number: string | null;
    published_at: string | null;
    is_hoax_clarification: number;
    content_text: string | null;
    detail_url: string | null;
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
    berpotensi_tsunami: number;
    rekomendasi_text: string | null;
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
    rekomendasi: string | null;
    share_url: string | null;
  }>;
  shelters: Array<{
    id: string;
    name: string;
    type: string;
    address: string;
    lat: number;
    lng: number;
    source: string;
    verified_at: string;
  }>;
  rektek: Record<string, { date?: string; context?: string; url?: string }> | null;
  statistics: { var?: number; ven?: number; vona?: number } | null;
  barometer: {
    totalClaims: number;
    minCellThreshold: number;
    byHazard: Array<{ label: string; count: number }>;
    byVerdict: Array<{ label: string; count: number }>;
    hasSimulationData: boolean;
  };
}

const QUICK_SUMBAR_COORDS = [
  { label: "G. Marapi / Sungai Pua", lat: -0.355, lng: 100.431 },
  { label: "Kota Padang (Pesisir)", lat: -0.947, lng: 100.358 },
  { label: "Bukittinggi", lat: -0.305, lng: 100.369 },
  { label: "Kep. Mentawai (Sikakap)", lat: -2.775, lng: 100.217 },
];

function levelBadgeClass(level: number): string {
  switch (level) {
    case 4:
      return "bg-red-600 text-white border-red-400";
    case 3:
      return "bg-orange-600 text-white border-orange-400";
    case 2:
      return "bg-amber-500 text-slate-950 border-amber-300";
    default:
      return "bg-emerald-600 text-white border-emerald-400";
  }
}

export default function PublicSituationView() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCoord, setSelectedCoord] = useState<{ lat: number; lng: number } | null>({
    lat: -0.355,
    lng: 100.431,
  });
  const [locQuery, setLocQuery] = useState("");
  const [locResult, setLocResult] = useState<LocationAnalysisResponse | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"ven" | "vona" | "quake" | "gm" | "press">("ven");
  const [expandedVolcano, setExpandedVolcano] = useState<string | null>("MAR");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetch("/api/overview");
      const json = (await resp.json()) as OverviewResponse;
      setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  const checkCoord = useCallback(async (lat: number, lng: number) => {
    setSelectedCoord({ lat, lng });
    setLocLoading(true);
    setLocError(null);
    try {
      const resp = await fetch(`/api/geo/my-location?lat=${lat}&lng=${lng}`);
      const json = await resp.json();
      if (!resp.ok) {
        setLocError(json.error || "Gagal memeriksa koordinat.");
      } else {
        setLocResult(json as LocationAnalysisResponse);
      }
    } catch {
      setLocError("Gagal menghubungi server analisis lokasi.");
    } finally {
      setLocLoading(false);
    }
  }, []);

  const checkTextArea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locQuery.trim()) return;
    setLocLoading(true);
    setLocError(null);
    try {
      const resp = await fetch(`/api/geo/my-location?q=${encodeURIComponent(locQuery.trim())}`);
      const json = await resp.json();
      if (!resp.ok) {
        setLocError(json.error || "Wilayah tidak ditemukan.");
      } else {
        const parsed = json as LocationAnalysisResponse;
        setLocResult(parsed);
        setSelectedCoord(parsed.coordinate);
      }
    } catch {
      setLocError("Gagal menghubungi server analisis lokasi.");
    } finally {
      setLocLoading(false);
    }
  };

  const handleBrowserGps = () => {
    if (!navigator.geolocation) {
      setLocError("Peramban tidak mendukung GPS. Gunakan peta atau ketik nama kecamatan.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        checkCoord(Number(pos.coords.latitude.toFixed(5)), Number(pos.coords.longitude.toFixed(5)));
      },
      () => {
        setLocError("Izin GPS ditolak. Klik titik di peta atau pilih preset wilayah Sumbar.");
      }
    );
  };

  useEffect(() => {
    let active = true;
    fetch("/api/overview")
      .then((resp) => resp.json())
      .then((json: OverviewResponse) => {
        if (active) {
          setData(json);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    fetch("/api/geo/my-location?lat=-0.355&lng=100.431")
      .then(async (resp) => ({ ok: resp.ok, json: await resp.json() }))
      .then(({ ok, json }) => {
        if (!active) return;
        if (ok) setLocResult(json as LocationAnalysisResponse);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  if (loading || !data) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-center text-slate-400">
        Memuat data kebencanaan MAGMA PVMBG...
      </div>
    );
  }

  const formattedUpdated = new Date(data.freshness.fetchedAt).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }) + " WIB";

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-6">
      {/* Banner Kesegaran Data & Kepatuhan */}
      <div
        className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
          data.freshness.mode === "snapshot"
            ? "bg-amber-950/40 border-amber-500/40 text-amber-100"
            : data.freshness.level === "stale"
            ? "bg-red-950/40 border-red-500/40 text-red-100"
            : "bg-emerald-950/40 border-emerald-500/40 text-emerald-100"
        }`}
      >
        <div className="flex items-start gap-2.5 text-xs">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
          <div>
            <p className="font-semibold">
              {data.freshness.bannerText}{" "}
              <span className="font-normal opacity-90">(Diperbarui: {formattedUpdated})</span>
            </p>
            <p className="text-[11px] opacity-80 mt-0.5">
              Sumber: MAGMA Indonesia, PVMBG • Kamasi bukan kanal peringatan resmi PVMBG. Status gunung disalin persis tanpa penafsiran ulang.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/simulator"
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            Uji Cek Kabar & WA Simulator
          </Link>
          <button
            type="button"
            onClick={loadOverview}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Muat Ulang
          </button>
        </div>
      </div>

      {/* Ringkasan Nasional & Statistik */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {data.levelCounts.map((lc) => (
          <div key={lc.level} className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
            <div className="text-[11px] text-slate-400">Gunung Level {lc.level} (Nasional)</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">{lc.count}</span>
              <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold border ${levelBadgeClass(lc.level)}`}>
                {lc.level === 4 ? "Awas" : lc.level === 3 ? "Siaga" : lc.level === 2 ? "Waspada" : "Normal"}
              </span>
            </div>
          </div>
        ))}
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 col-span-2 md:col-span-1">
          <div className="text-[11px] text-slate-400">Statistik MAGMA</div>
          <div className="mt-1 text-xs text-slate-200 space-y-0.5">
            <div>VAR: <b>{data.statistics?.var ?? "-"}</b> • VEN: <b>{data.statistics?.ven ?? "-"}</b></div>
            <div>VONA: <b>{data.statistics?.vona ?? "-"}</b></div>
          </div>
        </div>
      </div>

      {/* H2 — Status Gunung Api Fokus Sumatera Barat */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold text-white flex items-center gap-2">
              <Flame className="h-5 w-5 text-amber-400" />
              Status Gunung Api Sumatera Barat & Sekitarnya (H2)
            </h1>
            <p className="text-xs text-slate-400">
              Level, tanggal berlaku, dan teks rekomendasi disalin apa adanya dari laporan MAGMA PVMBG.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.sumbarVolcanoes.map((v) => {
            const expanded = expandedVolcano === v.code;
            return (
              <div
                key={v.code}
                className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-white">
                        G. {v.name} <span className="text-xs font-mono text-slate-400">({v.code})</span>
                      </h2>
                      <p className="text-xs text-slate-400">
                        {v.kab} • {v.prov} • {v.elev_m} mdpl
                      </p>
                    </div>
                    <span className={`rounded-lg px-2.5 py-1 text-xs font-bold border ${levelBadgeClass(v.status_level)}`}>
                      {v.status_text}
                    </span>
                  </div>

                  <div className="mt-2 text-[11px] text-slate-400">
                    Berlaku sejak: <span className="text-slate-200">{v.status_since || "-"}</span> • VAR:{" "}
                    <span className="text-slate-200">{v.var_tanggal || "-"}</span>
                  </div>

                  {v.var_rekomendasi && (
                    <div className="mt-3 rounded-lg bg-slate-950/80 border border-slate-800 p-3 text-xs text-slate-200 leading-relaxed">
                      <div className="text-[11px] font-semibold text-amber-300 mb-1">
                        Rekomendasi Resmi PVMBG (Verbatim):
                      </div>
                      <p className={expanded ? "whitespace-pre-line" : "line-clamp-3 whitespace-pre-line"}>
                        {v.var_rekomendasi}
                      </p>
                    </div>
                  )}

                  {expanded && v.var_visual_text && (
                    <div className="mt-2 rounded-lg bg-slate-950/60 border border-slate-800/80 p-2.5 text-xs text-slate-300">
                      <span className="font-semibold text-slate-200">Pengamatan Visual VAR: </span>
                      {v.var_visual_text}
                    </div>
                  )}
                </div>

                <div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedVolcano(expanded ? null : v.code)}
                      className="text-xs text-amber-300 hover:text-amber-200 font-medium"
                    >
                      {expanded ? "Ringkas detail" : "Lihat rekomendasi & visual lengkap"}
                    </button>
                    {v.var_share_url && (
                      <a
                        href={v.var_share_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-sky-400 hover:underline"
                      >
                        Buka laporan di MAGMA ↗
                      </a>
                    )}
                  </div>
                  <HazardAttributionFooter
                    compact
                    updatedAtWib={formattedUpdated}
                    dataMode={data.freshness.mode}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* H6 Peta Geohazard + H1 Cek Risiko Lokasi Saya */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Compass className="h-4 w-4 text-sky-400" />
              Peta Geohazard Sumatera Barat & Indonesia (H6)
            </h2>
          </div>

          <GeohazardMap
            center={selectedCoord ? [selectedCoord.lat, selectedCoord.lng] : [-0.75, 100.45]}
            zoom={8}
            volcanoes={data.allVolcanoes.map((v) => ({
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
            quakes={data.quakes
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
            groundMovements={data.groundMovements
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
            shelters={data.shelters.map((s) => ({
              id: s.id,
              name: s.name,
              type: s.type,
              address: s.address,
              lat: s.lat,
              lng: s.lng,
              source: s.source,
              verifiedAt: s.verified_at,
            }))}
            selectedCoord={selectedCoord}
            wmsConfigured={data.wmsConfigured}
            wmsLayers={data.wmsLayers}
            onCoordinatePick={(lat, lng) => checkCoord(lat, lng)}
          />

          <HazardAttributionFooter
            updatedAtWib={formattedUpdated}
            dataMode={data.freshness.mode}
            extraNote="Data shelter TES Padang merupakan kurasi non-MAGMA (© OpenStreetMap contributors)."
          />
        </div>

        {/* Panel H1: Cek Risiko Lokasi Saya */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <MapPin className="h-4 w-4 text-emerald-400" />
              Cek Risiko Lokasi Saya (H1)
            </h2>
            <p className="text-xs text-slate-400">
              Klik titik pada peta, gunakan GPS, atau ketik kecamatan di Sumatera Barat.
            </p>

            <form onSubmit={checkTextArea} className="flex gap-2">
              <input
                type="text"
                value={locQuery}
                onChange={(e) => setLocQuery(e.target.value)}
                placeholder="Cari kecamatan (mis. Sungai Pua, Padang Barat)..."
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 border border-slate-700"
              >
                Cek
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={handleBrowserGps}
                className="rounded-md bg-emerald-600/20 border border-emerald-500/40 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-600/30"
              >
                📍 GPS Saya
              </button>
              {QUICK_SUMBAR_COORDS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => checkCoord(p.lat, p.lng)}
                  className="rounded-md bg-slate-800 border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {locLoading && <div className="text-xs text-amber-300">Menganalisis zona bahaya...</div>}
            {locError && (
              <div className="rounded-lg border border-red-500/40 bg-red-950/30 p-2.5 text-xs text-red-200">
                {locError}
              </div>
            )}

            {locResult && !locLoading && (
              <div className="space-y-2.5 text-xs">
                <div className="rounded-lg bg-slate-950 border border-slate-800 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">
                      {locResult.hazard.kab_kota || "Lokasi Koordinat"}
                      {locResult.hazard.provinsi ? `, ${locResult.hazard.provinsi}` : ""}
                    </span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                      {locResult.hazard.source_mode}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Koordinat: {locResult.coordinate.lat}, {locResult.coordinate.lng}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                    <div className="font-semibold text-amber-300">🌋 Zona Gunung Api</div>
                    <div className="text-slate-300 mt-0.5">
                      {locResult.hazard.volcano
                        ? `${locResult.hazard.volcano.namobj || "-"} — ${locResult.hazard.volcano.remark || ""}`
                        : "Tidak masuk poligon KRB gunung api utama."}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                    <div className="font-semibold text-yellow-300">⛰️ Gerakan Tanah / Longsor</div>
                    <div className="text-slate-300 mt-0.5">
                      {locResult.hazard.ground_movement
                        ? `Kerentanan ${locResult.hazard.ground_movement.unsur || "-"}: ${locResult.hazard.ground_movement.keterangan || ""}`
                        : "Tidak ada catatan zona gerakan tanah."}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                    <div className="font-semibold text-sky-300">🌐 Gempabumi & Tsunami</div>
                    <div className="text-slate-300 mt-0.5">
                      {locResult.hazard.earthquake?.kelas || "Lihat peta bahaya gempa."}
                      {locResult.hazard.tsunami && (
                        <span className="block text-purple-300 mt-1 font-medium">
                          Tsunami: {locResult.hazard.tsunami.kelas || locResult.hazard.tsunami.remark}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {locResult.nearestVolcano && (
                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                    <div className="font-semibold text-slate-100">
                      Gunung Api Terdekat: G. {locResult.nearestVolcano.name} ({locResult.nearestVolcano.distanceKm} km)
                    </div>
                    <div className="text-[11px] text-amber-300 mt-0.5">
                      {locResult.nearestVolcano.status_text}
                    </div>
                  </div>
                )}

                {locResult.nearestShelters.length > 0 && (
                  <div className="rounded-lg border border-teal-500/30 bg-teal-950/20 p-2.5">
                    <div className="font-semibold text-teal-300">
                      Shelter TES Padang Terdekat (Bukan data MAGMA)
                    </div>
                    <ul className="mt-1 space-y-1 text-[11px] text-slate-300">
                      {locResult.nearestShelters.map((s) => (
                        <li key={s.id}>
                          • <b>{s.name}</b> ({s.distanceKm} km garis lurus)
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          <HazardAttributionFooter
            compact
            updatedAtWib={formattedUpdated}
            dataMode={data.freshness.mode}
          />
        </div>
      </section>

      {/* Feed Kejadian MAGMA & Barometer Klaim */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Waves className="h-4 w-4 text-sky-400" />
              Feed Informasi Resmi MAGMA (T3)
            </h2>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                { key: "ven", label: `Erupsi VEN (${data.vens.length})` },
                { key: "vona", label: `VONA (${data.vonas.length})` },
                { key: "quake", label: `Gempa (${data.quakes.length})` },
                { key: "gm", label: `Gerakan Tanah (${data.groundMovements.length})` },
                { key: "press", label: `Laporan Khusus & Hoaks (${data.pressReleases.length})` },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key as typeof activeTab)}
                  className={`rounded-lg px-2.5 py-1 border ${
                    activeTab === t.key
                      ? "bg-amber-500 text-slate-950 border-amber-400 font-semibold"
                      : "bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {activeTab === "ven" &&
              data.vens.map((e) => (
                <div key={e.id} className="rounded-lg border border-slate-800 bg-slate-950/80 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-white">
                      G. {e.volcano_name} ({e.volcano_code}) — {e.local_datetime || "-"}
                    </span>
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] text-amber-300 border border-amber-500/30">
                      {e.tingkat_aktivitas || "-"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-slate-300 leading-relaxed">{e.visual_desc}</p>
                  {e.share_url && (
                    <a href={e.share_url} target="_blank" rel="noopener noreferrer" className="inline-block mt-1.5 text-sky-400 hover:underline">
                      Detail VEN MAGMA ↗
                    </a>
                  )}
                </div>
              ))}

            {activeTab === "vona" &&
              data.vonas.map((vn) => (
                <div key={vn.uuid} className="rounded-lg border border-slate-800 bg-slate-950/80 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">
                      {vn.volcano_name} ({vn.noticenumber})
                    </span>
                    <span className="rounded bg-orange-500/20 px-2 py-0.5 text-[10px] font-semibold text-orange-300 border border-orange-500/30">
                      Kode Warna: {vn.cu_code || "-"}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-300">{vn.description}</p>
                  <div className="mt-1 text-[11px] text-slate-400">Terbit: {vn.issued_at}</div>
                </div>
              ))}

            {activeTab === "quake" &&
              data.quakes.map((q) => (
                <div key={q.id} className="rounded-lg border border-slate-800 bg-slate-950/80 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-white">{q.judul}</span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        q.berpotensi_tsunami
                          ? "bg-purple-600/30 text-purple-200 border border-purple-400"
                          : "bg-slate-800 text-slate-300"
                      }`}
                    >
                      M {q.magnitude ?? "-"} • {q.berpotensi_tsunami ? "Berpotensi Tsunami" : "Tidak Berpotensi Tsunami"}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-400">
                    {q.local_datetime} • {q.kota_terdekat} • Kedalaman {q.kedalaman_km ?? "-"} km
                  </p>
                  {q.rekomendasi_text && (
                    <p className="mt-1.5 text-slate-300 line-clamp-2">{q.rekomendasi_text}</p>
                  )}
                </div>
              ))}

            {activeTab === "gm" &&
              data.groundMovements.map((g) => (
                <div key={g.id} className="rounded-lg border border-slate-800 bg-slate-950/80 p-3 text-xs">
                  <div className="font-bold text-white">{g.judul}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {g.local_datetime} • {g.kecamatan}, {g.kabupaten_kota}, {g.provinsi}
                  </div>
                  {g.rekomendasi && <p className="mt-1.5 text-slate-300 line-clamp-3">{g.rekomendasi}</p>}
                </div>
              ))}

            {activeTab === "press" &&
              data.pressReleases.map((p) => (
                <div key={p.id} className="rounded-lg border border-slate-800 bg-slate-950/80 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-white">{p.title}</span>
                    {p.is_hoax_clarification === 1 && (
                      <span className="rounded bg-rose-600/30 px-2 py-0.5 text-[10px] font-bold text-rose-200 border border-rose-500/40">
                        Klarifikasi Hoaks Resmi
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    No: {p.letter_number || "-"} • {p.published_at || "-"}
                  </div>
                  {p.content_text && <p className="mt-1.5 text-slate-300 line-clamp-3">{p.content_text}</p>}
                </div>
              ))}
          </div>

          <HazardAttributionFooter updatedAtWib={formattedUpdated} dataMode={data.freshness.mode} />
        </div>

        {/* Barometer Klaim (L5) & Rekomendasi Teknis (rektek) */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-rose-400" />
                Barometer Klaim (L5)
              </h2>
              {data.barometer.hasSimulationData && (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 border border-amber-500/30">
                  Mengandung SIMULASI
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Agregat anonim cek kabar. Sel &lt; {data.barometer.minCellThreshold} klaim digabung ke
              &quot;Lainnya&quot; untuk menjaga privasi.
            </p>
            <div className="space-y-1.5 text-xs">
              {data.barometer.byVerdict.map((item) => (
                <div key={item.label} className="flex items-center justify-between rounded bg-slate-950 px-2.5 py-1.5 border border-slate-800">
                  <span className="text-slate-300">{item.label}</span>
                  <span className="font-bold text-white">{item.count}</span>
                </div>
              ))}
            </div>
          </div>

          {data.rektek && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-2.5">
              <h2 className="text-sm font-bold text-white">Rekomendasi Teknis Terbaru (`rektek`)</h2>
              <div className="space-y-2 text-xs">
                {Object.entries(data.rektek).map(([k, val]) => (
                  <div key={k} className="rounded-lg bg-slate-950 border border-slate-800 p-2.5">
                    <div className="text-[10px] uppercase font-semibold text-amber-300">{k}</div>
                    <div className="text-slate-200 mt-0.5 line-clamp-2">{val?.context || "-"}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{val?.date || "-"}</div>
                  </div>
                ))}
              </div>
              <HazardAttributionFooter compact updatedAtWib={formattedUpdated} dataMode={data.freshness.mode} />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
