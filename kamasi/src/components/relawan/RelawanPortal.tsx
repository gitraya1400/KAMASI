"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  ClipboardList,
  FileText,
  Landmark,
  Mountain,
  Plus,
} from "lucide-react";
import { usePipelineStream } from "@/hooks/usePipelineStream";
import { subscribeCopilotUiEvent } from "@/lib/copilot/sandboxStore";
import { Lambang } from "@/components/admin/Lambang";
import { BrandIcon, HAZARD_BRAND_ICON, type BrandIconName } from "@/components/ui/bits";
import TarsiusLoader from "@/components/ui/TarsiusLoader";
import { HAZARD_VISUAL, fmtDur } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import { URGENCY_VISUAL, VERIF_VISUAL } from "@/components/penugasan/visual";
import { callApi, type LaporanSaya, type PortalPayload, type TugasSaya } from "@/components/penugasan/types";
import { TugasSayaCard, TugasTerbukaCard } from "@/components/relawan/TugasSayaCard";
import LaporForm from "@/components/relawan/LaporForm";

type Tab = "tugas" | "lapor" | "laporan";
type LaporanFilter = "semua" | "menunggu" | "selesai";

/** Kartu KPI ringkas selaras dengan /penugasan (logo + label kiri, angka besar kanan). */
function KpiSummaryCard({
  value,
  label,
  note,
  brandIcon,
}: {
  value: number;
  label: string;
  note: string;
  brandIcon: BrandIconName;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-4">
      <div className="flex min-w-0 items-center gap-3">
        <BrandIcon name={brandIcon} size={40} />
        <div className="min-w-0">
          <div className="text-xs font-bold uppercase tracking-wide text-[#17365D]">{label}</div>
          <div className="mt-0.5 text-[11px] font-normal leading-snug text-[#64748B]">{note}</div>
        </div>
      </div>
      <div className="shrink-0 pl-1 text-4xl font-bold leading-none tabular-nums text-[#17365D]">{value}</div>
    </div>
  );
}

function LaneRow({ icon: Icon, label, status }: { icon: typeof Mountain; label: string; status: string }) {
  const v = VERIF_VISUAL[status] ?? VERIF_VISUAL.belum;
  const StatusIcon = v.icon;
  return (
    <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-1.5">
      <Icon className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
      <span className="text-xs font-normal text-[#334155]">{label}</span>
      <span
        className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
        style={{ backgroundColor: v.soft, color: v.color }}
      >
        <StatusIcon className="h-3 w-3" />
        {v.label}
      </span>
    </div>
  );
}

