"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, Download, Lock, LogOut, RefreshCw, Upload, X } from "lucide-react";

interface StaffUser {
  id: string;
  email: string;
  name: string;
  role: "relawan" | "pemerintah";
  scopeKab: string[];
}

interface CheckinItem {
  id: string;
  user_label: string;
  kec_code: string;
  kec_name: string;
  kab_name: string;
  status: string;
  family_count: number;
  vulnerable_flags: string[];
  urgent_needs: string[];
  notes: string | null;
  verification_status: "pending" | "verified" | "rejected";
  verified_by: string | null;
  access_condition: string;
  evidence_photo_path: string | null;
  gov_status: string;
  is_simulation: boolean;
  created_at: string;
}

interface PriorityRow {
  kec_code: string;
  kec_name: string;
  kab_name: string;
  pop_total: number;
  exposed_lower: number;
  exposed_upper: number;
  vulnerable_pop: number;
  sample_zone_frac: number;
  checkins_total: number;
  checkins_terdampak_verified: number;
  checkins_pending: number;
  affected_people_verified: number;
  worst_access: string;
  coverage_gap_ratio: number;
  is_silent_zone_priority: boolean;
  priority_score: number;
  decomposition: {
    exposure: number;
    verifiedImpact: number;
    vulnerable: number;
    accessDisruption: number;
    coverageGap: number;
  };
  urgent_needs_summary: Record<string, number>;
}

interface AuditLogItem {
  id: number;
  actor_email: string;
  actor_role: string;
  action: string;
  entity_id: string;
  created_at: string;
}

interface HilirResponse {
  role: "relawan" | "pemerintah";
  scopeKab: string[];
  checkins: CheckinItem[];
  priorityReport: {
    weights: {
      exposure: number;
      verifiedImpact: number;
      vulnerable: number;
      accessDisruption: number;
      coverageGap: number;
    };
    rows: PriorityRow[];
    isSimulationOnly: boolean;
  };
  auditLogs: AuditLogItem[];
  simulationBanner: string;
}

