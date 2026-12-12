"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Camera, ClipboardList, FileText, Inbox, Landmark, Loader2, Mountain } from "lucide-react";
import { usePipelineStream } from "@/hooks/usePipelineStream";
import { Chip } from "@/components/ui/bits";
import { HAZARD_VISUAL, fmtDur } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import { URGENCY_VISUAL, VERIF_VISUAL } from "@/components/penugasan/visual";
import { callApi, type LaporanSaya, type PortalPayload, type TugasSaya } from "@/components/penugasan/types";
import { TugasSayaCard, TugasTerbukaCard } from "@/components/relawan/TugasSayaCard";
import LaporForm from "@/components/relawan/LaporForm";

type Tab = "tugas" | "lapor" | "laporan";

function LanePill({ icon: Icon, label, status }: { icon: typeof Mountain; label: string; status: string }) {
  const v = VERIF_VISUAL[status] ?? VERIF_VISUAL.belum;
  return (
    <div className="flex items-center gap-2 rounded-xl bg-[#FAFAF9] px-2.5 py-1.5">
      <Icon className="h-4 w-4 shrink-0 text-[#71717A]" />
      <span className="text-xs font-bold text-[#52525B]">{label}</span>
      <Chip color={v.color} soft={v.soft} icon={v.icon} className="ml-auto">
        {v.label}
      </Chip>
    </div>
  );
}

