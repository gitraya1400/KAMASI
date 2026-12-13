"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Camera, Check, ChevronDown, ExternalLink, Flag, Hand, Loader2, MapPin, Play, Send, X } from "lucide-react";
import { Chip, SimChip, SourceChip } from "@/components/ui/bits";
import { fmtDateTime } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import { PENUGASAN_VISUAL, TUGAS_VISUAL, zonaLabel } from "@/components/penugasan/visual";
import { callApi, type LembarRingkas, type TugasSaya, type TugasView } from "@/components/penugasan/types";
import { formatRadius } from "@/lib/siagaops/extractor";

const TugasMap = dynamic(() => import("@/components/penugasan/TugasMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-[#EEEDEA]" />,
});

function mapLocationLink(lat: number, lon: number) {
  return `https://www.google.com/maps?q=${lat},${lon}`;
}

/** Larangan & imbauan waspada: kalimat resmi apa adanya, merah = jangan masuk, kuning = waspada. */
export function ZonaRules({ lembar }: { lembar: LembarRingkas }) {
  if (lembar.klausaLarangan.length === 0 && lembar.klausaWaspada.length === 0) return null;
  return (
    <div className="space-y-2">
      {lembar.klausaLarangan.length > 0 && (
        <div className="rounded-xl border-2 border-[#DC2626] bg-[#FEF2F2] p-3">
          <div className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-[#B91C1C]">
            <span className="text-base">⛔</span> Dilarang masuk
            {lembar.radiusKm && <span className="ml-auto rounded-full bg-[#DC2626] px-2 py-0.5 text-xs text-white">radius {formatRadius(lembar.radiusKm)}</span>}
          </div>
          {lembar.klausaLarangan.map((c) => (
            <p key={c} className="mt-1 text-sm leading-snug text-[#7F1D1D]">
              {c}
            </p>
          ))}
        </div>
      )}
      {lembar.klausaWaspada.length > 0 && (
        <div className="rounded-xl border-2 border-[#F59E0B] bg-[#FFFBEB] p-3">
          <div className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-[#B45309]">
            <span className="text-base">⚠️</span> Waspada
          </div>
          {lembar.klausaWaspada.map((c) => (
            <p key={c} className="mt-1 text-sm leading-snug text-[#78350F]">
              {c}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export function TeksResmi({ lembar }: { lembar: LembarRingkas }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-[#E6E4DF] bg-[#FAFAF9]">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left">
        <span className="flex-1 text-sm font-extrabold text-[#141417]">Rekomendasi resmi PVMBG</span>
        <span className="text-xs font-bold text-[#71717A]">{lembar.status}</span>
        <ChevronDown className={`h-4 w-4 text-[#71717A] transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="border-t border-[#E6E4DF] px-3 pb-3 pt-2">
          <div className="text-xs font-semibold text-[#71717A]">
            {lembar.title} · terbit {fmtDateTime(lembar.t0)} WIB
          </div>
          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[#27272A]">{lembar.officialText}</p>
          <div className="mt-2">
            <SourceChip number={lembar.officialNumber} url={lembar.shareUrl} />
          </div>
        </div>
      )}
    </div>
  );
}

function Head({ t }: { t: TugasView }) {
  const zl = zonaLabel(t.zonaKrb, t.zonaSumber);
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip>{t.kategori}</Chip>
        {zl && (
          <Chip color="#9A3B0E" soft="#FFF1E6" title={t.zonaSumber === "estimasi" ? "Perkiraan dari data kecamatan" : "Peta KRB MAGMA"}>
            {zl}
          </Chip>
        )}
        {t.isSimulation && <SimChip />}
      </div>
      <h3 className="mt-1.5 text-lg font-extrabold leading-tight text-[#141417]">{t.judul}</h3>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm font-semibold text-[#52525B]">
        <span className="flex items-center gap-1">
          <MapPin className="h-4 w-4" />
          {t.kecName} · {shortKabName(t.kabName)}
        </span>
        {t.lat !== null && t.lon !== null && (
          <a href={mapLocationLink(t.lat, t.lon)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-0.5 text-[#2563EB]">
            Buka peta <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </>
  );
}

export function TugasSayaCard({
  t,
  lembar,
  focused,
  onChanged,
  onLapor,
}: {
  t: TugasSaya;
  lembar: LembarRingkas | null;
  focused: boolean;
  onChanged: () => void;
  onLapor: (t: TugasSaya) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const s = t.saya.status;
  const pv = PENUGASAN_VISUAL[s];
  const active = s === "diminta" || s === "diterima" || s === "berjalan";
  const tugasOpen = t.status === "dibuka" || t.status === "berjalan";

  const act = async (aksi: "terima" | "tolak" | "mulai" | "progres" | "selesai") => {
    setBusy(aksi);
    setError(null);
    const r = await callApi(`/api/penugasan/${t.saya.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ aksi, catatan: note }),
    });
    setBusy(null);
    if (!r.ok) return setError(r.data.error || "Gagal menyimpan.");
    setNote("");
    onChanged();
  };

  const btn = (aksi: Parameters<typeof act>[0], label: string, Icon: typeof Check, primary = false) => (
    <button
      type="button"
      disabled={!!busy}
      onClick={() => void act(aksi)}
      className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-base font-extrabold transition disabled:opacity-40 ${
        primary ? "flex-1 bg-[#0F8A5F] text-white active:bg-[#0B6E4B]" : "border border-[#E6E4DF] bg-white text-[#3F3F46]"
      }`}
    >
      {busy === aksi ? <Loader2 className="h-5 w-5 animate-spin" /> : <Icon className="h-5 w-5" />}
      {label}
    </button>
  );

  return (
    <article
      id={`tugas-${t.id}`}
      className={`scroll-mt-36 overflow-hidden rounded-2xl border bg-white transition ${focused ? "border-[#2563EB] ring-4 ring-[#2563EB]/20" : "border-[#E6E4DF]"}`}
      style={{ opacity: active || s === "selesai" ? 1 : 0.7 }}
    >
      <div className="flex items-center gap-2 px-4 py-2" style={{ backgroundColor: pv.soft, color: pv.color }}>
        <pv.icon className="h-5 w-5" />
        <span className="text-base font-extrabold">{pv.label}</span>
        {!tugasOpen && <span className="ml-auto text-xs font-bold opacity-80">Tugas {TUGAS_VISUAL[t.status].label.toLowerCase()}</span>}
      </div>

      <div className="space-y-3 p-4">
        <div>
          <Head t={t} />
          <p className="mt-1.5 text-sm leading-snug text-[#3F3F46]">{t.deskripsi}</p>
        </div>

        {active && t.lat !== null && t.lon !== null && (
          <div className="relative isolate h-48 overflow-hidden rounded-xl border border-[#E6E4DF]">
            <TugasMap
              heightClassName="h-full"
              center={{ lat: t.lat, lon: t.lon }}
              point={{ lat: t.lat, lon: t.lon }}
              volcano={
                lembar?.volcano
                  ? {
                      lat: lembar.volcano.lat,
                      lon: lembar.volcano.lon,
                      name: lembar.volcano.name,
                      status: (["Normal", "Waspada", "Siaga", "Awas"].includes(lembar.status)
                        ? lembar.status
                        : "Waspada") as "Normal" | "Waspada" | "Siaga" | "Awas",
                    }
                  : null
              }
              radiusKm={lembar?.radiusKm ?? null}
              zone="aman"
            />
          </div>
        )}

        {lembar && active && <ZonaRules lembar={lembar} />}
        {lembar && active && <TeksResmi lembar={lembar} />}

        {t.saya.progres && (
          <div className="rounded-xl bg-[#F4F4F5] px-3 py-2 text-sm text-[#3F3F46]">
            <span className="font-bold">Kemajuan terakhir:</span> {t.saya.progres}
            <span className="ml-1 text-xs text-[#71717A]">{fmtDateTime(t.saya.progresAt)}</span>
          </div>
        )}

        {error && <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</div>}

        {s === "diminta" && tugasOpen && (
          <div className="flex gap-2">
            {btn("terima", "Terima tugas", Check, true)}
            {btn("tolak", "Tolak", X)}
          </div>
        )}
        {s === "ditawarkan" && (
          <div className="flex items-center gap-2">
            <span className="flex-1 text-sm font-bold text-[#6D28D9]">Menunggu keputusan Pemda</span>
            {btn("tolak", "Batalkan", X)}
          </div>
        )}
        {s === "diterima" && tugasOpen && (
          <div className="flex gap-2">
            {btn("mulai", "Mulai tugas", Play, true)}
          </div>
        )}
        {s === "berjalan" && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={600}
                placeholder="Kemajuan singkat, mis. 40 masker dibagikan"
                className="min-w-0 flex-1 rounded-xl border border-[#DDDAD3] px-3 py-3 text-base outline-none focus:border-[#141417]"
              />
              <button
                type="button"
                disabled={!!busy || note.trim().length < 3}
                onClick={() => void act("progres")}
                className="rounded-xl bg-[#141417] px-4 text-white disabled:opacity-30"
                aria-label="Kirim kemajuan"
              >
                {busy === "progres" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
              </button>
            </div>
            <div className="flex gap-2">
              {btn("selesai", "Tugas selesai", Flag, true)}
            </div>
          </div>
        )}

        {(s === "diterima" || s === "berjalan" || s === "selesai") && (
          <button
            type="button"
            onClick={() => onLapor(t)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#2563EB] px-4 py-2.5 text-base font-extrabold text-[#2563EB] active:bg-[#EAF1FE]"
          >
            <Camera className="h-5 w-5" />
            Lapor kondisi dari tugas ini
          </button>
        )}
      </div>
    </article>
  );
}

export function TugasTerbukaCard({ t, focused, onChanged }: { t: TugasView; focused: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const offer = async () => {
    setBusy(true);
    setError(null);
    const r = await callApi("/api/relawan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tugasId: t.id }),
    });
    setBusy(false);
    if (!r.ok) return setError(r.data.error || "Gagal menawarkan diri.");
    onChanged();
  };
  return (
    <article id={`tugas-${t.id}`} className={`scroll-mt-36 rounded-2xl border bg-white p-4 ${focused ? "border-[#2563EB] ring-4 ring-[#2563EB]/20" : "border-[#E6E4DF]"}`}>
      <Head t={t} />
      <p className="mt-1.5 line-clamp-3 text-sm leading-snug text-[#3F3F46]">{t.deskripsi}</p>
      <div className="mt-2 flex items-center gap-2 text-sm font-bold text-[#52525B]">
        <span className="tabular-nums text-[#141417]">
          {t.terisi}/{t.kebutuhan}
        </span>
        relawan
      </div>
      {error && <div className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</div>}
      <button
        type="button"
        disabled={busy}
        onClick={() => void offer()}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#6D28D9] px-4 py-3 text-base font-extrabold text-white disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Hand className="h-5 w-5" />}
        Tawarkan diri
      </button>
    </article>
  );
}