export default function StaffWorkspace() {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [data, setData] = useState<HilirResponse | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [accessDraft, setAccessDraft] = useState<Record<string, string>>({});

  // Sensitivity weights (Pemerintah L4)
  const [wExp, setWExp] = useState(20);
  const [wImp, setWImp] = useState(25);
  const [wVuln, setWVuln] = useState(20);
  const [wAcc, setWAcc] = useState(20);
  const [wGap, setWGap] = useState(15);

  const loadWorkspaceData = useCallback(async () => {
    const qs = new URLSearchParams({
      w_exp: String(wExp / 100),
      w_imp: String(wImp / 100),
      w_vuln: String(wVuln / 100),
      w_acc: String(wAcc / 100),
      w_gap: String(wGap / 100),
    });
    const resp = await fetch(`/api/hilir/checkins?${qs.toString()}`);
    if (resp.ok) {
      const json = (await resp.json()) as HilirResponse;
      setData(json);
    }
  }, [wExp, wImp, wVuln, wAcc, wGap]);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((resp) => resp.json())
      .then((json) => {
        if (active) {
          setUser(json.authenticated ? json.user : null);
          setCheckingAuth(false);
        }
      })
      .catch(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const qs = new URLSearchParams({
      w_exp: String(wExp / 100),
      w_imp: String(wImp / 100),
      w_vuln: String(wVuln / 100),
      w_acc: String(wAcc / 100),
      w_gap: String(wGap / 100),
    });
    fetch(`/api/hilir/checkins?${qs.toString()}`)
      .then(async (resp) => ({ ok: resp.ok, json: await resp.json() }))
      .then(({ ok, json }) => {
        if (active && ok) setData(json as HilirResponse);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, wExp, wImp, wVuln, wAcc, wGap]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const resp = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const json = await resp.json();
    if (!resp.ok) {
      setAuthError(json.error || "Login gagal.");
      return;
    }
    setUser(json.user);
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setData(null);
  };

  const handleVerifyCheckin = async (id: string, verificationStatus: "verified" | "rejected") => {
    setBusyId(id);
    try {
      await fetch("/api/hilir/checkins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          verificationStatus,
          accessCondition: accessDraft[id],
        }),
      });
      await loadWorkspaceData();
    } finally {
      setBusyId(null);
    }
  };

  const handlePhotoUpload = async (id: string, file: File) => {
    setBusyId(id);
    try {
      const form = new FormData();
      form.append("file", file);
      const upResp = await fetch("/api/hilir/upload", { method: "POST", body: form });
      const upJson = await upResp.json();
      if (!upResp.ok) {
        setSyncMessage(upJson.error || "Gagal unggah bukti.");
        return;
      }
      await fetch("/api/hilir/checkins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, evidencePhotoPath: upJson.fileName }),
      });
      setSyncMessage(`Foto bukti lapangan tervalidasi (${upJson.fileName}) berhasil dilampirkan.`);
      await loadWorkspaceData();
    } finally {
      setBusyId(null);
    }
  };

  const handleGovStatusUpdate = async (id: string, govStatus: string) => {
    setBusyId(id);
    try {
      await fetch("/api/hilir/checkins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, govStatus }),
      });
      await loadWorkspaceData();
    } finally {
      setBusyId(null);
    }
  };

  const handleManualSync = async () => {
    setSyncMessage("Menjalankan sinkronisasi MAGMA...");
    const resp = await fetch("/api/sync?scope=quick", { method: "POST" });
    const json = await resp.json();
    setSyncMessage(json.message || "Selesai.");
  };

  const handleExportCsv = () => {
    if (!data) return;
    const headers = [
      "kec_code",
      "kec_name",
      "kab_name",
      "pop_total",
      "exposed_lower",
      "exposed_upper",
      "checkins_terdampak_verified",
      "worst_access",
      "coverage_gap_ratio",
      "priority_score",
    ];
    const lines = [
      headers.join(","),
      ...data.priorityReport.rows.map((r) =>
        [
          r.kec_code,
          `"${r.kec_name}"`,
          `"${r.kab_name}"`,
          r.pop_total,
          r.exposed_lower,
          r.exposed_upper,
          r.checkins_terdampak_verified,
          `"${r.worst_access}"`,
          r.coverage_gap_ratio,
          r.priority_score,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kamasi-prioritas-kecamatan-simulasi.csv";
    a.click();
  };

  if (checkingAuth) {
    return <div className="mx-auto max-w-5xl px-4 py-12 text-center text-slate-400">Memeriksa sesi staf...</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-5 shadow-xl">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center">
              <Lock className="h-5 w-5 text-amber-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Login Ruang Kerja Staf</h1>
              <p className="text-xs text-slate-400">
                Wajib autentikasi untuk verifikasi lapangan, unggah bukti, & dashboard pemerintah (RBAC).
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-300 mb-1">Email Staf</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="relawan.agam@kamasi.local"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Kata Sandi</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </div>
            {authError && (
              <div className="rounded-lg border border-red-500/40 bg-red-950/40 p-2 text-red-200">{authError}</div>
            )}
            <button
              type="submit"
              className="w-full rounded-lg bg-amber-500 hover:bg-amber-400 py-2 font-bold text-slate-950"
            >
              Masuk
            </button>
          </form>

          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-[11px] space-y-2">
            <div className="font-semibold text-slate-300">Akun Demo Lomba (Isi Otomatis):</div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "Relawan Agam", mail: "relawan.agam@kamasi.local" },
                { label: "Relawan Tanah Datar", mail: "relawan.td@kamasi.local" },
                { label: "Admin Pemerintah Sumbar", mail: "pemerintah.sumbar@kamasi.local" },
              ].map((acc) => (
                <button
                  key={acc.mail}
                  type="button"
                  onClick={() => {
                    setEmail(acc.mail);
                    setPassword("kamasi-demo-staf-2026");
                  }}
                  className="rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-1 text-amber-300"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-6">
      {/* Banner SIMULASI Wajib */}
      <div className="rounded-xl border-2 border-amber-500/60 bg-amber-950/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-amber-100">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
          <div>
            <p className="font-bold uppercase tracking-wide text-amber-300">
              {data?.simulationBanner || "SIMULASI — DATA HILIR UNTUK DEMONSTRASI"}
            </p>
            <p className="opacity-90 mt-0.5">
              Masuk sebagai: <b>{user.name}</b> ({user.role.toUpperCase()}) • Cakupan Wilayah:{" "}
              <code>{user.scopeKab.join(", ")}</code>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {user.role === "pemerintah" && (
            <button
              type="button"
              onClick={handleManualSync}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sinkron MAGMA
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </div>

      {syncMessage && (
        <div className="rounded-lg border border-sky-500/40 bg-sky-950/30 px-4 py-2 text-xs text-sky-200">
          {syncMessage}
        </div>
      )}

      {data && (
        <>
          {/* Antrean Check-in (Relawan = Pending+Verified di wilayahnya, Pemerintah = Verified saja) */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">
                  {user.role === "relawan"
                    ? "L3 — Antrean Verifikasi Operasional (Sesuai scope_kab)"
                    : "L4 — Rekap Tiket Korban Terverifikasi Operasional"}
                </h2>
                <p className="text-xs text-slate-400">
                  {user.role === "relawan"
                    ? "Hanya tiket di kabupaten penugasan Anda yang tampil. Lakukan kontak/verifikasi dan catat kondisi akses jalan."
                    : "Dashboard Pemerintah hanya menampilkan tiket yang sudah disahkan relawan (human-in-the-loop)."}
                </p>
              </div>
              <span className="rounded bg-amber-500/20 px-2 py-1 text-[11px] font-bold text-amber-300 border border-amber-500/30">
                {data.checkins.length} Tiket (SIMULASI)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.checkins.map((c) => (
                <div key={c.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-white">
                      {c.kec_name}, {c.kab_name}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          c.verification_status === "verified"
                            ? "bg-emerald-600/30 text-emerald-300 border border-emerald-500/40"
                            : c.verification_status === "rejected"
                            ? "bg-rose-600/30 text-rose-300 border border-rose-500/40"
                            : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                        }`}
                      >
                        {c.verification_status}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                        {c.gov_status}
                      </span>
                    </div>
                  </div>

                  <div className="text-slate-400">
                    {c.user_label} • Keluarga: <b>{c.family_count} orang</b> • Rentan:{" "}
                    <b>{c.vulnerable_flags.join(", ") || "-"}</b>
                  </div>
                  <div className="text-slate-300">
                    Kebutuhan mendesak: <b>{c.urgent_needs.join(", ") || "-"}</b> • Akses jalan:{" "}
                    <b>{c.access_condition}</b>
                  </div>
                  {c.notes && <p className="text-slate-400 italic">&quot;{c.notes}&quot;</p>}

                  {c.evidence_photo_path && (
                    <div className="text-[11px] text-sky-300">
                      Bukti terlampir:{" "}
                      <a
                        href={`/api/hilir/upload?file=${encodeURIComponent(c.evidence_photo_path)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline"
                      >
                        {c.evidence_photo_path} ↗
                      </a>
                    </div>
                  )}

                  {user.role === "relawan" && (
                    <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center gap-2">
                      <select
                        value={accessDraft[c.id] || c.access_condition}
                        onChange={(e) => setAccessDraft((p) => ({ ...p, [c.id]: e.target.value }))}
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                      >
                        <option value="Lancar">Akses: Lancar</option>
                        <option value="Terbatas">Akses: Terbatas</option>
                        <option value="Terputus">Akses: Terputus</option>
                      </select>

                      <label className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 cursor-pointer hover:bg-slate-800">
                        <Upload className="h-3 w-3" />
                        Foto Bukti
                        <input
                          type="file"
                          accept="image/png,image/jpeg"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handlePhotoUpload(c.id, f);
                          }}
                        />
                      </label>

                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleVerifyCheckin(c.id, "verified")}
                        className="inline-flex items-center gap-1 rounded bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        <Check className="h-3 w-3" />
                        Verifikasi
                      </button>
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleVerifyCheckin(c.id, "rejected")}
                        className="inline-flex items-center gap-1 rounded bg-rose-700 hover:bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        <X className="h-3 w-3" />
                        Tolak/Duplikat
                      </button>
                    </div>
                  )}

                  {user.role === "pemerintah" && (
                    <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-400 mr-1">Status Tindak Lanjut:</span>
                      {["Diterima", "Tim Dikirim", "Ditangani"].map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => handleGovStatusUpdate(c.id, st)}
                          className={`rounded px-2 py-1 text-[11px] border ${
                            c.gov_status === st
                              ? "bg-amber-500 text-slate-950 border-amber-400 font-bold"
                              : "bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800"
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* L1 + L4 Coverage Gap BPS & Skor Prioritas Transparan */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  L1 + L4 — Coverage Gap BPS × MAGMA & Rekomendasi Prioritas Kecamatan
                </h2>
                <p className="text-xs text-slate-400">
                  Estimasi tingkat kecamatan dengan asumsi penduduk merata (bukan data resmi paparan). Skor hanya
                  rekomendasi pendukung keputusan admin.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Ekspor CSV
              </button>
            </div>

            {/* Uji Sensitivitas Bobot */}
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
              {[
                { label: "Paparan BPS", val: wExp, set: setWExp },
                { label: "Dampak Terverifikasi", val: wImp, set: setWImp },
                { label: "Kelompok Rentan", val: wVuln, set: setWVuln },
                { label: "Akses Terputus", val: wAcc, set: setWAcc },
                { label: "Coverage Gap", val: wGap, set: setWGap },
              ].map((s) => (
                <label key={s.label} className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>{s.label}</span>
                    <span className="font-mono text-amber-300">{s.val}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    value={s.val}
                    onChange={(e) => s.set(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </label>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                    <th className="py-2 px-2">Kecamatan</th>
                    <th className="py-2 px-2">Kisaran Paparan BPS</th>
                    <th className="py-2 px-2">Check-in (Verif / Pending)</th>
                    <th className="py-2 px-2">Akses</th>
                    <th className="py-2 px-2">Coverage Gap</th>
                    <th className="py-2 px-2">Dekomposisi Skor</th>
                    <th className="py-2 px-2 text-right">Skor Rekomendasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {data.priorityReport.rows.map((r) => (
                    <tr key={r.kec_code} className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-2">
                        <div className="font-semibold text-white">{r.kec_name}</div>
                        <div className="text-[11px] text-slate-400">{r.kab_name}</div>
                        {r.is_silent_zone_priority && (
                          <span className="mt-1 inline-block rounded bg-rose-600/30 border border-rose-500/40 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                            Prioritas Tim Sisir
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-slate-300">
                        {r.exposed_lower.toLocaleString("id-ID")} – {r.exposed_upper.toLocaleString("id-ID")} jiwa
                        <div className="text-[10px] text-slate-500">
                          Rentan (0–4 & ≥65 th): {r.vulnerable_pop.toLocaleString("id-ID")}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-slate-200">
                        {r.checkins_total} total ({r.checkins_terdampak_verified} verif / {r.checkins_pending} pending)
                      </td>
                      <td className="py-2.5 px-2">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                            r.worst_access === "Terputus"
                              ? "bg-rose-600/30 text-rose-200"
                              : r.worst_access === "Terbatas"
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {r.worst_access}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 font-mono text-amber-300">
                        {Math.round(r.coverage_gap_ratio * 100)}%
                      </td>
                      <td className="py-2.5 px-2 text-[10px] text-slate-400">
                        Pap:{r.decomposition.exposure} + Dmp:{r.decomposition.verifiedImpact} + Rnt:
                        {r.decomposition.vulnerable} + Aks:{r.decomposition.accessDisruption} + Gap:
                        {r.decomposition.coverageGap}
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        <span className="rounded-lg bg-amber-500/20 border border-amber-500/40 px-2.5 py-1 font-bold text-amber-300">
                          {r.priority_score} / 100
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Audit Log untuk Pemerintah */}
          {user.role === "pemerintah" && data.auditLogs.length > 0 && (
            <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
              <h2 className="text-sm font-bold text-white">Audit Trail Operasional & Keputusan</h2>
              <div className="max-h-48 overflow-y-auto text-[11px] space-y-1 font-mono text-slate-300">
                {data.auditLogs.map((a) => (
                  <div key={a.id} className="rounded bg-slate-950 px-2.5 py-1.5 border border-slate-800">
                    [{a.created_at}] {a.actor_email} ({a.actor_role}) → {a.action} ({a.entity_id})
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