function LaporanCard({ r, nowMs }: { r: LaporanSaya; nowMs: number }) {
  const hz = HAZARD_VISUAL[r.hazard] ?? HAZARD_VISUAL.VOLCANO;
  const u = URGENCY_VISUAL[r.urgency];
  return (
    <article className="overflow-hidden rounded-2xl border border-[#E6E4DF] bg-white" style={{ borderTop: `4px solid ${u.color}` }}>
      <div className="flex gap-3 p-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <hz.icon className="h-4 w-4 shrink-0" style={{ color: hz.color }} />
            <span className="font-extrabold text-[#141417]">{r.kecName}</span>
            <span className="text-xs font-medium text-[#71717A]">{shortKabName(r.kabName)}</span>
            <span className="ml-auto text-xs font-semibold text-[#A1A1AA]">{fmtDur((nowMs - new Date(r.createdAt).getTime()) / 60_000)} lalu</span>
          </div>
          <p className="mt-1 text-sm leading-snug text-[#3F3F46]">{r.summary}</p>
          {r.needs.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {r.needs.map((n) => (
                <Chip key={n} color="#1E40AF" soft="#DBEAFE">
                  {n}
                </Chip>
              ))}
            </div>
          )}
        </div>
        {r.hasPhoto && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/laporan/${r.id}/foto`} alt="Foto laporan" className="h-20 w-20 shrink-0 rounded-xl object-cover" loading="lazy" />
        )}
      </div>
      <div className="space-y-1.5 px-4 pb-3">
        <LanePill icon={Mountain} label="Teknis · ESDM" status={r.teknis} />
        <LanePill icon={Landmark} label="Kebutuhan · Pemda" status={r.kebutuhan} />
        {r.catatan && <p className="px-1 text-xs italic text-[#71717A]">“{r.catatan}”</p>}
      </div>
    </article>
  );
}

export default function RelawanPortal({ focusTugas }: { focusTugas: string | null }) {
  const [data, setData] = useState<PortalPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("tugas");
  const [preset, setPreset] = useState<TugasSaya | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [nowMs, setNowMs] = useState(0);
  const loadingRef = useRef(false);
  const scrolledRef = useRef(false);

  const load = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    const r = await callApi<PortalPayload>("/api/relawan");
    loadingRef.current = false;
    if (r.ok) {
      setData(r.data);
      setNowMs(Date.now());
      setError(null);
    } else setError(r.data.error || "Gagal memuat.");
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => void load(), 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  usePipelineStream({
    onEvent: (evt) => {
      if (["tugas_updated", "laporan_updated", "lembar_created"].includes(evt.type)) void load();
    },
  });

  // Tautan dari pesan WA (?tugas=…): gulir ke kartunya sekali setelah data pertama tiba
  useEffect(() => {
    if (!data || !focusTugas || scrolledRef.current) return;
    scrolledRef.current = true;
    requestAnimationFrame(() => document.getElementById(`tugas-${focusTugas}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [data, focusTugas]);

  if (!data) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-[#71717A]">
        {error ? (
          <>
            <AlertTriangle className="h-8 w-8 text-rose-500" />
            <span className="font-semibold">{error}</span>
          </>
        ) : (
          <Loader2 className="h-8 w-8 animate-spin" />
        )}
      </div>
    );
  }

  const aktif = data.tugasSaya.filter((t) => ["diminta", "diterima", "berjalan", "ditawarkan"].includes(t.saya.status));
  const lain = data.tugasSaya.filter((t) => !aktif.includes(t));
  const menunggu = data.laporanSaya.filter((r) => r.teknis === "belum" || r.kebutuhan === "belum").length;

  const openLapor = (t: TugasSaya | null) => {
    setPreset(t);
    setFormKey((k) => k + 1);
    setTab("lapor");
    window.scrollTo({ top: 0 });
  };

  const tabs: Array<{ id: Tab; label: string; icon: typeof ClipboardList; n?: number }> = [
    { id: "tugas", label: "Tugas", icon: ClipboardList, n: aktif.length || undefined },
    { id: "lapor", label: "Lapor", icon: Camera },
    { id: "laporan", label: "Laporan", icon: FileText, n: menunggu || undefined },
  ];

  return (
    <div className="mx-auto max-w-[640px] px-3 pb-10 pt-3 sm:px-4">
      <nav className="sticky top-[60px] z-[40] -mx-3 mb-3 bg-[#FAF9F7]/95 px-3 py-2 backdrop-blur sm:-mx-4 sm:px-4">
        <div className="grid grid-cols-3 gap-1 rounded-2xl border border-[#E6E4DF] bg-white p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => (t.id === "lapor" ? openLapor(null) : setTab(t.id))}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-sm font-extrabold transition ${
                tab === t.id ? "bg-[#2563EB] text-white" : "text-[#52525B]"
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
              {t.n !== undefined && <span className={`rounded-full px-1.5 text-xs tabular-nums ${tab === t.id ? "bg-white/25" : "bg-[#EAF1FE] text-[#1E3A8A]"}`}>{t.n}</span>}
            </button>
          ))}
        </div>
      </nav>

      {tab === "tugas" && (
        <div className="space-y-3">
          {aktif.length === 0 && data.tugasTerbuka.length === 0 && (
            <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#D4D0C8] text-[#71717A]">
              <Inbox className="h-7 w-7" />
              <span className="text-sm font-semibold">Belum ada tugas untuk Anda</span>
            </div>
          )}
          {aktif.map((t) => (
            <TugasSayaCard
              key={`${t.id}:${t.saya.status}`}
              t={t}
              lembar={t.lembarId ? data.lembar[t.lembarId] ?? null : null}
              focused={t.id === focusTugas}
              onChanged={() => void load()}
              onLapor={openLapor}
            />
          ))}

          {data.tugasTerbuka.length > 0 && (
            <>
              <h2 className="pt-2 text-sm font-extrabold uppercase tracking-wide text-[#71717A]">Tugas terbuka di wilayah Anda</h2>
              {data.tugasTerbuka.map((t) => (
                <TugasTerbukaCard key={t.id} t={t} focused={t.id === focusTugas} onChanged={() => void load()} />
              ))}
            </>
          )}

          {lain.length > 0 && (
            <>
              <h2 className="pt-2 text-sm font-extrabold uppercase tracking-wide text-[#71717A]">Riwayat</h2>
              {lain.map((t) => (
                <TugasSayaCard
                  key={`${t.id}:${t.saya.status}`}
                  t={t}
                  lembar={t.lembarId ? data.lembar[t.lembarId] ?? null : null}
                  focused={t.id === focusTugas}
                  onChanged={() => void load()}
                  onLapor={openLapor}
                />
              ))}
            </>
          )}
        </div>
      )}

      {tab === "lapor" && (
        <LaporForm
          key={formKey}
          portal={data}
          preset={preset}
          onSent={() => {
            void load();
            setTab("laporan");
          }}
        />
      )}

      {tab === "laporan" && (
        <div className="space-y-3">
          {data.laporanSaya.length === 0 ? (
            <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#D4D0C8] text-[#71717A]">
              <Inbox className="h-7 w-7" />
              <span className="text-sm font-semibold">Belum ada laporan</span>
            </div>
          ) : (
            data.laporanSaya.map((r) => <LaporanCard key={r.id} r={r} nowMs={nowMs} />)
          )}
        </div>
      )}
    </div>
  );
}