function LaporanCard({ r, nowMs }: { r: LaporanSaya; nowMs: number }) {
  const hz = HAZARD_VISUAL[r.hazard] ?? HAZARD_VISUAL.VOLCANO;
  const u = URGENCY_VISUAL[r.urgency];
  const urgBg = r.urgency === "tinggi" ? "#FEF2F2" : r.urgency === "sedang" ? "#FFFBEB" : "#EAF3FA";
  const urgBorder = r.urgency === "tinggi" ? "#FECACA" : r.urgency === "sedang" ? "#FDE68A" : "#BFDBFE";

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-4">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-1">
            {r.kabCode ? (
              <Lambang kode={r.kabCode} nama={r.kabName} size={28} />
            ) : (
              <BrandIcon name={HAZARD_BRAND_ICON[r.hazard] ?? "gunungApi"} size={26} />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-[#17365D]">{r.kecName}</h3>
            <p className="truncate text-xs font-normal text-[#64748B]">
              {shortKabName(r.kabName)}, {fmtDur((nowMs - new Date(r.createdAt).getTime()) / 60_000)} lalu
            </p>
          </div>
        </div>
        <span
          className="shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium"
          style={{ backgroundColor: urgBg, color: u.color, borderColor: urgBorder }}
        >
          {u.label}
        </span>
      </div>

      <div className="mt-3 flex items-start gap-3 rounded-xl border border-[#F1F5F9] bg-[#F7F9FC] p-3">
        <p className="flex-1 text-sm font-normal leading-relaxed text-[#334155]">{r.summary}</p>
        {r.hasPhoto && (
          <a href={`/api/laporan/${r.id}/foto`} target="_blank" rel="noopener noreferrer" className="shrink-0" title="Buka foto laporan">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/laporan/${r.id}/foto`} alt="Foto laporan" className="h-16 w-16 rounded-lg border border-[#E2E8F0] object-cover" loading="lazy" />
          </a>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2 py-0.5 text-xs font-medium text-[#17365D]">
          <BrandIcon name={HAZARD_BRAND_ICON[r.hazard] ?? "gunungApi"} size={16} />
          {hz.label}
        </span>
        {r.needs.map((n) => (
          <span key={n} className="rounded-md border border-[#E2E8F0] bg-white px-2 py-0.5 text-xs font-normal text-[#334155]">
            {n}
          </span>
        ))}
      </div>

      <div className="mt-auto space-y-1.5 pt-3">
        <LaneRow icon={Mountain} label="Pemeriksaan Teknis (ESDM)" status={r.teknis} />
        <LaneRow icon={Landmark} label="Pemeriksaan Kebutuhan (Pemda)" status={r.kebutuhan} />
        {r.catatan && <p className="px-1 pt-0.5 text-xs font-normal italic text-[#64748B]">*{r.catatan}</p>}
      </div>
    </article>
  );
}

/** Panel Samping Panduan & Ringkasan Relawan (ala Referensi Gambar 1, datar sesuai DESIGN.md). */
function RelawanGuideAside({ data }: { data: PortalPayload }) {
  const kabLabel =
    data.user?.kabNames && data.user.kabNames.length > 0
      ? data.user.kabNames.map(shortKabName).join(", ")
      : `${data.kecamatan.length} kecamatan`;

  const steps: Array<{ icon: BrandIconName; title: string; desc: string }> = [
    {
      icon: "clipboard",
      title: "1. Terima & Mulai Tugas",
      desc: "Konfirmasi penugasan dari Pemda sebelum berangkat ke titik lokasi.",
    },
    {
      icon: "shieldGunung",
      title: "2. Patuhi Batas Zona KRB",
      desc: "Periksa larangan dan imbauan resmi PVMBG yang tertera pada kartu tugas.",
    },
    {
      icon: "kamera",
      title: "3. Laporkan Kondisi & Kebutuhan",
      desc: "Kirim foto dan kebutuhan warga agar ESDM dan Pemda segera menindaklanjuti.",
    },
  ];

  return (
    <aside className="space-y-4 lg:sticky lg:top-[76px]">
      {data.user && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center gap-3">
            <BrandIcon name="petugas" size={38} />
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-[#17365D]">{data.user.name}</div>
              <div className="truncate text-xs font-normal text-[#64748B]">
                {data.user.institution.replace(/\s*\(simulasi\)/i, "")}
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-start gap-2 border-t border-[#F1F5F9] pt-2.5 text-xs font-normal text-[#64748B]">
            <BrandIcon name="pinLokasi" size={20} className="mt-0.5" />
            <span>Wilayah kerja: {kabLabel}</span>
          </div>
        </div>
      )}

      <div className="space-y-2.5 rounded-2xl border border-[#C2DAF0] bg-[#EAF3FA] p-4">
        <div className="text-xs font-bold uppercase tracking-wide text-[#17365D]">Alur Kerja Lapangan</div>
        <div className="space-y-2">
          {steps.map((s) => (
            <div key={s.title} className="flex items-center gap-3 rounded-xl bg-[#2563A6] p-3 text-white">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white p-1.5">
                <BrandIcon name={s.icon} size={32} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold leading-snug">{s.title}</div>
                <p className="mt-0.5 text-[11px] font-normal leading-relaxed text-white/85">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}

export default function RelawanPortal({ focusTugas }: { focusTugas: string | null }) {
  const [data, setData] = useState<PortalPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("tugas");
  const [laporanFilter, setLaporanFilter] = useState<LaporanFilter>("semua");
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
    } else setError(r.data.error || "Gagal memuat portal relawan.");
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

  useEffect(() => {
    return subscribeCopilotUiEvent((evt) => {
      if (evt.type === "relawan:refresh") {
        void load();
      } else if (evt.type === "relawan:set-tab") {
        setTab(evt.tab);
      }
    });
  }, [load]);

  useEffect(() => {
    if (!data || !focusTugas || scrolledRef.current) return;
    scrolledRef.current = true;
    requestAnimationFrame(() => document.getElementById(`tugas-${focusTugas}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [data, focusTugas]);

  const filteredLaporan = useMemo(() => {
    if (!data) return [];
    return data.laporanSaya.filter((r) => {
      const pending = r.teknis === "belum" || r.kebutuhan === "belum";
      if (laporanFilter === "menunggu") return pending;
      if (laporanFilter === "selesai") return !pending;
      return true;
    });
  }, [data, laporanFilter]);

  if (!data) {
    return (
      <div className="flex min-h-[calc(100vh-58px)] flex-col items-center justify-center gap-3 bg-[#F7F9FC] text-[#64748B]">
        {error ? (
          <>
            <AlertCircle className="h-7 w-7 text-[#DC3F3F]" />
            <span className="text-sm font-medium text-[#334155]">{error}</span>
          </>
        ) : (
          <TarsiusLoader
            stages={[
              "Menyiapkan portal tugas relawan...",
              "Memuat penugasan aktif di wilayah kerja Anda...",
              "Menyinkronkan riwayat laporan lapangan...",
            ]}
          />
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

  const tabs: Array<{ id: Tab; label: string; icon: typeof ClipboardList; n?: number; urgent?: boolean }> = [
    { id: "tugas", label: "Tugas Saya", icon: ClipboardList, n: aktif.length || undefined },
    { id: "lapor", label: "Lapor Kondisi", icon: Camera },
    { id: "laporan", label: "Riwayat Laporan", icon: FileText, n: menunggu || undefined, urgent: menunggu > 0 },
  ];

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6">
      {/* Baris Atas: 3 Kartu KPI Ringkas (Selaras dengan /penugasan) */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <KpiSummaryCard
          value={aktif.length}
          label="Tugas Aktif"
          note="Penugasan yang perlu dijalankan"
          brandIcon="target"
        />
        <KpiSummaryCard
          value={data.tugasTerbuka.length}
          label="Tugas Terbuka"
          note="Kebutuhan tim di wilayah Anda"
          brandIcon="ide"
        />
        <KpiSummaryCard
          value={data.laporanSaya.length}
          label="Laporan Saya"
          note={menunggu > 0 ? `${menunggu} menunggu pemeriksaan` : "Semua sudah diperiksa"}
          brandIcon="dokumen"
        />
      </div>

      {/* Underline Tab Penuh Lebar + Tombol Aksi Utama */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E2E8F0]">
        <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Menu relawan">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-tour={t.id === "lapor" ? "relawan-lapor-tab" : undefined}
                onClick={() => (t.id === "lapor" ? openLapor(null) : setTab(t.id))}
                className={`flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-3 text-sm transition ${
                  active ? "border-[#17365D] font-semibold text-[#17365D]" : "border-transparent font-medium text-[#64748B] hover:text-[#17365D]"
                }`}
              >
                <t.icon className="h-4 w-4 shrink-0" />
                <span>{t.label}</span>
                {t.n !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${
                      t.urgent ? "bg-[#FEE2E2] text-[#DC3F3F]" : "bg-[#EAF3FA] text-[#17365D]"
                    }`}
                  >
                    {t.n}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {tab !== "lapor" && (
          <div className="pb-2">
            <button
              type="button"
              data-tour="relawan-lapor-btn"
              onClick={() => openLapor(null)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563A6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#17365D]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              Lapor kondisi
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: TUGAS SAYA & TUGAS TERBUKA (2 Kolom Desktop ala Referensi 1) */}
      {tab === "tugas" && (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
          <div data-tour="relawan-tugas-list" className="space-y-4">
            {aktif.length === 0 && data.tugasTerbuka.length === 0 && (
              <div className="flex h-48 flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F7F9FC] text-[#64748B]">
                <BrandIcon name="target" size={44} />
                <span className="text-sm font-normal">Belum ada tugas untuk Anda saat ini.</span>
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
              <div className="space-y-3 pt-2">
                <h2 className="text-xs font-bold uppercase tracking-wide text-[#17365D]">Tugas Terbuka di Wilayah Anda</h2>
                {data.tugasTerbuka.map((t) => (
                  <TugasTerbukaCard key={t.id} t={t} focused={t.id === focusTugas} onChanged={() => void load()} />
                ))}
              </div>
            )}

            {lain.length > 0 && (
              <div className="space-y-3 pt-2">
                <h2 className="text-xs font-bold uppercase tracking-wide text-[#64748B]">Riwayat Tugas</h2>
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
              </div>
            )}
          </div>

          <RelawanGuideAside data={data} />
        </div>
      )}

      {/* TAB 2: FORM LAPOR KONDISI (2 Kolom Desktop: Form ala Referensi 2 + Panduan ala Referensi 1) */}
      {tab === "lapor" && (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
          <LaporForm
            key={formKey}
            portal={data}
            preset={preset}
            onSent={() => {
              void load();
              setTab("laporan");
            }}
          />
          <RelawanGuideAside data={data} />
        </div>
      )}

      {/* TAB 3: RIWAYAT LAPORAN SAYA (Grid Penuh + Filter Status) */}
      {tab === "laporan" && (
        <section className="space-y-4">
          {data.laporanSaya.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 text-xs">
                {(
                  [
                    { id: "semua", label: `Semua (${data.laporanSaya.length})` },
                    { id: "menunggu", label: `Menunggu (${menunggu})` },
                    { id: "selesai", label: `Sudah diperiksa (${data.laporanSaya.length - menunggu})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setLaporanFilter(f.id)}
                    className={`rounded-md px-3 py-1.5 font-medium transition ${
                      laporanFilter === f.id ? "bg-[#17365D] text-white" : "text-[#64748B] hover:text-[#17365D]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredLaporan.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F7F9FC] text-[#64748B]">
              <BrandIcon name="dokumen" size={44} />
              <span className="text-sm font-normal">
                {data.laporanSaya.length === 0
                  ? "Belum ada laporan yang dikirim."
                  : "Tidak ada laporan pada filter ini."}
              </span>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredLaporan.map((r) => (
                <LaporanCard key={r.id} r={r} nowMs={nowMs} />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
