"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Eye,
  Hand,
  HeartHandshake,
  MapPin,
  Plus,
  Search,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import { usePipelineStream } from "@/hooks/usePipelineStream";
import { subscribeCopilotUiEvent } from "@/lib/copilot/sandboxStore";
import { Lambang } from "@/components/admin/Lambang";
import { BrandIcon, WhatsAppIcon, type BrandIconName } from "@/components/ui/bits";
import TarsiusLoader from "@/components/ui/TarsiusLoader";
import { fmtDur } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import TugasDetailModal, { ACTIVE_PENUGASAN, AvatarStack, InitialAvatar } from "@/components/penugasan/TugasCard";
import PetugasDrawer, { type OfficerRecord } from "@/components/penugasan/PetugasDrawer";
import BuatTugasModal, { type Prefill } from "@/components/penugasan/BuatTugasModal";
import WaModal, { type WaMessage } from "@/components/penugasan/WaModal";
import { PENUGASAN_VISUAL, URGENCY_VISUAL } from "@/components/penugasan/visual";
import { callApi, type BoardPayload, type PenugasanView, type TugasView } from "@/components/penugasan/types";

type MainTab = "tugas" | "petugas" | "kebutuhan";
type OfficerFilter = "semua" | "bertugas" | "tersedia";

/** Kartu KPI ringkas: logo + label rapat di kiri, angka besar di kanan. */
function KpiSummaryCard({
  value,
  label,
  note,
  brandIcon,
}: {
  value: string | number;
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

interface CardPalette {
  card: string;
  chip: string;
  title: string;
  meta: string;
  divider: string;
  dotFill: string;
  dotTrack: string;
}

const CARD_PALETTE: Record<TugasView["status"], CardPalette> = {
  dibuka: {
    card: "bg-[#EAF3FA] border-[#C2DAF0] hover:border-[#2563A6]",
    chip: "bg-white border-[#D0E3F4] text-[#17365D]",
    title: "text-[#17365D]",
    meta: "text-[#3B5578]",
    divider: "border-[#D4E6F5]",
    dotFill: "#2563A6",
    dotTrack: "#C5DCF0",
  },
  berjalan: {
    card: "bg-[#E6F5EE] border-[#B2DFCB] hover:border-[#26966F]",
    chip: "bg-white border-[#C4E9D8] text-[#146348]",
    title: "text-[#104D38]",
    meta: "text-[#2E6652]",
    divider: "border-[#CBE9DC]",
    dotFill: "#26966F",
    dotTrack: "#B8E2D0",
  },
  selesai: {
    card: "bg-[#E5F4F4] border-[#B2DEDE] hover:border-[#168C8C]",
    chip: "bg-white border-[#C5E7E7] text-[#115E5E]",
    title: "text-[#124E54]",
    meta: "text-[#32676C]",
    divider: "border-[#C9E7E7]",
    dotFill: "#168C8C",
    dotTrack: "#B7DFDF",
  },
  ditutup: {
    card: "bg-[#EEF2F7] border-[#CBD5E1] hover:border-[#64748B]",
    chip: "bg-white border-[#DCE4EE] text-[#475569]",
    title: "text-[#334155]",
    meta: "text-[#64748B]",
    divider: "border-[#DCE4EE]",
    dotFill: "#64748B",
    dotTrack: "#CBD5E1",
  },
};

const PROGRESS_DOTS = 10;

/** Indikator kuota titik bulat (ala referensi Kanban, flat & solid 100%). */
function DottedQuotaProgress({
  terisi,
  kebutuhan,
  fillColor,
  trackColor,
  metaClass,
}: {
  terisi: number;
  kebutuhan: number;
  fillColor: string;
  trackColor: string;
  metaClass: string;
}) {
  const pct = kebutuhan > 0 ? Math.min(100, Math.round((terisi / kebutuhan) * 100)) : 0;
  const filled = terisi > 0 ? Math.max(1, Math.round((pct / 100) * PROGRESS_DOTS)) : 0;
  return (
    <div>
      <div className={`mb-1.5 flex items-center justify-between text-[11px] ${metaClass}`}>
        <span className="font-normal">Kuota petugas</span>
        <span className="font-semibold tabular-nums">
          {terisi}/{kebutuhan} ({pct}%)
        </span>
      </div>
      <div className="flex items-center gap-1.5" aria-label={`Terisi ${terisi} dari ${kebutuhan} petugas`}>
        {Array.from({ length: PROGRESS_DOTS }, (_, i) => (
          <span
            key={i}
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: i < filled ? fillColor : trackColor }}
          />
        ))}
      </div>
    </div>
  );
}

