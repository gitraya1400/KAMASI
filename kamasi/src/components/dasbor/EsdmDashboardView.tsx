"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  Database,
  Download,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { useOpsAuth } from "@/components/auth/AuthContext";
import { usePipelineStream } from "@/hooks/usePipelineStream";

interface DashboardPayload {
  role: string;
  metrics: {
    summary: {
      activeLembar: number;
      totalDispatches: number;
      confirmedT1: number;
      confirmedT2: number;
      confirmedT3: number;
      overdueOrEscalated: number;
      medianT0ToSentMin: number | null;
      medianT0ToT1Min: number | null;
      p95T0ToT1Min: number | null;
      medianT0ToT2Min: number | null;
      p95T0ToT2Min: number | null;
      medianT0ToT3Min: number | null;
    };
    byKabupaten: Array<{
      kab_name: string;
      total: number;
      t1Count: number;
      t2Count: number;
      t3Count: number;
      overdueCount: number;
      medianT1Min: number | null;
      medianT2Min: number | null;
    }>;
    overdueList: Array<{
      id: string;
      kab_name: string;
      kec_name: string | null;
      lembar_title: string;
      instansi: string;
      elapsed_minutes: number;
      sla_minutes: number;
      status: string;
      escalated_to: string | null;
    }>;
    imbgFrame: {
      title: string;
      source: string;
      components: Array<{ name: string; weightPct: number; supportedBySiagaOps: boolean }>;
      disclaimer: string;
    };
    measurements: {
      m1BacktestFlores: {
        title: string;
        caveat: string;
        models: Array<{ name: string; spearman: number; top3Match: string; highlight: boolean }>;
        districts: Array<{
          kab: string;
          distKm: number;
          popEst: number;
          actualDisplaced: number;
          siagaScore: number;
        }>;
      };
      m2RegionMapping: { title: string; metric: string; status: string };
      m3Extraction: {
        title: string;
        testedVarCount: number;
        extractedSuccessCount: number;
        radiusDetectedCount: number;
        ratePct: number;
      };
      m4PipelineLatency: { title: string; p50Min: number; p95Min: number; status: string };
      m5StructuralDelay: {
        title: string;
        weeklyCadenceSaved: string;
        monthlyCadenceSaved: string;
        caveat: string;
      };
      m6MagmaBaseline: { title: string; sampleCount: number; medianMinutes: number | null; status: string };
    };
    auditLogs: Array<{
      id: number;
      actor_email: string;
      actor_role: string;
      action: string;
      entity_type: string;
      entity_id: string;
      created_at: string;
    }>;
  };
  telemetry: {
    dataMode: string;
    sseClients: number;
    quota: {
      dailyRequestsUsed: number;
      dailySafeCap: number;
      magmaOfficialDailyCap: number;
      consecutiveErrors: number;
    };
    tableCounts: Record<string, number>;
  };
}

