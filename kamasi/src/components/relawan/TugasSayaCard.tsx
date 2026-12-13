"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, Camera, Check, ChevronDown, ExternalLink, Flag, Hand, Loader2, Play, Send, ShieldBan, Users, X } from "lucide-react";
import { Lambang } from "@/components/admin/Lambang";
import { BrandIcon, SourceChip } from "@/components/ui/bits";
import { fmtDateTime } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import { PENUGASAN_VISUAL, TUGAS_VISUAL, zonaLabel } from "@/components/penugasan/visual";
import { callApi, type LembarRingkas, type TugasSaya, type TugasView } from "@/components/penugasan/types";
import { formatRadius } from "@/lib/siagaops/extractor";

const TugasMap = dynamic(() => import("@/components/penugasan/TugasMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-[#F1F5F9]" />,
});

function mapLocationLink(lat: number, lon: number) {
  return `https://www.google.com/maps?q=${lat},${lon}`;
}

/** Larangan & imbauan waspada: kalimat resmi apa adanya dengan ikon Lucide (tanpa emoji). */
export function ZonaRules({ lembar }: { lembar: LembarRingkas }) {
  if (lembar.klausaLarangan.length === 0 && lembar.klausaWaspada.length === 0) return null;
  return (
    <div className="space-y-2">
      {lembar.klausaLarangan.length > 0 && (
        <div data-tour="relawan-zona-larangan" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#DC3F3F]">
            <ShieldBan className="h-4 w-4 shrink-0" />
            <span>Dilarang masuk</span>
            {lembar.radiusKm && (
              <span className="ml-auto rounded-full bg-[#DC3F3F] px-2 py-0.5 text-[11px] font-medium normal-case text-white">
                radius {formatRadius(lembar.radiusKm)}
              </span>
            )}
          </div>
          {lembar.klausaLarangan.map((c) => (
            <p key={c} className="mt-1.5 text-xs font-normal leading-relaxed text-[#991B1B]">
              {c}
            </p>
          ))}
        </div>
      )}
      {lembar.klausaWaspada.length > 0 && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#B45309]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Waspada</span>
          </div>
          {lembar.klausaWaspada.map((c) => (
            <p key={c} className="mt-1.5 text-xs font-normal leading-relaxed text-[#92400E]">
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
    <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F9FC]">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left">
        <BrandIcon name="shieldGunung" size={22} />
        <span className="flex-1 text-xs font-semibold text-[#17365D]">Rekomendasi resmi PVMBG</span>
        <span className="text-xs font-medium text-[#64748B]">{lembar.status}</span>
        <ChevronDown className={`h-4 w-4 text-[#64748B] transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="border-t border-[#E2E8F0] bg-white px-3.5 pb-3.5 pt-2.5">
          <div className="text-xs font-normal text-[#64748B]">
            {lembar.title} (terbit {fmtDateTime(lembar.t0)} WIB)
          </div>
          <p className="mt-2 whitespace-pre-line text-sm font-normal leading-relaxed text-[#334155]">{lembar.officialText}</p>
          <div className="mt-2.5">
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
    <div className="flex items-start gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-1.5">
        <Lambang kode={t.kabCode} nama={t.kabName} size={28} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-md border border-[#E2E8F0] bg-[#F7F9FC] px-2 py-0.5 text-[11px] font-normal text-[#334155]">
            {t.kategori}
          </span>
          {zl && (
            <span
              data-tour="relawan-zona-chip"
              className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium text-[#92400E]"
              title={t.zonaSumber === "estimasi" ? "Perkiraan dari data kecamatan" : "Peta KRB MAGMA"}
            >
              {zl}
            </span>
          )}
        </div>
        <h3 className="mt-1.5 text-base font-semibold leading-snug text-[#17365D]">{t.judul}</h3>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-normal text-[#64748B]">
          <span className="inline-flex items-center gap-1.5">
            <BrandIcon name="pinLokasi" size={18} />
            {t.kecName}, {shortKabName(t.kabName)}
          </span>
          {t.lat !== null && t.lon !== null && (
            <a href={mapLocationLink(t.lat, t.lon)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-[#2563A6] hover:underline">
              <BrandIcon name="kompas" size={16} />
              Buka peta <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>
    </div>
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
      className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-40 ${
        primary ? "flex-1 bg-[#2563A6] text-white hover:bg-[#17365D]" : "border border-[#E2E8F0] bg-white text-[#334155] hover:border-[#17365D]"
      }`}
    >
      {busy === aksi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
      {label}
    </button>
  );

  return (
    <article
      id={`tugas-${t.id}`}
      className={`scroll-mt-36 overflow-hidden rounded-2xl border bg-white transition ${
        focused ? "border-[1.5px] border-[#2563A6]" : "border-[#E2E8F0]"
      }`}
      style={{ opacity: active || s === "selesai" ? 1 : 0.78 }}
    >
      <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-4 py-2.5" style={{ backgroundColor: pv.soft, color: pv.color }}>
        <pv.icon className="h-4 w-4 shrink-0" />
        <span className="text-xs font-semibold uppercase tracking-wide">{pv.label}</span>
        {!tugasOpen && <span className="ml-auto text-xs font-normal opacity-80">Tugas {TUGAS_VISUAL[t.status].label.toLowerCase()}</span>}
      </div>

      <div className="space-y-3.5 p-4">
        <Head t={t} />
        <p className="rounded-xl border border-[#F1F5F9] bg-[#F7F9FC] p-3 text-sm font-normal leading-relaxed text-[#334155]">{t.deskripsi}</p>

        {active && t.lat !== null && t.lon !== null && (
          <div className="relative isolate h-48 overflow-hidden rounded-xl border border-[#E2E8F0]">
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
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] px-3.5 py-2.5 text-xs font-normal text-[#334155]">
            <span className="font-semibold text-[#17365D]">Kemajuan terakhir:</span> {t.saya.progres}
            <span className="ml-1.5 text-[#64748B]">({fmtDateTime(t.saya.progresAt)})</span>
          </div>
        )}

        {error && <div className="rounded-xl border border-[#DC3F3F]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-normal text-[#DC3F3F]">{error}</div>}

        {s === "diminta" && tugasOpen && (
          <div className="flex gap-2">
            {btn("terima", "Terima tugas", Check, true)}
            {btn("tolak", "Tolak", X)}
          </div>
        )}
        {s === "ditawarkan" && (
          <div className="flex items-center gap-2">
            <span className="flex-1 text-xs font-medium text-[#2563A6]">Menunggu persetujuan Pemda</span>
            {btn("tolak", "Batalkan", X)}
          </div>
        )}
        {s === "diterima" && tugasOpen && (
          <div className="flex gap-2">{btn("mulai", "Mulai tugas", Play, true)}</div>
        )}
        {s === "berjalan" && (
          <div className="space-y-2.5">
            <div className="flex gap-2">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={600}
                placeholder="Kemajuan singkat, mis. 40 masker dibagikan"
                className="min-w-0 flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-sm font-normal text-[#334155] outline-none focus:border-[#2563A6]"
              />
              <button
                type="button"
                disabled={!!busy || note.trim().length < 3}
                onClick={() => void act("progres")}
                className="rounded-xl bg-[#17365D] px-3.5 text-white hover:bg-[#2563A6] disabled:opacity-30"
                aria-label="Kirim kemajuan"
              >
                {busy === "progres" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
            <div className="flex gap-2">{btn("selesai", "Tandai tugas selesai", Flag, true)}</div>
          </div>
        )}

        {(s === "diterima" || s === "berjalan" || s === "selesai") && (
          <button
            type="button"
            onClick={() => onLapor(t)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#17365D] bg-white px-4 py-2.5 text-sm font-semibold text-[#17365D] transition hover:bg-[#EAF3FA]"
          >
            <Camera className="h-4 w-4" />
            Lapor kondisi dari tugas ini
          </button>
        )}
      </div>
    </article>
  );
}

export function TugasTerbukaCard({ t, focused, onChanged }: { t: TugasView; focused: boolean; onChanged: () => void }) {
  const [catatan, setCatatan] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const offer = async () => {
    setBusy(true);
    setError(null);
    const r = await callApi("/api/relawan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tugasId: t.id, catatan: catatan.trim() }),
    });
    setBusy(false);
    if (!r.ok) return setError(r.data.error || "Gagal menawarkan diri.");
    setCatatan("");
    onChanged();
  };
  return (
    <article
      id={`tugas-${t.id}`}
      className={`scroll-mt-36 rounded-2xl border bg-white p-4 ${focused ? "border-[1.5px] border-[#2563A6]" : "border-[#E2E8F0]"}`}
    >
      <Head t={t} />
      <p className="mt-3 rounded-xl border border-[#F1F5F9] bg-[#F7F9FC] p-3 text-sm font-normal leading-relaxed text-[#334155]">{t.deskripsi}</p>
      <div className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
        <Users className="h-3.5 w-3.5" />
        <span className="tabular-nums text-[#17365D]">
          {t.terisi}/{t.kebutuhan}
        </span>
        tim relawan
      </div>
      <div className="mt-3">
        <input
          type="text"
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
          maxLength={300}
          placeholder="Catatan singkat untuk Pemda (opsional, mis. siap berangkat)"
          className="w-full rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs font-normal text-[#334155] placeholder-[#64748B] outline-none focus:border-[#2563A6] focus:bg-white"
        />
      </div>
      {error && <div className="mt-2 rounded-xl border border-[#DC3F3F]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-normal text-[#DC3F3F]">{error}</div>}
      <button
        type="button"
        disabled={busy}
        onClick={() => void offer()}
        className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563A6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#17365D] disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Hand className="h-4 w-4" />}
        Tawarkan diri untuk tugas ini
      </button>
    </article>
  );
}
