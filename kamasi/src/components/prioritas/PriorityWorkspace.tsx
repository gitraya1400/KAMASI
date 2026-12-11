"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Download,
  FileText,
  Layers,
  Lock,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useOpsAuth } from "@/components/auth/AuthContext";
import { usePipelineStream } from "@/hooks/usePipelineStream";

interface PriorityRow {
  kec_code: string;
  kec_name: string;
  kab_name: string;
  volcano_code: string | null;
  pintu: 0 | 1;
  pintu_reason: string;
  pop_total: number;
  pop_krb_iii: number;
  pop_krb_ii: number;
  pop_krb_i: number;
  exposed_est: number;
  exposed_range_low: number;
  exposed_range_high: number;
  exposure_source: string;
  exposure_version: string;
  z_score: number;
  e_score: number;
  l_score: number;
  v_score: number;
  total_score: number;
  rank: number | null;
  tier: string;
  trigger_action: string;
  unconfirmed_minutes: number | null;
  has_t2: boolean;
  verified_reports_count: number;
  contributions: { z: number; e: number; l: number; v: number };
}

interface PriorityBoard {
  weights: { z: number; e: number; l: number; v: number };
  weightMode: "roc" | "equal" | "custom";
  zoneScale: "equal_step" | "geometric";
  tauMinutes: number;
  activeRegionsCount: number;
  rows: PriorityRow[];
  sensitivity: {
    draws: number;
    spearmanMean: number;
    spearmanMin: number;
    spearmanMax: number;
    top3RetentionPct: number;
    vsEqualWeightsSpearman: number;
    vsGeometricScaleSpearman: number;
    note: string;
  };
  disclaimer: string;
}

interface DecisionBrief {
  generatedAt: string;
  generatedBy: { name: string; role: string; institution: string };
  freshness: { mode: string; fetchedAt: string };
  activeLembar: Array<{
    id: string;
    title: string;
    status_label: string;
    official_text: string;
    t0_issued_at: string;
    extracted_actions: Array<{ taxonomyId: number; category: string; suggestedAction: string }>;
  }>;
  topPriorityRegions: PriorityRow[];
  priorityWeights: { z: number; e: number; l: number; v: number };
  verifiedReports: Array<{
    id: string;
    kab_name: string;
    kec_name: string;
    condition_summary: string;
    urgency: string;
    verified_by: string | null;
  }>;
  communicationSummary: {
    totalDispatches: number;
    confirmedT1: number;
    confirmedT2: number;
    confirmedT3: number;
    overdueOrEscalated: number;
    medianT0ToT1Min: number | null;
    medianT0ToT2Min: number | null;
  };
  decisionNotice: string;
}

