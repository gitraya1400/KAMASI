"use client";

import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { useReducedMotion } from "framer-motion";
import {
  Activity,
  Archive,
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock,
  FileText,
  Fingerprint,
  HardDrive,
  LayoutDashboard,
  Loader2,
  Map as MapIcon,
  MapPinned,
  PauseCircle,
  ScrollText,
  Database,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import type { PipelineTelemetry } from "@/lib/pipeline/geoBatch";
import { BrandIcon, type BrandIconName } from "@/components/ui/bits";
import { IlustrasiDatabase } from "@/components/admin/ilustrasi";
import { GagalMuat } from "@/components/admin/KeadaanMaskot";
import { Maskot } from "@/components/ui/Maskot";
import { Lencana, type Nada } from "@/components/admin/formAdmin";

/* ------------------------------------------------------------------ */
/*  Definisi sumber, keluaran, dan label                               */
/* ------------------------------------------------------------------ */

type Sumber = {
  id: string;
  nama: string;
  ikon?: LucideIcon;
  brandIcon?: BrandIconName;
  tiap: string;
  durasi: number;
  lokal?: boolean;
};

/* Interval mengikuti penjadwal di lib/pipeline/jobs.ts; titik bergerak lebih cepat untuk sumber yang lebih sering diambil */
const SUMBER: Sumber[] = [
  { id: "cap_poll", nama: "Peringatan resmi CAP", brandIcon: "shieldGunung", tiap: "Diambil tiap 1 menit", durasi: 0.9 },
  { id: "ingest_latest", nama: "Letusan, gempa, gerakan tanah", ikon: Activity, tiap: "Diambil tiap 5 menit", durasi: 1.3 },
  { id: "ingest_status", nama: "Status gunung api", brandIcon: "gunungApi", tiap: "Diambil tiap 15 menit", durasi: 1.8 },
  { id: "ingest_var_ref", nama: "Laporan aktivitas dan rilis pers", ikon: ScrollText, tiap: "Diambil tiap 1 jam", durasi: 2.4 },
  { id: "gazetir", nama: "Batas wilayah BPS", ikon: MapPinned, tiap: "Dimuat sekali saat pemasangan", durasi: 0, lokal: true },
];

const KELUARAN: Array<{ nama: string; ikon: LucideIcon }> = [
  { nama: "Lembar peringatan", ikon: FileText },
  { nama: "Peta paparan", ikon: MapIcon },
  { nama: "Dasbor waktu", ikon: LayoutDashboard },
];

const ISI: Array<[string, string]> = [
  ["volcanoes", "Gunung api"],
  ["volcano_status_history", "Riwayat status"],
  ["var_reports", "Laporan aktivitas"],
  ["vens", "Kejadian letusan"],
  ["vonas", "VONA penerbangan"],
  ["press_releases", "Rilis pers"],
  ["quake_studies", "Kajian gempa"],
  ["ground_movements", "Gerakan tanah"],
  ["visuals", "Foto visual"],
  ["helicorders", "Seismogram"],
  ["admin_areas", "Wilayah BPS"],
  ["wilayah_paparan", "Paparan kecamatan"],
  ["zone_samples", "Titik sampel zona"],
  ["mylocation_cache", "Cek lokasi tersimpan"],
];

const NAMA_ENDPOINT: Array<[string, string]> = [
  ["volcano/ven", "Kejadian letusan"],
  ["volcano/vona", "VONA penerbangan"],
  ["earthquake-tsunami", "Gempa dan tsunami"],
  ["ground-movement", "Gerakan tanah"],
  ["volcano/list", "Daftar gunung api"],
  ["rektek", "Rekomendasi teknis"],
  ["statistics", "Statistik kebencanaan"],
  ["volcano/var", "Laporan aktivitas"],
  ["press-release", "Rilis pers"],
  ["volcano/visual", "Foto visual"],
  ["helicorder", "Seismogram"],
  ["cap", "Peringatan resmi CAP"],
];
const namaEndpoint = (e: string) => NAMA_ENDPOINT.find(([k]) => e.includes(k))?.[1] ?? "Data MAGMA";

/* ------------------------------------------------------------------ */
/*  Kondisi tiap pipa                                                  */
/* ------------------------------------------------------------------ */

type Kondisi = "lancar" | "gagal" | "simpanan" | "belum" | "lokal" | "dijeda";

const KONDISI: Record<Kondisi, { label: string; nada: Nada; ikon: LucideIcon; warna: string; latar: string; putus?: boolean }> = {
  lancar: { label: "Lancar", nada: "aman", ikon: CircleCheck, warna: "#2563A6", latar: "#2563A626" },
  gagal: { label: "Gagal", nada: "bahaya", ikon: CircleX, warna: "#DC3F3F", latar: "#DC3F3F1F", putus: true },
  simpanan: { label: "Data simpanan", nada: "info", ikon: Archive, warna: "#64748B", latar: "#E2E8F0" },
  belum: { label: "Belum berjalan", nada: "netral", ikon: CircleDashed, warna: "#64748B", latar: "#E2E8F0", putus: true },
  lokal: { label: "Data lokal", nada: "teal", ikon: HardDrive, warna: "#168C8C", latar: "#168C8C26" },
  dijeda: { label: "Dijeda", nada: "waspada", ikon: PauseCircle, warna: "#E99A27", latar: "#E99A2726", putus: true },
};

type Job = PipelineTelemetry["jobs"][number];

function kondisiSumber(s: Sumber, t: PipelineTelemetry, job: Job | undefined, sekarang: number): Kondisi {
  if (s.lokal) return "lokal";
  if (t.dataMode === "snapshot") return "simpanan";
  if (t.quota.circuitOpenUntil && new Date(t.quota.circuitOpenUntil).getTime() > sekarang) return "dijeda";
  if (!job || !job.last_attempt_at) return "belum";
  if (job.status === "error" || job.consecutive_errors > 0) return "gagal";
  return "lancar";
}

function relatif(iso: string | null | undefined, sekarang: number): string {
  if (!iso) return "Belum pernah";
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return "Belum pernah";
  const menit = Math.max(0, Math.round((sekarang - ms) / 60_000));
  if (menit < 1) return "Baru saja";
  if (menit < 60) return `${menit} mnt lalu`;
  const jam = Math.round(menit / 60);
  if (jam < 24) return `${jam} jam lalu`;
  return `${Math.round(jam / 24)} hari lalu`;
}

const angka = (n: number) => n.toLocaleString("id-ID");

/* ------------------------------------------------------------------ */
/*  Pipa (SVG)                                                         */
/* ------------------------------------------------------------------ */

function Pipa({ d, warna, latar, alir, putus, durasi, reduce }: { d: string; warna: string; latar: string; alir: boolean; putus?: boolean; durasi: number; reduce: boolean }) {
  return (
    <g>
      <path d={d} fill="none" stroke={latar} strokeWidth={12} strokeLinecap="round" />
      {alir ? (
        <path d={d} fill="none" stroke={warna} strokeWidth={5} strokeLinecap="round" strokeDasharray="0.5 16">
          {!reduce && <animate attributeName="stroke-dashoffset" from="16.5" to="0" dur={`${durasi}s`} repeatCount="indefinite" />}
        </path>
      ) : (
        <path d={d} fill="none" stroke={warna} strokeWidth={2.5} strokeLinecap="round" strokeDasharray={putus ? "5 6" : undefined} opacity={0.8} />
      )}
    </g>
  );
}

const BARIS = 76; // tinggi kartu sumber (px)
const JARAK = 12;
const BARIS_KELUAR = 64;

function PipaMasuk({ jalur, reduce }: { jalur: Array<{ k: Kondisi; alir: boolean; durasi: number }>; reduce: boolean }) {
  const W = 112;
  const H = jalur.length * BARIS + (jalur.length - 1) * JARAK;
  const yc = H / 2;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden className="block overflow-visible">
      {jalur.map((j, i) => {
        const y = i * (BARIS + JARAK) + BARIS / 2;
        const g = KONDISI[j.k];
        return <Pipa key={i} d={`M0 ${y} C ${W * 0.6} ${y}, ${W * 0.4} ${yc}, ${W} ${yc}`} warna={g.warna} latar={g.latar} alir={j.alir} putus={g.putus} durasi={j.durasi} reduce={reduce} />;
      })}
    </svg>
  );
}