interface KanbanColumn {
  id: "dibuka" | "berjalan" | "arsip";
  label: string;
  caretColor: string;
  countClass: string;
  canQuickAdd?: boolean;
  items: TugasView[];
}

/** Papan Kanban 3 kolom: kolom putih bersih ala referensi, kartu solid 100% sesuai palet DESIGN.md. */
function KanbanTugasBoard({
  columns,
  nowMs,
  readOnly,
  onOpen,
  onQuickCreate,
}: {
  columns: KanbanColumn[];
  nowMs: number;
  readOnly: boolean;
  onOpen: (id: string) => void;
  onQuickCreate: () => void;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {columns.map((col) => (
        <div key={col.id} className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
          {/* Header Kolom 1 Baris Ringkas ala Referensi */}
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#F1F5F9] px-1 pb-2.5">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-0 w-0 border-y-[4px] border-l-[6px] border-y-transparent"
                style={{ borderLeftColor: col.caretColor }}
              />
              <h2 className="text-sm font-bold text-[#17365D]">{col.label}</h2>
              <span
                className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${col.countClass}`}
              >
                {col.items.length}
              </span>
            </div>

            {col.canQuickAdd && !readOnly && (
              <button
                type="button"
                onClick={onQuickCreate}
                title="Buat tugas baru"
                aria-label="Buat tugas baru"
                className="flex h-6 w-6 items-center justify-center rounded-md text-[#64748B] transition hover:bg-[#EAF3FA] hover:text-[#17365D]"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
          </div>

          {col.items.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F7F9FC] px-4 py-10 text-center text-xs font-normal text-[#64748B]">
              Belum ada tugas di tahap ini.
            </div>
          ) : (
            <div className="space-y-3">
              {col.items.map((t) => {
                const pal = CARD_PALETTE[t.status];
                const open = t.status === "dibuka" || t.status === "berjalan";
                const offers = open ? t.penugasan.filter((p) => p.status === "ditawarkan").length : 0;
                const activePeople = t.penugasan.filter((p) => ACTIVE_PENUGASAN.has(p.status) || p.status === "selesai");
                const waTotal = t.penugasan.reduce((s, p) => s + p.waCount, 0);
                const latestProgres =
                  t.status === "berjalan"
                    ? t.penugasan.find((p) => p.progres && p.progres.trim().length > 0) ?? null
                    : null;

                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onOpen(t.id)}
                    className={`flex w-full flex-col rounded-xl border-[1.5px] p-4 text-left transition ${pal.card}`}
                  >
                    {/* Baris Atas: Tag Putih + Waktu */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${pal.chip}`}>
                          {t.kategori}
                        </span>
                        {offers > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#FDE68A] bg-white px-2 py-0.5 text-[11px] font-medium text-[#B45309]">
                            <Hand className="h-3 w-3" />
                            {offers} tawaran
                          </span>
                        )}
                        {col.id === "arsip" && (
                          <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${pal.chip}`}>
                            {t.status === "selesai" ? "Selesai" : "Ditutup"}
                          </span>
                        )}
                        {t.peringatan && (
                          <span
                            title={t.peringatan}
                            className="inline-flex items-center gap-1 rounded-md border border-[#FDE68A] bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#B45309]"
                          >
                            <ShieldAlert className="h-3 w-3" />
                            Zona
                          </span>
                        )}
                      </div>
                      <span className={`shrink-0 pt-0.5 text-[11px] font-normal tabular-nums ${pal.meta}`}>
                        {fmtDur((nowMs - new Date(t.createdAt).getTime()) / 60_000)}
                      </span>
                    </div>

                    {/* Judul Tugas (Tanpa Paragraf Deskripsi Panjang) */}
                    <h3 className={`mt-2.5 text-[15px] font-bold leading-snug ${pal.title}`}>{t.judul}</h3>

                    {/* Lokasi + Lambang Daerah */}
                    <div className={`mt-2 flex items-center gap-1.5 text-xs font-medium ${pal.meta}`}>
                      <Lambang kode={t.kabCode} nama={t.kabName} size={20} />
                      <span className="truncate">
                        {t.kecName ? `${t.kecName}, ` : ""}
                        {shortKabName(t.kabName)}
                      </span>
                    </div>

                    {/* Cuplikan Progres Terbaru (Bila Ada pada Tugas Berjalan) */}
                    {latestProgres && (
                      <p className={`mt-2 truncate text-[11px] font-normal ${pal.meta}`}>
                        Progres: “{latestProgres.progres}”
                      </p>
                    )}

                    {/* Progress Kuota Titik Bulat */}
                    <div className="mt-3.5">
                      <DottedQuotaProgress
                        terisi={t.terisi}
                        kebutuhan={t.kebutuhan}
                        fillColor={pal.dotFill}
                        trackColor={pal.dotTrack}
                        metaClass={pal.meta}
                      />
                    </div>

                    {/* Footer Kartu: Avatar Petugas & Indikator Meta */}
                    <div className={`mt-3.5 flex items-center justify-between gap-2 border-t pt-2.5 ${pal.divider}`}>
                      <AvatarStack people={activePeople} />
                      <div className={`flex shrink-0 items-center gap-2.5 text-[11px] font-medium tabular-nums ${pal.meta}`}>
                        {waTotal > 0 && (
                          <span
                            title={`${waTotal} pesan arahan WhatsApp dikirim`}
                            className="inline-flex items-center gap-1"
                          >
                            <WhatsAppIcon className="h-3.5 w-3.5 text-[#25D366]" />
                            {waTotal}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export default function PenugasanBoard() {
  const [data, setData] = useState<BoardPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mainTab, setMainTab] = useState<MainTab>("tugas");
  const [query, setQuery] = useState("");
  const [kecFilter, setKecFilter] = useState("semua");
  const [officerQuery, setOfficerQuery] = useState("");
  const [officerFilter, setOfficerFilter] = useState<OfficerFilter>("semua");

  const [detailId, setDetailId] = useState<string | null>(null);
  const [selectedOfficerId, setSelectedOfficerId] = useState<string | null>(null);
  const [creating, setCreating] = useState<Prefill | null>(null);
  const [waMsg, setWaMsg] = useState<{ name: string; msg: WaMessage } | null>(null);
  const [hideProvBanner, setHideProvBanner] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const loadingRef = useRef(false);

  const load = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    const r = await callApi<BoardPayload>("/api/tugas");
    loadingRef.current = false;
    if (r.ok) {
      setData(r.data);
      setNowMs(Date.now());
      setError(null);
    } else setError(r.data.error || "Gagal memuat data penugasan.");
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
      if (evt.type === "penugasan:refresh") {
        void load();
      } else if (evt.type === "penugasan:open-tugas") {
        setMainTab("tugas");
        setDetailId(evt.tugasId);
      } else if (evt.type === "penugasan:open-wa") {
        setWaMsg({ name: evt.relawanName, msg: evt.msg });
      } else if (evt.type === "penugasan:close-modals") {
        setDetailId(null);
        setCreating(null);
        setWaMsg(null);
        setSelectedOfficerId(null);
      }
    });
  }, [load]);

  const kecOptions = useMemo(() => {
    if (!data) return [];
    const map = new Map<string, string>();
    for (const t of data.tugas) {
      if (t.kecCode && t.kecName) map.set(t.kecCode, `${t.kecName} (${shortKabName(t.kabName)})`);
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], "id"));
  }, [data]);

  const kabNameMap = useMemo(() => {
    const m = new Map<string, string>();
    if (!data) return m;
    for (const k of data.kecamatan) m.set(k.kabCode, shortKabName(k.kabName));
    for (const t of data.tugas) m.set(t.kabCode, shortKabName(t.kabName));
    return m;
  }, [data]);

  const officers: OfficerRecord[] = useMemo(() => {
    if (!data) return [];
    const aktifTugas = data.tugas.filter((t) => t.status === "dibuka" || t.status === "berjalan");
    const rank: Record<string, number> = { berjalan: 0, diterima: 1, diminta: 2, ditawarkan: 3 };

    return data.relawan.map((r) => {
      const assignments: OfficerRecord["assignments"] = [];
      for (const t of aktifTugas) {
        for (const p of t.penugasan) {
          if (p.relawanId === r.id && ["berjalan", "diterima", "diminta", "ditawarkan"].includes(p.status)) {
            assignments.push({ tugas: t, penugasan: p });
          }
        }
      }
      assignments.sort((a, b) => (rank[a.penugasan.status] ?? 9) - (rank[b.penugasan.status] ?? 9));
      const kabLabels = (
        r.kabNames && r.kabNames.length > 0 ? r.kabNames.map(shortKabName) : r.kabCodes.map((c) => kabNameMap.get(c) ?? c)
      ).filter((v, i, arr) => arr.indexOf(v) === i);
      return { ...r, kabLabels, assignments, primary: assignments[0] ?? null };
    });
  }, [data, kabNameMap]);

  const filteredOfficers = useMemo(() => {
    const q = officerQuery.trim().toLowerCase();
    return officers.filter((o) => {
      if (officerFilter === "bertugas" && !o.primary) return false;
      if (officerFilter === "tersedia" && o.primary) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.institution.toLowerCase().includes(q) ||
        o.kabLabels.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [officers, officerQuery, officerFilter]);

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
              "Menyiapkan papan penugasan relawan...",
              "Memuat daftar petugas lapangan dan wilayah kerja...",
              "Menyinkronkan kebutuhan terverifikasi...",
            ]}
          />
        )}
      </div>
    );
  }

  const readOnly = Boolean(data.readOnly);
  const aktif = data.tugas.filter((t) => t.status === "dibuka" || t.status === "berjalan");
  const tawaran = aktif.reduce((n, t) => n + t.penugasan.filter((p) => p.status === "ditawarkan").length, 0);
  const bertugas = aktif.reduce((n, t) => n + t.penugasan.filter((p) => p.status === "berjalan" || p.status === "diterima").length, 0);
  const tanpaTugas = data.kebutuhan.filter((k) => !k.tugasId);

  const qLower = query.trim().toLowerCase();
  const filteredTugas = data.tugas.filter((t) => {
    if (kecFilter !== "semua" && t.kecCode !== kecFilter) return false;
    if (!qLower) return true;
    return (
      t.judul.toLowerCase().includes(qLower) ||
      (t.kecName ?? "").toLowerCase().includes(qLower) ||
      t.kategori.toLowerCase().includes(qLower)
    );
  });

  const kanbanColumns: KanbanColumn[] = [
    {
      id: "dibuka",
      label: "Dibuka",
      caretColor: "#2563A6",
      countClass: "bg-[#EAF3FA] text-[#17365D]",
      canQuickAdd: true,
      items: filteredTugas.filter((t) => t.status === "dibuka"),
    },
    {
      id: "berjalan",
      label: "Berjalan",
      caretColor: "#26966F",
      countClass: "bg-[#E6F5EE] text-[#146348]",
      items: filteredTugas.filter((t) => t.status === "berjalan"),
    },
    {
      id: "arsip",
      label: "Selesai & Ditutup",
      caretColor: "#168C8C",
      countClass: "bg-[#E5F4F4] text-[#124E54]",
      items: filteredTugas.filter((t) => t.status === "selesai" || t.status === "ditutup"),
    },
  ];

  const activeDetail = detailId ? data.tugas.find((t) => t.id === detailId) ?? null : null;
  const selectedOfficer = selectedOfficerId ? officers.find((o) => o.id === selectedOfficerId) ?? null : null;
  const hasFilter = query.trim().length > 0 || kecFilter !== "semua";

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6">
      {/* Notifikasi Mode Pantau Khusus Pemda Provinsi (ala Gambar 2, flat) */}
      {readOnly && !hideProvBanner && (
        <div className="flex items-center gap-3.5 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2563A6] text-white">
            <Eye className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-[#17365D]">
              Mode Pantau Provinsi ({data.userName || "BPBD Provinsi"})
            </div>
            <p className="mt-0.5 text-xs font-normal leading-relaxed text-[#64748B]">
              Anda melihat penugasan seluruh kabupaten/kota. Pembuatan tugas dan pengelolaan petugas dilakukan oleh BPBD Kab/Kota.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setHideProvBanner(true)}
            aria-label="Tutup pemberitahuan"
            className="shrink-0 rounded-lg p-1.5 text-[#94A3B8] transition hover:bg-[#F7F9FC] hover:text-[#17365D]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Baris Atas: 4 Kartu KPI (Logo & Label Kiri, Angka Besar Kanan) */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <KpiSummaryCard
          value={tanpaTugas.length}
          label="Kebutuhan Menunggu"
          note="Laporan belum bertugas"
          brandIcon="dokumen"
        />
        <KpiSummaryCard
          value={aktif.length}
          label="Tugas Aktif"
          note="Terbuka dan berjalan"
          brandIcon="target"
        />
        <KpiSummaryCard
          value={tawaran}
          label="Tawaran Masuk"
          note="Menunggu persetujuan"
          brandIcon="ide"
        />
        <KpiSummaryCard
          value={bertugas}
          label="Petugas Aktif"
          note="Siap atau di lapangan"
          brandIcon="petugas"
        />
      </div>

      {/* 3 Tab Penuh Lebar + Tombol Buat Tugas Menonjol */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E2E8F0]">
        <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Menu penugasan">
          {(
            [
              { id: "tugas", label: "Tugas", icon: ClipboardList, count: data.tugas.length, urgent: false },
              { id: "petugas", label: "Petugas", icon: Users, count: data.relawan.length, urgent: false },
              { id: "kebutuhan", label: "Kebutuhan Lapangan", icon: HeartHandshake, count: tanpaTugas.length || undefined, urgent: tanpaTugas.length > 0 },
            ] as const
          ).map((t) => {
            const active = mainTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setMainTab(t.id)}
                className={`flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-3 text-sm transition ${
                  active ? "border-[#17365D] font-semibold text-[#17365D]" : "border-transparent font-medium text-[#64748B] hover:text-[#17365D]"
                }`}
              >
                <t.icon className="h-4 w-4 shrink-0" />
                <span>{t.label}</span>
                {t.count !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${
                      t.urgent ? "bg-[#FEE2E2] text-[#DC3F3F]" : "bg-[#EAF3FA] text-[#17365D]"
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {!readOnly && (
          <div className="pb-2">
            <button
              type="button"
              data-tour="penugasan-buat-tugas"
              onClick={() => setCreating({})}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563A6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#17365D]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              Buat tugas
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: PAPAN KANBAN TUGAS */}
      {mainTab === "tugas" && (
        <section data-tour="penugasan-kanban" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[230px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari judul tugas atau kategori..."
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white py-1.5 pl-8 pr-7 text-xs font-normal text-[#334155] placeholder-[#64748B] outline-none focus:border-[#2563A6]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Hapus pencarian"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#17365D]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {kecOptions.length > 0 && (
                <select
                  value={kecFilter}
                  onChange={(e) => setKecFilter(e.target.value)}
                  aria-label="Filter kecamatan"
                  className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-normal text-[#334155] outline-none focus:border-[#2563A6]"
                >
                  <option value="semua">Semua kecamatan</option>
                  {kecOptions.map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              )}

              {hasFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setKecFilter("semua");
                  }}
                  className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:border-[#17365D] hover:text-[#17365D]"
                >
                  Reset
                </button>
              )}
            </div>

            <span className="text-xs font-normal text-[#64748B]">
              Menampilkan <strong className="font-semibold tabular-nums text-[#17365D]">{filteredTugas.length}</strong> tugas (klik kartu untuk rincian)
            </span>
          </div>

          <KanbanTugasBoard
            columns={kanbanColumns}
            nowMs={nowMs}
            readOnly={readOnly}
            onOpen={(id) => setDetailId(id)}
            onQuickCreate={() => setCreating({})}
          />
        </section>
      )}

      {/* TAB 2: PETUGAS (Tabel Lengkap + Panel Profil) */}
      {mainTab === "petugas" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 text-xs">
              {(
                [
                  { id: "semua", label: `Semua (${officers.length})` },
                  { id: "bertugas", label: `Bertugas (${officers.filter((o) => o.primary).length})` },
                  { id: "tersedia", label: `Tersedia (${officers.filter((o) => !o.primary).length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOfficerFilter(f.id)}
                  className={`rounded-md px-3 py-1.5 font-medium transition ${
                    officerFilter === f.id ? "bg-[#17365D] text-white" : "text-[#64748B] hover:text-[#17365D]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={officerQuery}
                onChange={(e) => setOfficerQuery(e.target.value)}
                placeholder="Cari nama petugas, organisasi, atau wilayah..."
                className="w-full rounded-lg border border-[#E2E8F0] bg-white py-1.5 pl-8 pr-7 text-xs font-normal text-[#334155] placeholder-[#64748B] outline-none focus:border-[#2563A6]"
              />
              {officerQuery && (
                <button
                  type="button"
                  onClick={() => setOfficerQuery("")}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#17365D]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {filteredOfficers.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F7F9FC] text-[#64748B]">
              <BrandIcon name="petugas" size={44} />
              <span className="text-sm font-normal">Tidak ada petugas yang cocok dengan pencarian ini.</span>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F7F9FC] text-xs font-medium text-[#64748B]">
                    <th className="px-4 py-3">Petugas</th>
                    <th className="px-3 py-3">Organisasi</th>
                    <th className="px-3 py-3">Wilayah Kerja</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Tugas Saat Ini</th>
                    <th className="px-4 py-3 text-right">WhatsApp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredOfficers.map((o) => {
                    const pv = o.primary ? PENUGASAN_VISUAL[o.primary.penugasan.status] : null;
                    const PvIcon = pv?.icon;
                    return (
                      <tr
                        key={o.id}
                        onClick={() => setSelectedOfficerId(o.id)}
                        className="cursor-pointer transition hover:bg-[#F7F9FC]"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <InitialAvatar name={o.name} size="sm" />
                            <span className="font-medium text-[#17365D]">{o.name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-xs font-normal text-[#334155]">
                          {o.institution.replace(/\s*\(simulasi\)/i, "")}
                        </td>
                        <td className="px-3 py-3 text-xs font-normal text-[#64748B]">
                          {o.kabLabels.length > 2
                            ? `${o.kabLabels.slice(0, 2).join(", ")} +${o.kabLabels.length - 2}`
                            : o.kabLabels.join(", ")}
                        </td>
                        <td className="px-3 py-3">
                          {pv && PvIcon ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium"
                              style={{ backgroundColor: pv.soft, color: pv.color }}
                            >
                              <PvIcon className="h-3 w-3" />
                              {pv.label}
                            </span>
                          ) : (
                            <span className="inline-block rounded-full bg-[#F7F9FC] px-2.5 py-0.5 text-xs font-medium text-[#64748B]">
                              Tersedia
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-xs font-normal text-[#334155]">
                          {o.primary ? (
                            <div className="flex items-center gap-1.5">
                              <MapPin className="h-3 w-3 shrink-0 text-[#2563A6]" />
                              <span className="max-w-[220px] truncate">
                                {o.primary.tugas.kecName ? `${o.primary.tugas.kecName}, ` : ""}
                                {o.primary.tugas.judul}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[#94A3B8]">–</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span
                            title={o.hasWa ? "WhatsApp terdaftar" : "Pilih kontak manual di WhatsApp"}
                            className={`inline-flex justify-end ${o.hasWa ? "text-[#25D366]" : "text-[#CBD5E1]"}`}
                          >
                            <WhatsAppIcon className="h-4 w-4" />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: KEBUTUHAN LAPANGAN (Tabel Penuh Lebar) */}
      {mainTab === "kebutuhan" && (
        <section>
          {data.kebutuhan.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F7F9FC] text-[#64748B]">
              <BrandIcon name="dokumen" size={44} />
              <span className="text-sm font-normal">Belum ada kebutuhan terverifikasi dari lapangan.</span>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F7F9FC] text-xs font-medium text-[#64748B]">
                    <th className="px-4 py-3">Lokasi</th>
                    <th className="px-3 py-3">Urgensi</th>
                    <th className="px-3 py-3">Ringkasan &amp; Kebutuhan</th>
                    <th className="px-3 py-3 text-right">Waktu</th>
                    <th className="px-4 py-3 text-right">Tindak Lanjut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {data.kebutuhan.map((k) => {
                    const u = URGENCY_VISUAL[k.urgency];
                    const urgBg = k.urgency === "tinggi" ? "#FEF2F2" : k.urgency === "sedang" ? "#FFFBEB" : "#EAF3FA";
                    return (
                      <tr key={k.id} className="hover:bg-[#F7F9FC]/60">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <Lambang kode={k.kabCode} nama={k.kabName} size={26} />
                            <div>
                              <div className="font-semibold text-[#17365D]">{k.kecName}</div>
                              <div className="text-xs font-normal text-[#64748B]">{shortKabName(k.kabName)}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span className="rounded-md px-2 py-0.5 text-xs font-medium" style={{ backgroundColor: urgBg, color: u.color }}>
                            {u.label}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <p className="max-w-md text-xs font-normal leading-relaxed text-[#334155]">{k.summary}</p>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {k.needs.map((n) => (
                              <span key={n} className="rounded-md border border-[#E2E8F0] bg-[#F7F9FC] px-2 py-0.5 text-[11px] font-normal text-[#334155]">
                                {n}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right text-xs font-normal tabular-nums text-[#64748B]">
                          {fmtDur((nowMs - new Date(k.createdAt).getTime()) / 60_000)} lalu
                        </td>
                        <td className="px-4 py-3 text-right">
                          {k.tugasId ? (
                            <button
                              type="button"
                              onClick={() => setDetailId(k.tugasId)}
                              className="inline-flex items-center gap-1 rounded-md bg-[#ECFDF5] px-2.5 py-1 text-xs font-medium text-[#15803D] hover:bg-[#DCFCE7]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Lihat tugas
                            </button>
                          ) : readOnly ? (
                            <span className="text-xs font-normal text-[#64748B]">Menunggu BPBD Kab/Kota</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setCreating({ kebutuhan: k })}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#2563A6] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#17365D]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Jadikan tugas
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeDetail && (
        <TugasDetailModal
          t={activeDetail}
          relawan={data.relawan}
          nowMs={nowMs}
          readOnly={readOnly}
          onClose={() => setDetailId(null)}
          onChanged={() => void load()}
          onWa={(p: PenugasanView, msg) => setWaMsg({ name: p.relawanName, msg })}
        />
      )}

      {selectedOfficer && (
        <PetugasDrawer
          officer={selectedOfficer}
          openTasks={aktif}
          readOnly={readOnly}
          onClose={() => setSelectedOfficerId(null)}
          onChanged={() => void load()}
          onOpenTugas={(tid) => setDetailId(tid)}
          onWa={(p: PenugasanView, msg) => setWaMsg({ name: p.relawanName, msg })}
        />
      )}

      {creating && !readOnly && (
        <BuatTugasModal
          board={data}
          prefill={creating}
          onClose={() => setCreating(null)}
          onCreated={() => {
            setCreating(null);
            setMainTab("tugas");
            void load();
          }}
        />
      )}

      {waMsg && <WaModal msg={waMsg.msg} relawanName={waMsg.name} onClose={() => setWaMsg(null)} />}
    </div>
  );
}