export default function PriorityWorkspace() {
  const { user, openLoginModal } = useOpsAuth();
  const [activeTab, setActiveTab] = useState<"f4" | "f7">("f4");

  const [mode, setMode] = useState<"roc" | "equal" | "custom">("roc");
  const [scale, setScale] = useState<"equal_step" | "geometric">("equal_step");
  const [tau, setTau] = useState(60);
  const [customW, setCustomW] = useState({ z: 0.521, e: 0.271, l: 0.146, v: 0.063 });

  const [board, setBoard] = useState<PriorityBoard | null>(null);
  const [brief, setBrief] = useState<DecisionBrief | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);

  const fetchBoard = useCallback(async () => {
    const qs = new URLSearchParams({
      mode,
      scale,
      tau: String(tau),
    });
    if (mode === "custom") {
      qs.set("w_z", String(customW.z));
      qs.set("w_e", String(customW.e));
      qs.set("w_l", String(customW.l));
      qs.set("w_v", String(customW.v));
    }
    const r = await fetch(`/api/prioritas?${qs.toString()}`, { cache: "no-store" });
    if (r.ok) {
      setBoard((await r.json()) as PriorityBoard);
    }
  }, [mode, scale, tau, customW]);

  const fetchBrief = useCallback(async () => {
    if (!user) {
      setBrief(null);
      return;
    }
    setBriefLoading(true);
    try {
      const r = await fetch("/api/ringkasan", { cache: "no-store" });
      if (r.ok) {
        setBrief((await r.json()) as DecisionBrief);
      }
    } finally {
      setBriefLoading(false);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({
      mode,
      scale,
      tau: String(tau),
    });
    if (mode === "custom") {
      qs.set("w_z", String(customW.z));
      qs.set("w_e", String(customW.e));
      qs.set("w_l", String(customW.l));
      qs.set("w_v", String(customW.v));
    }
    fetch(`/api/prioritas?${qs.toString()}`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<PriorityBoard>) : null))
      .then((d) => {
        if (active && d) setBoard(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [mode, scale, tau, customW]);

  useEffect(() => {
    if (activeTab !== "f7" || !user) return;
    let active = true;
    fetch("/api/ringkasan", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<DecisionBrief>) : null))
      .then((d) => {
        if (active && d) setBrief(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeTab, user]);

  usePipelineStream({
    onEvent: (evt) => {
      if (evt.type !== "heartbeat") {
        void fetchBoard();
        if (activeTab === "f7") void fetchBrief();
      }
    },
  });

  const exportCsv = () => {
    if (!board) return;
    const header = [
      "Rank",
      "Kecamatan",
      "Kabupaten",
      "Pintu",
      "Paparan_Estimasi",
      "Z_Zona",
      "E_Paparan",
      "L_LamaT2",
      "V_Verifikasi",
      "Skor_Total",
      "Kelompok",
    ];
    const lines = board.rows.map((r) =>
      [
        r.rank ?? "-",
        `"${r.kec_name}"`,
        `"${r.kab_name}"`,
        r.pintu,
        r.exposed_est,
        r.z_score,
        r.e_score,
        r.l_score,
        r.v_score,
        r.total_score,
        `"${r.tier}"`,
      ].join(",")
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "siaga-ops-papan-prioritas.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-4 py-4 sm:px-6">
      {/* Header + Tabs */}
      <section className="siaga-hero-card rounded-2xl p-5 text-white no-print">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 px-3 py-1 text-[11px] font-medium">
              <Layers className="h-3.5 w-3.5" />
              F4 Papan Prioritas MCDA Ber-Pintu &amp; F7 Ringkasan Keputusan 1 Halaman
            </div>
            <h1 className="mt-2.5 text-xl font-bold tracking-tight sm:text-2xl">
              Urutan Perhatian Tindak Lanjut &amp; Dokumen Rapat Koordinasi
            </h1>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-orange-100/85">
              Mengurutkan antrean tindak lanjut berdasarkan Pintu Rekomendasi Aktif × (w1·Z + w2·E + w3·L + w4·V).
              Skor hanya mengurutkan perhatian, tidak mengerahkan tim — kewenangan tetap di Pemda/BPBD &amp; PVMBG.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("f4")}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === "f4"
                  ? "bg-black/45 text-white border border-white/30"
                  : "bg-black/20 text-orange-100/80 border border-white/10 hover:bg-black/30"
              }`}
            >
              F4 · Papan Prioritas &amp; Sensitivitas
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("f7")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === "f7"
                  ? "bg-black/45 text-white border border-white/30"
                  : "bg-black/20 text-orange-100/80 border border-white/10 hover:bg-black/30"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              F7 · Ringkasan Keputusan (1 Hal)
            </button>
          </div>
        </div>
      </section>

      {activeTab === "f4" && board && (
        <>
          {/* Controls + Sensitivity */}
          <section className="grid gap-4 lg:grid-cols-12">
            <div className="siaga-panel p-4 space-y-3 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-[#F07427]" />
                  <h2 className="text-sm font-bold text-white">
                    Konfigurasi Bobot MCDA (Rank-Order Centroid vs Pembanding)
                  </h2>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("roc");
                      setCustomW({ z: 0.521, e: 0.271, l: 0.146, v: 0.063 });
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                      mode === "roc"
                        ? "bg-[#E86C24] text-white"
                        : "border border-[#2C2C32] bg-[#1B1B1E] text-[#A0A0A8]"
                    }`}
                  >
                    ROC (0,521 / 0,271 / 0,146 / 0,063)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("equal");
                      setCustomW({ z: 0.25, e: 0.25, l: 0.25, v: 0.25 });
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                      mode === "equal"
                        ? "bg-[#E86C24] text-white"
                        : "border border-[#2C2C32] bg-[#1B1B1E] text-[#A0A0A8]"
                    }`}
                  >
                    Bobot Sama (0,25)
                  </button>
                  <button
                    type="button"
                    onClick={exportCsv}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2C2C32] bg-[#1B1B1E] px-2.5 py-1 text-[11px] text-[#FF9B5A] hover:border-[#E86C24]/50"
                  >
                    <Download className="h-3 w-3" />
                    CSV
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { key: "z" as const, label: "w1 · Kelas Zona (Z)", val: board.weights.z },
                  { key: "e" as const, label: "w2 · Paparan (E)", val: board.weights.e },
                  { key: "l" as const, label: "w3 · Lama T0→T2 (L)", val: board.weights.l },
                  { key: "v" as const, label: "w4 · Laporan Verif (V)", val: board.weights.v },
                ].map((s) => (
                  <div key={s.key} className="siaga-subcard p-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#A0A0A8]">{s.label}</span>
                      <span className="font-mono font-bold text-[#F07427]">{s.val.toFixed(3)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(customW[s.key] * 100)}
                      onChange={(ev) => {
                        setMode("custom");
                        setCustomW((prev) => ({ ...prev, [s.key]: Number(ev.target.value) / 100 }));
                      }}
                      className="mt-2 w-full accent-[#E86C24]"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#26262A] pt-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[#8E8E98]">Skala Zona KRB:</span>
                  <button
                    type="button"
                    onClick={() => setScale("equal_step")}
                    className={`rounded-lg px-2 py-1 text-[11px] ${
                      scale === "equal_step"
                        ? "border border-[#E86C24]/50 bg-[#2B1A11] text-[#FF9B5A]"
                        : "border border-[#2A2A2F] bg-[#1B1B1E] text-[#8E8E98]"
                    }`}
                  >
                    1 / 0,67 / 0,33 (Dasar)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScale("geometric")}
                    className={`rounded-lg px-2 py-1 text-[11px] ${
                      scale === "geometric"
                        ? "border border-[#E86C24]/50 bg-[#2B1A11] text-[#FF9B5A]"
                        : "border border-[#2A2A2F] bg-[#1B1B1E] text-[#8E8E98]"
                    }`}
                  >
                    1 / 0,50 / 0,25 (Uji Alt.)
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[#8E8E98]">Batas τ (menit):</span>
                  {[30, 60, 120].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setTau(v)}
                      className={`rounded-lg px-2 py-1 font-mono text-[11px] ${
                        tau === v
                          ? "bg-[#E86C24] text-white"
                          : "border border-[#2A2A2F] bg-[#1B1B1E] text-[#9A9AA4]"
                      }`}
                    >
                      {v}m
                    </button>
                  ))}
                  {mode === "custom" && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("roc");
                        setCustomW({ z: 0.521, e: 0.271, l: 0.146, v: 0.063 });
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-[#A0A0A8] hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" /> Reset
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Dirichlet Sensitivity Panel */}
            <div className="siaga-panel p-4 space-y-3 lg:col-span-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#F07427]" />
                  <h2 className="text-sm font-bold text-white">Uji Sensitivitas Bobot (Dirichlet)</h2>
                </div>
                <span className="rounded bg-[#2B1A11] border border-[#522D17] px-2 py-0.5 font-mono text-[10px] text-[#FF9B5A]">
                  {board.sensitivity.draws} sampel
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="siaga-subcard p-3">
                  <div className="text-[11px] text-[#8E8E98]">Rata-rata Spearman ρ</div>
                  <div className="mt-1 text-2xl font-bold text-[#F07427]">
                    {board.sensitivity.spearmanMean.toFixed(3)}
                  </div>
                  <div className="text-[10px] text-[#7A7A85]">
                    Rentang: {board.sensitivity.spearmanMin} – {board.sensitivity.spearmanMax}
                  </div>
                </div>
                <div className="siaga-subcard p-3">
                  <div className="text-[11px] text-[#8E8E98]">Ketahanan Top-3</div>
                  <div className="mt-1 text-2xl font-bold text-emerald-400">
                    {board.sensitivity.top3RetentionPct}%
                  </div>
                  <div className="text-[10px] text-[#7A7A85]">
                    ≥2 dari 3 teratas bertahan
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-between gap-2 rounded-xl border border-[#2A2A2F] bg-[#101012] px-3 py-2 text-[11px]">
                <span className="text-[#9A9AA4]">
                  vs Bobot Sama (0,25):{" "}
                  <strong className="font-mono text-white">{board.sensitivity.vsEqualWeightsSpearman}</strong>
                </span>
                <span className="text-[#9A9AA4]">
                  vs Skala (1/0,5/0,25):{" "}
                  <strong className="font-mono text-white">{board.sensitivity.vsGeometricScaleSpearman}</strong>
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-[#7E7E88]">{board.sensitivity.note}</p>
            </div>
          </section>

          {/* Priority Ranking Table */}
          <section className="siaga-panel p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">
                  Peringkat Wilayah Prioritas Tindak Lanjut ({board.activeRegionsCount} wilayah aktif Pintu = 1)
                </h2>
                <p className="text-[11px] text-[#8E8E98]">{board.disclaimer}</p>
              </div>
              <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[10px] font-semibold text-amber-300">
                PAPARAN: ESTIMASI (WorldPop R2024B Baseline) · USULAN TIM
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#26262A] text-[11px] text-[#8E8E98]">
                    <th className="py-2.5 pr-3">#</th>
                    <th className="py-2.5 pr-3">Wilayah (Kecamatan / Kab)</th>
                    <th className="py-2.5 pr-3">Pintu</th>
                    <th className="py-2.5 pr-3">Estimasi Paparan (KRB III/II/I)</th>
                    <th className="py-2.5 pr-3">Dekomposisi Z · E · L · V</th>
                    <th className="py-2.5 pr-3">Skor</th>
                    <th className="py-2.5">Pemicu Sistem (Bagian 7.5)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222226]">
                  {board.rows.map((r) => (
                    <tr key={r.kec_code} className={r.pintu === 0 ? "opacity-45" : ""}>
                      <td className="py-3 pr-3 font-mono font-bold text-[#F07427]">
                        {r.rank ?? "—"}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-white">{r.kec_name}</div>
                        <div className="text-[11px] text-[#8E8E98]">{r.kab_name}</div>
                        <div className="mt-0.5 text-[10px] text-[#6E6E78]">{r.pintu_reason}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            r.pintu === 1
                              ? "bg-[#2B1A11] text-[#FF9B5A] border border-[#E86C24]/40"
                              : "bg-[#1F1F23] text-[#7A7A85]"
                          }`}
                        >
                          {r.pintu}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-mono text-[#E4E4EA]">
                          ~{r.exposed_est.toLocaleString("id-ID")} jiwa
                        </div>
                        <div className="text-[10px] text-[#8E8E98]">
                          Rentang: {r.exposed_range_low.toLocaleString("id-ID")}–
                          {r.exposed_range_high.toLocaleString("id-ID")}
                        </div>
                        <div className="font-mono text-[10px] text-[#6E6E78]">
                          III:{r.pop_krb_iii.toLocaleString("id-ID")} / II:
                          {r.pop_krb_ii.toLocaleString("id-ID")} / I:
                          {r.pop_krb_i.toLocaleString("id-ID")}
                        </div>
                      </td>
                      <td className="py-3 pr-3 min-w-[200px]">
                        <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#1F1F23]">
                          <div
                            style={{ width: `${Math.round(r.contributions.z * 100)}%` }}
                            className="bg-[#E86C24]"
                            title={`Z: ${r.contributions.z}`}
                          />
                          <div
                            style={{ width: `${Math.round(r.contributions.e * 100)}%` }}
                            className="bg-amber-400"
                            title={`E: ${r.contributions.e}`}
                          />
                          <div
                            style={{ width: `${Math.round(r.contributions.l * 100)}%` }}
                            className="bg-rose-500"
                            title={`L: ${r.contributions.l}`}
                          />
                          <div
                            style={{ width: `${Math.round(r.contributions.v * 100)}%` }}
                            className="bg-emerald-400"
                            title={`V: ${r.contributions.v}`}
                          />
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[10px] text-[#9A9AA4]">
                          <span className="text-[#FF9B5A]">Z:{r.z_score}</span>
                          <span className="text-amber-300">E:{r.e_score}</span>
                          <span className="text-rose-300">L:{r.l_score}</span>
                          <span className="text-emerald-300">V:{r.v_score}</span>
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-mono text-base font-bold text-white">
                          {r.total_score.toFixed(3)}
                        </div>
                        <span
                          className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            r.tier === "Teratas"
                              ? "bg-rose-500/15 text-rose-300"
                              : r.tier === "Menengah"
                              ? "bg-[#2B1A11] text-[#FF9B5A]"
                              : "bg-[#1F1F23] text-[#8E8E98]"
                          }`}
                        >
                          {r.tier}
                        </span>
                      </td>
                      <td className="py-3 text-[11px] leading-snug text-[#B4B4BE] max-w-[260px]">
                        {r.trigger_action}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* TAB F7: Ringkasan Keputusan 1 Halaman */}
      {activeTab === "f7" && (
        <section className="siaga-panel p-6 space-y-5">
          {!user ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <Lock className="h-7 w-7 text-[#F07427]" />
              <div className="text-sm font-semibold text-white">
                Login Peran Diperlukan untuk Menyusun Ringkasan Keputusan (F7)
              </div>
              <p className="max-w-md text-xs text-[#9A9AA4]">
                Ringkasan 1 halaman untuk rapat koordinasi daerah memuat status konfirmasi T1–T3 dan laporan lapangan terverifikasi.
              </p>
              <button
                type="button"
                onClick={openLoginModal}
                className="rounded-xl bg-[#E86C24] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F07427]"
              >
                Masuk sebagai Pemda / ESDM
              </button>
            </div>
          ) : briefLoading || !brief ? (
            <div className="py-8 text-center text-xs text-[#8E8E98]">Menyusun dokumen ringkasan rapat...</div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#26262A] pb-4">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#FF9B5A]">
                    SIAGA OPS · Ringkasan Keputusan Rapat Koordinasi Daerah (1 Halaman)
                  </div>
                  <h2 className="mt-1 text-xl font-bold text-white">
                    Ringkasan Tindak Lanjut Rekomendasi Mitigasi Geologi
                  </h2>
                  <div className="mt-1 text-xs text-[#9A9AA4]">
                    Disusun oleh: {brief.generatedBy.name} ({brief.generatedBy.institution}) · Sumber data:{" "}
                    <strong className="text-white">MAGMA Indonesia, PVMBG</strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="no-print inline-flex items-center gap-1.5 rounded-xl bg-[#E86C24] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#F07427]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Cetak / Simpan PDF
                </button>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                {brief.decisionNotice}
              </div>

              {/* 1. Rekomendasi Resmi Aktif */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#FF9B5A]">
                  1. Rekomendasi Resmi PVMBG Aktif (Verbatim)
                </h3>
                {brief.activeLembar.slice(0, 2).map((l) => (
                  <div key={l.id} className="siaga-subcard p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{l.title}</span>
                      <span className="text-[11px] text-[#FF9B5A]">{l.status_label}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#D4D4DC]">{l.official_text}</p>
                  </div>
                ))}
              </div>

              {/* 2. Top-5 Wilayah Prioritas */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#FF9B5A]">
                  2. Wilayah Prioritas Teratas (Usulan MCDA ROC — Estimasi Paparan)
                </h3>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {brief.topPriorityRegions.slice(0, 6).map((r) => (
                    <div key={r.kec_code} className="siaga-subcard p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">
                          #{r.rank} {r.kec_name}
                        </span>
                        <span className="font-mono font-bold text-[#F07427]">
                          {r.total_score.toFixed(3)}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#8E8E98]">{r.kab_name}</div>
                      <div className="mt-1 text-[11px] text-[#D4D4DC]">
                        Est. terpapar: ~{r.exposed_est.toLocaleString("id-ID")} jiwa · {r.tier}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. Laporan Lapangan Terverifikasi & Status Komunikasi */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="siaga-subcard p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-300">
                    3. Laporan Lapangan Terverifikasi (F3 · SIMULASI)
                  </h3>
                  {brief.verifiedReports.length === 0 ? (
                    <p className="text-xs text-[#8E8E98]">Belum ada laporan terverifikasi.</p>
                  ) : (
                    brief.verifiedReports.map((rep) => (
                      <div key={rep.id} className="border-b border-[#26262A] pb-2 last:border-0 text-xs">
                        <div className="font-semibold text-white">
                          {rep.kec_name}, {rep.kab_name}{" "}
                          <span className="text-[10px] uppercase text-[#FF9B5A]">({rep.urgency})</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#B4B4BE]">{rep.condition_summary}</p>
                      </div>
                    ))
                  )}
                </div>

                <div className="siaga-subcard p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#FF9B5A]">
                    4. Status Komunikasi T0–T3 Daerah (SIMULASI)
                  </h3>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-[#121214] p-2.5">
                      <div className="text-[10px] text-[#8E8E98]">T1 Diterima / Total</div>
                      <div className="font-mono text-lg font-bold text-white">
                        {brief.communicationSummary.confirmedT1} / {brief.communicationSummary.totalDispatches}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#121214] p-2.5">
                      <div className="text-[10px] text-[#8E8E98]">T2 Tindak Lanjut</div>
                      <div className="font-mono text-lg font-bold text-[#F07427]">
                        {brief.communicationSummary.confirmedT2}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#121214] p-2.5">
                      <div className="text-[10px] text-[#8E8E98]">Median T0 → T1</div>
                      <div className="font-mono text-base font-bold text-emerald-300">
                        {brief.communicationSummary.medianT0ToT1Min ?? "—"} mnt
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#121214] p-2.5">
                      <div className="text-[10px] text-[#8E8E98]">Lewat SLA / Eskalasi</div>
                      <div className="font-mono text-base font-bold text-rose-400">
                        {brief.communicationSummary.overdueOrEscalated}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