function PipaKeluar({ tinggi, reduce }: { tinggi: number; reduce: boolean }) {
  const W = 88;
  const yc = tinggi / 2;
  const Ho = KELUARAN.length * BARIS_KELUAR + (KELUARAN.length - 1) * JARAK;
  const atas = (tinggi - Ho) / 2;
  return (
    <svg width={W} height={tinggi} viewBox={`0 0 ${W} ${tinggi}`} aria-hidden className="block overflow-visible">
      {KELUARAN.map((_, i) => {
        const y = atas + i * (BARIS_KELUAR + JARAK) + BARIS_KELUAR / 2;
        return <Pipa key={i} d={`M0 ${yc} C ${W * 0.6} ${yc}, ${W * 0.4} ${y}, ${W} ${y}`} warna="#17365D" latar="#17365D1A" alir durasi={1.4} reduce={reduce} />;
      })}
    </svg>
  );
}

function PipaTegak({ warna, latar, alir, reduce }: { warna: string; latar: string; alir: boolean; reduce: boolean }) {
  return (
    <svg width={24} height={44} viewBox="0 0 24 44" aria-hidden className="mx-auto block">
      <Pipa d="M12 2 V42" warna={warna} latar={latar} alir={alir} durasi={1.2} reduce={reduce} />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Kartu node                                                         */
/* ------------------------------------------------------------------ */

function NodeSumber({ s, k, waktu, pesan }: { s: Sumber; k: Kondisi; waktu: string; pesan?: string }) {
  const g = KONDISI[k];
  const Ikon = s.ikon;
  return (
    <div className="flex h-19 items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white px-3" title={pesan ? `${s.tiap}\n${pesan}` : s.tiap}>
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#EAF3FA] text-[#2563A6]">
        {s.brandIcon ? (
          <BrandIcon name={s.brandIcon} size={28} />
        ) : Ikon ? (
          <Ikon className="size-5" strokeWidth={1.8} />
        ) : null}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-[#17365D]">{s.nama}</p>
        <div className="mt-1 flex items-center gap-2">
          <Lencana nada={g.nada} ikon={g.ikon} className="h-6 text-[12px]">
            {g.label}
          </Lencana>
          {!s.lokal && (
            <span className="inline-flex min-w-0 items-center gap-1 text-[13px] text-[#64748B]">
              <Clock className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{waktu}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function NodeDatabase({ total }: { total: number }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-[#E2E8F0] bg-white px-4 py-5 text-center">
      <IlustrasiDatabase size={96} />
      <p className="mt-3 text-[16px] font-bold text-[#17365D]">Basis data SIAGA OPS</p>
      <p className="text-[13px] text-[#64748B]">PostgreSQL dan PostGIS</p>
      <p className="mt-3 text-[26px] font-bold leading-none tabular-nums text-[#17365D]">{angka(total)}</p>
      <p className="mt-1 text-[13px] text-[#64748B]">baris data tersimpan</p>
    </div>
  );
}

function NodeKeluaran({ nama, ikon: Ikon, ringkas }: { nama: string; ikon: LucideIcon; ringkas?: boolean }) {
  if (ringkas) {
    return (
      <div className="flex flex-col items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-2 py-3 text-center">
        <span className="grid size-9 place-items-center rounded-lg bg-[#17365D] text-white">
          <Ikon className="size-4" />
        </span>
        <span className="text-[13px] font-semibold leading-tight text-[#17365D]">{nama}</span>
      </div>
    );
  }
  return (
    <div className="flex h-16 items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white px-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#17365D] text-white">
        <Ikon className="size-5" />
      </span>
      <span className="text-[15px] font-semibold text-[#17365D]">{nama}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Status utama dan kuota                                             */
/* ------------------------------------------------------------------ */

function StatusUtama({ t, sekarang }: { t: PipelineTelemetry; sekarang: number }) {
  const dijeda = !!t.quota.circuitOpenUntil && new Date(t.quota.circuitOpenUntil).getTime() > sekarang;
  const s: { nada: Nada; label: string; denyut: boolean } = dijeda
    ? { nada: "bahaya", label: "Dijeda sementara karena galat berulang", denyut: false }
    : t.dataMode === "snapshot"
      ? { nada: "info", label: "Memakai data simpanan resmi MAGMA", denyut: false }
      : t.workerRunning
        ? { nada: "aman", label: "Tersambung langsung ke MAGMA Indonesia", denyut: true }
        : { nada: "waspada", label: "Pengambil data sedang berhenti", denyut: false };
  const warnaTitik = s.nada === "aman" ? "#26966F" : s.nada === "bahaya" ? "#DC3F3F" : s.nada === "waspada" ? "#E99A27" : "#2563A6";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span className="inline-flex min-h-9 items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white py-1.5 pl-3 pr-4 text-[15px] font-semibold text-[#17365D]">
        <span className="relative flex size-2.5 shrink-0">
          {s.denyut && <span className="absolute inline-flex size-full rounded-full opacity-60 motion-safe:animate-ping" style={{ backgroundColor: warnaTitik }} />}
          <span className="relative inline-flex size-2.5 rounded-full" style={{ backgroundColor: warnaTitik }} />
        </span>
        {s.label}
      </span>
      <span className="text-[14px] text-[#64748B]">Data terbaru {relatif(t.freshness.fetchedAt, sekarang).toLowerCase()}</span>
    </div>
  );
}

function Kuota({ t }: { t: PipelineTelemetry }) {
  const q = t.quota;
  const persen = Math.min(100, (q.dailyRequestsUsed / q.dailySafeCap) * 100);
  const warna = persen >= 90 ? "#DC3F3F" : persen >= 70 ? "#E99A27" : "#2563A6";
  return (
    <div className="w-full rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-4 sm:w-96">
      <p className="text-[14px] font-semibold text-[#17365D]">Kuota API hari ini</p>
      <p className="mt-1.5 flex items-baseline gap-1.5">
        <span className="text-[26px] font-bold leading-none tabular-nums text-[#17365D]">{angka(q.dailyRequestsUsed)}</span>
        <span className="text-[14px] text-[#64748B]">dari {angka(q.dailySafeCap)} batas aman</span>
      </p>
      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#E2E8F0]">
        <div className="h-full rounded-full" style={{ width: `${Math.max(persen, 1)}%`, backgroundColor: warna }} />
      </div>
      <p className="mt-2 text-[13px] text-[#64748B]">Batas resmi {angka(q.magmaOfficialDailyCap)}, diatur ulang pukul 07.00 WIB</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Tab                                                                */
/* ------------------------------------------------------------------ */

type Bagian = "alur" | "isi" | "jejak";
const BAGIAN: Array<{ id: Bagian; label: string; icon: LucideIcon }> = [
  { id: "alur", label: "Alur data", icon: Workflow },
  { id: "isi", label: "Isi basis data", icon: Database },
  { id: "jejak", label: "Jejak data mentah", icon: Fingerprint },
];

export default function IntegrasiTab() {
  const reduce = !!useReducedMotion();
  const [t, setT] = useState<PipelineTelemetry | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sekarang, setSekarang] = useState(0);
  const [bagian, setBagian] = useState<Bagian>("alur");

  const onKeyBagian = (e: KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = BAGIAN.findIndex((b) => b.id === bagian);
    const n = BAGIAN[(i + (e.key === "ArrowRight" ? 1 : -1) + BAGIAN.length) % BAGIAN.length];
    setBagian(n.id);
    document.getElementById(`bagian-${n.id}`)?.focus();
  };

  const muat = useCallback(async () => {
    try {
      const r = await fetch("/api/pipeline/status", { cache: "no-store" });
      const j = await r.json();
      if (r.ok) {
        setT(j as PipelineTelemetry);
        setErr(null);
      } else setErr(j.error || "Gagal memuat status integrasi");
    } catch {
      setErr("Tidak tersambung ke server");
    }
    setSekarang(Date.now());
  }, []);

  useEffect(() => {
    const awal = setTimeout(() => void muat(), 0);
    const id = setInterval(() => void muat(), 30_000);
    return () => {
      clearTimeout(awal);
      clearInterval(id);
    };
  }, [muat]);

  if (!t) {
    return err ? (
      <div className="grid place-items-center rounded-xl border border-[#E2E8F0] bg-white px-6 py-14">
        <GagalMuat pesan={err} onCoba={() => void muat()} />
      </div>
    ) : (
      <div className="grid place-items-center rounded-xl border border-[#E2E8F0] bg-white py-16 text-[#64748B]">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  const jalur = SUMBER.map((s) => {
    const job = t.jobs.find((j) => j.job_name === s.id);
    const k = kondisiSumber(s, t, job, sekarang);
    return {
      s,
      k,
      job,
      alir: k === "lancar" && t.workerRunning,
      durasi: s.durasi,
      waktu: relatif(job?.last_success_at, sekarang),
      pesan: k === "gagal" ? (job?.message === "fetch failed" ? "Gagal tersambung ke MAGMA, dicoba lagi otomatis" : (job?.message ?? undefined)) : undefined,
    };
  });
  const tinggi = SUMBER.length * BARIS + (SUMBER.length - 1) * JARAK;
  const total = ISI.reduce((n, [k]) => n + (t.tableCounts[k] ?? 0), 0);
  const adaLancar = jalur.some((j) => j.alir);

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4 sm:gap-6">
            <Maskot nama="admin" tinggi={136} className="hidden sm:block" />
            <div className="min-w-0">
              <h2 className="text-[20px] font-semibold text-[#17365D]">Integrasi data MAGMA Indonesia</h2>
              <div className="mt-3">
                <StatusUtama t={t} sekarang={sekarang} />
              </div>
            </div>
          </div>
          <Kuota t={t} />
        </div>
      </section>

      <div
        role="tablist"
        aria-label="Bagian integrasi data"
        onKeyDown={onKeyBagian}
        className="flex gap-6 overflow-x-auto border-b border-[#E2E8F0] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {BAGIAN.map((b) => {
          const on = b.id === bagian;
          return (
            <button
              key={b.id}
              id={`bagian-${b.id}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls="panel-integrasi"
              tabIndex={on ? 0 : -1}
              onClick={() => setBagian(b.id)}
              className={`-mb-px inline-flex h-12 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-1 text-[15px] font-semibold transition-colors ${
                on ? "border-[#17365D] text-[#17365D]" : "border-transparent text-[#64748B] hover:text-[#17365D]"
              }`}
            >
              <b.icon className="size-4" />
              {b.label}
            </button>
          );
        })}
      </div>

      {bagian === "alur" && (
        <section id="panel-integrasi" role="tabpanel" aria-labelledby="bagian-alur" className="rounded-xl border border-[#E2E8F0] bg-linear-to-br from-[#EAF3FA] via-[#F7F9FC] to-white p-5 sm:p-6">
          <h3 className="text-[17px] font-bold text-[#17365D]">Alur data dari MAGMA Indonesia ke SIAGA OPS</h3>

          {/* Layar lebar: sumber → pipa → basis data → pipa → fitur */}
          <div className="mt-6 hidden justify-center lg:grid lg:grid-cols-[minmax(260px,320px)_112px_220px_88px_220px] lg:items-center">
            <div className="flex flex-col gap-3">
              {jalur.map((j) => (
                <NodeSumber key={j.s.id} s={j.s} k={j.k} waktu={j.waktu} pesan={j.pesan} />
              ))}
            </div>
            <PipaMasuk jalur={jalur.map((j) => ({ k: j.k, alir: j.alir, durasi: j.durasi }))} reduce={reduce} />
            <NodeDatabase total={total} />
            <PipaKeluar tinggi={tinggi} reduce={reduce} />
            <div className="flex flex-col gap-3">
              {KELUARAN.map((o) => (
                <NodeKeluaran key={o.nama} nama={o.nama} ikon={o.ikon} />
              ))}
            </div>
          </div>

          {/* Ponsel dan tablet: susun tegak */}
          <div className="mt-6 lg:hidden">
            <div className="grid gap-2 sm:grid-cols-2">
              {jalur.map((j) => (
                <NodeSumber key={j.s.id} s={j.s} k={j.k} waktu={j.waktu} pesan={j.pesan} />
              ))}
            </div>
            <PipaTegak warna={KONDISI[adaLancar ? "lancar" : "simpanan"].warna} latar={KONDISI[adaLancar ? "lancar" : "simpanan"].latar} alir={adaLancar} reduce={reduce} />
            <div className="mx-auto max-w-xs">
              <NodeDatabase total={total} />
            </div>
            <PipaTegak warna="#17365D" latar="#17365D1A" alir reduce={reduce} />
            <div className="grid grid-cols-3 gap-2">
              {KELUARAN.map((o) => (
                <NodeKeluaran key={o.nama} nama={o.nama} ikon={o.ikon} ringkas />
              ))}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-4">
            {(Object.keys(KONDISI) as Kondisi[])
              .filter((k) => k === "lancar" || jalur.some((j) => j.k === k))
              .map((k) => (
                <Lencana key={k} nada={KONDISI[k].nada} ikon={KONDISI[k].ikon}>
                  {KONDISI[k].label}
                </Lencana>
              ))}
            <span className="text-[13px] text-[#64748B]">Titik bergerak lebih cepat untuk sumber yang lebih sering diambil</span>
          </div>
        </section>
      )}

      {bagian === "isi" && (
        <section id="panel-integrasi" role="tabpanel" aria-labelledby="bagian-isi" className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h3 className="text-[17px] font-bold text-[#17365D]">Isi basis data</h3>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
            {ISI.map(([k, label]) => (
              <div key={k} className="rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2.5">
                <p className="text-[20px] font-bold leading-tight tabular-nums text-[#17365D]">{angka(t.tableCounts[k] ?? 0)}</p>
                <p className="mt-0.5 text-[13px] text-[#64748B]">{label}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {bagian === "jejak" && (
        <section id="panel-integrasi" role="tabpanel" aria-labelledby="bagian-jejak" className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
          <div className="border-b border-[#E2E8F0] px-5 py-4">
            <h3 className="text-[17px] font-bold text-[#17365D]">Jejak data mentah</h3>
            <p className="mt-0.5 text-[14px] text-[#64748B]">Setiap respons MAGMA disimpan utuh dengan sidik SHA-256, jadi bisa dicek ulang</p>
          </div>
          {t.recentRawProvenance.length === 0 ? (
            <p className="px-5 py-8 text-center text-[14px] text-[#64748B]">Belum ada data mentah yang tersimpan</p>
          ) : (
            t.recentRawProvenance.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[#E2E8F0] px-5 py-3 last:border-0">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#168C8C]/10 text-[#168C8C]">
                  <Fingerprint className="size-5" strokeWidth={1.8} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-[#17365D]">{namaEndpoint(r.endpoint)}</p>
                  <p className="truncate font-mono text-[13px] text-[#64748B]">{r.endpoint}</p>
                </div>
                <span className="text-[13px] text-[#64748B]">{relatif(r.fetched_at, sekarang)}</span>
                <span title={r.sha256}>
                  <Lencana nada="netral" className="font-mono">
                    {r.sha256.slice(0, 10)}
                  </Lencana>
                </span>
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
}