export default function EsdmDashboardView() {
  const { user, openLoginModal } = useOpsAuth();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [tab, setTab] = useState<"f6" | "m1m6" | "audit">("f6");

  const loadDasbor = useCallback(async () => {
    if (!user) {
      setData(null);
      return;
    }
    const r = await fetch("/api/dasbor", { cache: "no-store" });
    if (r.ok) {
      setData((await r.json()) as DashboardPayload);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/dasbor", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<DashboardPayload>) : null))
      .then((d) => {
        if (active && d) setData(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  usePipelineStream({
    onEvent: (evt) => {
      if (evt.type !== "heartbeat") {
        void loadDasbor();
      }
    },
  });

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-4 py-4 sm:px-6">
      <section className="siaga-hero-card rounded-2xl p-5 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 px-3 py-1 text-[11px] font-medium">
              <BarChart3 className="h-3.5 w-3.5" />
              F6 Dasbor Waktu Komunikasi ESDM · Evaluasi M1–M6 · Audit Log
            </div>
            <h1 className="mt-2.5 text-xl font-bold tracking-tight sm:text-2xl">
              Keterukuran Diseminasi &amp; Tindak Lanjut Rekomendasi (T0 → T3)
            </h1>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-orange-100/85">
              Memberi ESDM/PVMBG visibilitas waktu penerimaan &amp; tindak lanjut per daerah, dihubungkan pada kerangka
              nilai Indeks Mitigasi Bencana Geologi (IMBG) serta pembuktian uji data M1–M6.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "f6" as const, label: "F6 · Waktu T0–T3 & IMBG" },
              { id: "m1m6" as const, label: "Evaluasi M1–M6 (Flores)" },
              { id: "audit" as const, label: "Audit Log & Pipeline PG" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                  tab === t.id
                    ? "bg-black/45 text-white border border-white/30"
                    : "bg-black/20 text-orange-100/80 border border-white/10"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {!user ? (
        <div className="siaga-panel flex flex-col items-center justify-center gap-3 py-14 text-center">
          <Lock className="h-8 w-8 text-[#F07427]" />
          <div className="text-base font-bold text-white">Masuk Peran untuk Melihat Dasbor ESDM</div>
          <p className="max-w-md text-xs text-[#9A9AA4]">
            Gunakan akun simulasi ESDM (`esdm.pvmbg@siagaops.local`) atau Pemda untuk meninjau metrik T0–T3, evaluasi
            M1–M6, dan audit log.
          </p>
          <button
            type="button"
            onClick={openLoginModal}
            className="rounded-xl bg-[#E86C24] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#F07427]"
          >
            Masuk Peran
          </button>
        </div>
      ) : !data ? (
        <div className="siaga-panel p-8 text-center text-xs text-[#8E8E98]">Memuat dasbor komunikasi...</div>
      ) : tab === "f6" ? (
        <>
          {/* 4 KPI Cards */}
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="siaga-panel p-4">
              <div className="flex items-center justify-between text-xs text-[#9A9AA4]">
                <span>Median T0 → T1 (Diterima)</span>
                <Clock className="h-4 w-4 text-[#F07427]" />
              </div>
              <div className="mt-2 text-3xl font-bold text-[#F07427]">
                {data.metrics.summary.medianT0ToT1Min ?? "—"} <span className="text-sm font-normal">mnt</span>
              </div>
              <div className="mt-1 text-[11px] text-[#7E7E88]">
                {data.metrics.summary.confirmedT1}/{data.metrics.summary.totalDispatches} kartu terkonfirmasi · SIMULASI
              </div>
            </div>
            <div className="siaga-panel p-4">
              <div className="flex items-center justify-between text-xs text-[#9A9AA4]">
                <span>Median T0 → T2 (Tindak Lanjut)</span>
                <Activity className="h-4 w-4 text-[#F07427]" />
              </div>
              <div className="mt-2 text-3xl font-bold text-[#F07427]">
                {data.metrics.summary.medianT0ToT2Min ?? "—"} <span className="text-sm font-normal">mnt</span>
              </div>
              <div className="mt-1 text-[11px] text-[#7E7E88]">
                {data.metrics.summary.confirmedT2}/{data.metrics.summary.totalDispatches} kartu sudah T2 · SIMULASI
              </div>
            </div>
            <div className="siaga-panel p-4">
              <div className="flex items-center justify-between text-xs text-[#9A9AA4]">
                <span>Median T0 → T3 (Selesai)</span>
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-2 text-3xl font-bold text-emerald-400">
                {data.metrics.summary.medianT0ToT3Min ?? "—"} <span className="text-sm font-normal">mnt</span>
              </div>
              <div className="mt-1 text-[11px] text-[#7E7E88]">
                {data.metrics.summary.confirmedT3} kartu ditutup selesai · SIMULASI
              </div>
            </div>
            <div className="siaga-panel p-4">
              <div className="flex items-center justify-between text-xs text-[#9A9AA4]">
                <span>Lewat Batas SLA / Eskalasi</span>
                <AlertTriangle className="h-4 w-4 text-rose-400" />
              </div>
              <div className="mt-2 text-3xl font-bold text-rose-400">
                {data.metrics.summary.overdueOrEscalated}
              </div>
              <div className="mt-1 text-[11px] text-[#7E7E88]">Memerlukan atensi koordinasi segera</div>
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-12">
            {/* Table per Kabupaten */}
            <div className="siaga-panel p-5 space-y-3 lg:col-span-7">
              <h2 className="text-sm font-bold text-white">Kinerja Waktu Komunikasi per Kabupaten/Kota (SIMULASI)</h2>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#26262A] text-[11px] text-[#8E8E98]">
                      <th className="py-2 pr-3">Kabupaten/Kota</th>
                      <th className="py-2 pr-3">T1</th>
                      <th className="py-2 pr-3">T2</th>
                      <th className="py-2 pr-3">T3</th>
                      <th className="py-2 pr-3">Med. T1</th>
                      <th className="py-2 pr-3">Med. T2</th>
                      <th className="py-2">SLA Lewat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222226]">
                    {data.metrics.byKabupaten.map((k) => (
                      <tr key={k.kab_name}>
                        <td className="py-2.5 pr-3 font-semibold text-white">{k.kab_name}</td>
                        <td className="py-2.5 pr-3 font-mono text-sky-300">
                          {k.t1Count}/{k.total}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[#FF9B5A]">
                          {k.t2Count}/{k.total}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-emerald-300">
                          {k.t3Count}/{k.total}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[#D4D4DC]">
                          {k.medianT1Min !== null ? `${k.medianT1Min}m` : "—"}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[#D4D4DC]">
                          {k.medianT2Min !== null ? `${k.medianT2Min}m` : "—"}
                        </td>
                        <td className="py-2.5 font-mono">
                          <span className={k.overdueCount > 0 ? "text-rose-400 font-bold" : "text-[#7A7A85]"}>
                            {k.overdueCount}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {data.metrics.overdueList.length > 0 && (
                <div className="space-y-2 border-t border-[#26262A] pt-3">
                  <div className="text-xs font-bold text-rose-300">Daftar Lewat Batas Waktu / Eskalasi</div>
                  {data.metrics.overdueList.map((o) => (
                    <div key={o.id} className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="font-bold text-white">
                          {o.kab_name} {o.kec_name ? `· ${o.kec_name}` : ""}
                        </span>
                        <span className="font-mono text-rose-300">
                          {o.elapsed_minutes}m / SLA {o.sla_minutes}m
                        </span>
                      </div>
                      <div className="text-[11px] text-rose-200/80">{o.instansi} — {o.lembar_title}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* IMBG Frame Card */}
            <div className="siaga-panel p-5 space-y-3 lg:col-span-5">
              <span className="rounded border border-[#E86C24]/40 bg-[#2B1A11] px-2 py-0.5 text-[10px] font-semibold text-[#FF9B5A]">
                KERANGKA NILAI ESDM
              </span>
              <h2 className="text-sm font-bold text-white">{data.metrics.imbgFrame.title}</h2>
              <div className="text-[11px] text-[#9A9AA4]">{data.metrics.imbgFrame.source}</div>

              <div className="space-y-2.5 pt-1">
                {data.metrics.imbgFrame.components.map((c) => (
                  <div key={c.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className={c.supportedBySiagaOps ? "font-semibold text-white" : "text-[#8E8E98]"}>
                        {c.name}{" "}
                        {c.supportedBySiagaOps && (
                          <span className="ml-1 rounded bg-[#2B1A11] px-1.5 py-0.5 text-[9px] text-[#FF9B5A]">
                            Didukung SIAGA OPS
                          </span>
                        )}
                      </span>
                      <span className="font-mono font-bold text-[#F07427]">{c.weightPct}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#1F1F23] overflow-hidden">
                      <div
                        style={{ width: `${c.weightPct}%` }}
                        className={`h-full rounded-full ${
                          c.supportedBySiagaOps ? "bg-[#E86C24]" : "bg-[#3A3A44]"
                        }`}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <p className="rounded-xl border border-[#2A2A2F] bg-[#101012] p-3 text-[11px] leading-relaxed text-[#9A9AA4]">
                {data.metrics.imbgFrame.disclaimer}
              </p>
            </div>
          </section>
        </>
      ) : tab === "m1m6" ? (
        <div className="space-y-4">
          {/* M1 Backtest Flores 2026 */}
          <section className="siaga-panel p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">
                  {data.metrics.measurements.m1BacktestFlores.title}
                </h2>
                <p className="mt-1 text-xs text-[#9A9AA4]">
                  {data.metrics.measurements.m1BacktestFlores.caveat}
                </p>
              </div>
              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
                HITUNGAN NYATA (UJI MUNDUR)
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-4">
              {data.metrics.measurements.m1BacktestFlores.models.map((m) => (
                <div
                  key={m.name}
                  className={`rounded-xl border p-3.5 ${
                    m.highlight
                      ? "border-[#E86C24] bg-[#241710]"
                      : "border-[#2A2A2F] bg-[#1B1B1E]"
                  }`}
                >
                  <div className="text-[11px] font-medium text-[#D4D4DC] leading-snug">{m.name}</div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className={`font-mono text-2xl font-bold ${m.highlight ? "text-[#F07427]" : "text-white"}`}>
                      ρ = {m.spearman}
                    </span>
                    <span className="font-mono text-xs text-emerald-300">Top-3: {m.top3Match}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#26262A] text-[11px] text-[#8E8E98]">
                    <th className="py-2 pr-3">Kabupaten (Flores, NTT)</th>
                    <th className="py-2 pr-3">Jarak Episentrum</th>
                    <th className="py-2 pr-3">Est. Penduduk</th>
                    <th className="py-2 pr-3">Skor Pra-Kejadian SIAGA OPS</th>
                    <th className="py-2">Dampak Pengungsi (30 Agu 2026)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222226]">
                  {data.metrics.measurements.m1BacktestFlores.districts.map((d) => (
                    <tr key={d.kab}>
                      <td className="py-2 pr-3 font-semibold text-white">{d.kab}</td>
                      <td className="py-2 pr-3 font-mono text-[#D4D4DC]">{d.distKm} km</td>
                      <td className="py-2 pr-3 font-mono text-[#9A9AA4]">{d.popEst.toLocaleString("id-ID")}</td>
                      <td className="py-2 pr-3 font-mono font-bold text-[#F07427]">{d.siagaScore.toFixed(3)}</td>
                      <td className="py-2 font-mono text-white">{d.actualDisplaced.toLocaleString("id-ID")} jiwa</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* M2 - M6 Cards */}
          <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="siaga-panel p-4 space-y-1.5">
              <div className="text-xs font-bold text-[#FF9B5A]">
                {data.metrics.measurements.m2RegionMapping.title}
              </div>
              <p className="text-xs text-white">{data.metrics.measurements.m2RegionMapping.metric}</p>
              <div className="text-[11px] text-[#8E8E98]">{data.metrics.measurements.m2RegionMapping.status}</div>
            </div>

            <div className="siaga-panel p-4 space-y-1.5">
              <div className="text-xs font-bold text-[#FF9B5A]">
                {data.metrics.measurements.m3Extraction.title}
              </div>
              <div className="text-2xl font-bold text-[#F07427]">
                {data.metrics.measurements.m3Extraction.ratePct}%
              </div>
              <p className="text-xs text-[#D4D4DC]">
                {data.metrics.measurements.m3Extraction.extractedSuccessCount}/
                {data.metrics.measurements.m3Extraction.testedVarCount} VAR aktif terekstrak otomatis (
                {data.metrics.measurements.m3Extraction.radiusDetectedCount} memuat radius km).
              </p>
            </div>

            <div className="siaga-panel p-4 space-y-1.5">
              <div className="text-xs font-bold text-[#FF9B5A]">
                {data.metrics.measurements.m4PipelineLatency.title}
              </div>
              <div className="font-mono text-xl font-bold text-white">
                p50: {data.metrics.measurements.m4PipelineLatency.p50Min}m · p95:{" "}
                {data.metrics.measurements.m4PipelineLatency.p95Min}m
              </div>
              <div className="text-[11px] text-[#8E8E98]">{data.metrics.measurements.m4PipelineLatency.status}</div>
            </div>

            <div className="siaga-panel p-4 space-y-1.5 lg:col-span-2">
              <div className="text-xs font-bold text-[#FF9B5A]">
                {data.metrics.measurements.m5StructuralDelay.title}
              </div>
              <ul className="space-y-1 text-xs text-[#E4E4EA]">
                <li>• {data.metrics.measurements.m5StructuralDelay.weeklyCadenceSaved}</li>
                <li>• {data.metrics.measurements.m5StructuralDelay.monthlyCadenceSaved}</li>
              </ul>
              <p className="text-[11px] text-[#8E8E98]">{data.metrics.measurements.m5StructuralDelay.caveat}</p>
            </div>

            <div className="siaga-panel p-4 space-y-1.5">
              <div className="text-xs font-bold text-[#FF9B5A]">
                {data.metrics.measurements.m6MagmaBaseline.title}
              </div>
              <div className="font-mono text-xl font-bold text-white">
                {data.metrics.measurements.m6MagmaBaseline.medianMinutes ?? "—"} mnt
              </div>
              <div className="text-[11px] text-[#8E8E98]">
                Sampel: {data.metrics.measurements.m6MagmaBaseline.sampleCount} VEN ·{" "}
                {data.metrics.measurements.m6MagmaBaseline.status}
              </div>
            </div>
          </section>
        </div>
      ) : (
        /* TAB Audit Log & Pipeline Telemetry */
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="siaga-panel p-5 space-y-3 lg:col-span-7">
            <h2 className="text-sm font-bold text-white">Audit Log Tindakan Manusia (Immutable PostgreSQL)</h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#26262A] text-[11px] text-[#8E8E98]">
                    <th className="py-2 pr-2">Aktor</th>
                    <th className="py-2 pr-2">Aksi</th>
                    <th className="py-2 pr-2">Entitas</th>
                    <th className="py-2">Waktu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222226]">
                  {data.metrics.auditLogs.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2 pr-2">
                        <div className="font-mono text-[11px] text-white">{a.actor_email}</div>
                        <div className="text-[10px] uppercase text-[#FF9B5A]">{a.actor_role}</div>
                      </td>
                      <td className="py-2 pr-2 font-mono text-[11px] text-emerald-300">{a.action}</td>
                      <td className="py-2 pr-2 font-mono text-[11px] text-[#A0A0A8]">
                        {a.entity_type}:{a.entity_id}
                      </td>
                      <td className="py-2 font-mono text-[10px] text-[#7E7E88]">
                        {a.created_at.slice(0, 19).replace("T", " ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="siaga-panel p-5 space-y-4 lg:col-span-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-[#F07427]" />
                <h2 className="text-sm font-bold text-white">Telemetri PostgreSQL + PostGIS &amp; Kuota</h2>
              </div>
              {(user.role === "esdm" || user.role === "admin") && (
                <a
                  href="/api/pipeline/snapshot"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E86C24]/45 bg-[#2B1A11] px-2.5 py-1 text-[11px] font-semibold text-[#FF9B5A]"
                >
                  <Download className="h-3 w-3" />
                  Ekspor Snapshot
                </a>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="siaga-subcard p-3">
                <div className="text-[10px] text-[#8E8E98]">Mode Data</div>
                <div className="mt-0.5 font-mono text-sm font-bold uppercase text-[#F07427]">
                  {data.telemetry.dataMode}
                </div>
              </div>
              <div className="siaga-subcard p-3">
                <div className="text-[10px] text-[#8E8E98]">Kuota Harian MAGMA</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-white">
                  {data.telemetry.quota.dailyRequestsUsed} / {data.telemetry.quota.dailySafeCap}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              {Object.entries(data.telemetry.tableCounts).map(([tbl, cnt]) => (
                <div
                  key={tbl}
                  className="flex items-center justify-between rounded-lg border border-[#242428] bg-[#101012] px-2.5 py-1.5"
                >
                  <span className="font-mono text-[#9A9AA4] truncate">{tbl}</span>
                  <span className="font-mono font-bold text-white">{cnt}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
