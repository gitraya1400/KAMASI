"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Handshake,
  Lock,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";
import { useOpsAuth } from "@/components/auth/AuthContext";
import { usePipelineStream } from "@/hooks/usePipelineStream";

interface FieldReport {
  id: string;
  reporter_name: string;
  kab_name: string;
  kec_code: string;
  kec_name: string;
  hazard_type: string;
  condition_summary: string;
  needs_list: string[];
  urgency: string;
  photo_path: string | null;
  verification_status: string;
  verified_by: string | null;
  verified_role: string | null;
  verification_note: string | null;
  can_verify: boolean;
  is_simulation: boolean;
  created_at: string;
}

interface AreaOpt {
  kec_code: string;
  kec_name: string;
  kab_name: string;
}

interface CollabOffer {
  email: string;
  name: string;
  status: "menunggu" | "diterima" | "ditolak";
  note: string;
  progressNote?: string;
  updatedAt: string;
}

interface CollabTask {
  id: string;
  kab_name: string;
  kec_name: string;
  title: string;
  action_category: string;
  description: string;
  needed_volunteers: number;
  prohibited_zone_guard: string;
  opened_by: string;
  status: string;
  offers: CollabOffer[];
  can_manage: boolean;
}

export default function LapanganWorkspace() {
  const { user, openLoginModal } = useOpsAuth();
  const [tab, setTab] = useState<"f3" | "f5">("f3");

  const [reports, setReports] = useState<FieldReport[]>([]);
  const [areas, setAreas] = useState<AreaOpt[]>([]);
  const [tasks, setTasks] = useState<CollabTask[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Form F3
  const [kecCode, setKecCode] = useState("1306070");
  const [hazardType, setHazardType] = useState<"VOLCANO" | "GROUNDMOVE" | "QUAKE">("VOLCANO");
  const [summary, setSummary] = useState("");
  const [needsRaw, setNeedsRaw] = useState("Masker medis, Penerusan teks rekomendasi resmi");
  const [urgency, setUrgency] = useState<"rendah" | "sedang" | "tinggi">("sedang");
  const [photoConsent, setPhotoConsent] = useState(false);
  const [uploadedPhoto, setUploadedPhoto] = useState<string | null>(null);
  const [verifNotes, setVerifNotes] = useState<Record<string, string>>({});

  // Form F5 (Pemda/ESDM open collaboration)
  const [showNewTask, setShowNewTask] = useState(false);
  const [taskKab, setTaskKab] = useState("KABUPATEN AGAM");
  const [taskKec, setTaskKec] = useState("Candung");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskCategory, setTaskCategory] = useState<
    | "Penyampaian informasi ke warga"
    | "Kesiapsiagaan"
    | "Pendampingan warga di zona aman"
    | "Dukungan data & laporan lapangan"
  >("Penyampaian informasi ke warga");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskGuard, setTaskGuard] = useState(
    "Kegiatan hanya dilaksanakan pada titik aman di luar radius larangan rekomendasi PVMBG."
  );
  const [offerNotes, setOfferNotes] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    if (!user) return;
    const [rRep, rKol] = await Promise.all([
      fetch("/api/lapangan", { cache: "no-store" }),
      fetch("/api/kolaborasi", { cache: "no-store" }),
    ]);
    if (rRep.ok) {
      const d = (await rRep.json()) as { reports: FieldReport[]; areas: AreaOpt[] };
      setReports(d.reports);
      setAreas(d.areas);
    }
    if (rKol.ok) {
      const d = (await rKol.json()) as { tasks: CollabTask[] };
      setTasks(d.tasks);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      fetch("/api/lapangan", { cache: "no-store" }).then((r) =>
        r.ok ? (r.json() as Promise<{ reports: FieldReport[]; areas: AreaOpt[] }>) : null
      ),
      fetch("/api/kolaborasi", { cache: "no-store" }).then((r) =>
        r.ok ? (r.json() as Promise<{ tasks: CollabTask[] }>) : null
      ),
    ])
      .then(([repData, kolData]) => {
        if (!active) return;
        if (repData) {
          setReports(repData.reports);
          setAreas(repData.areas);
        }
        if (kolData) {
          setTasks(kolData.tasks);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  usePipelineStream({
    onEvent: (evt) => {
      if (evt.type === "laporan_updated" || evt.type === "kolaborasi_updated") {
        void loadAll();
      }
    },
  });

  const handlePhotoUpload = async (file: File | null) => {
    if (!file) return;
    if (!photoConsent) {
      setFeedback("Centang kotak persetujuan pelapor terlebih dahulu sebelum mengunggah foto.");
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("consent", "true");
      const r = await fetch("/api/lapangan/upload", { method: "POST", body: fd });
      const d = (await r.json()) as { ok?: boolean; fileName?: string; error?: string };
      if (!r.ok || !d.fileName) {
        setFeedback(`Unggah foto gagal: ${d.error || "Berkas ditolak."}`);
      } else {
        setUploadedPhoto(d.fileName);
        setFeedback("Foto tervalidasi (magic bytes) dan metadata EXIF telah dihapus otomatis.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const needsList = needsRaw
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length >= 2);
      const r = await fetch("/api/lapangan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kecCode,
          hazardType,
          conditionSummary: summary,
          needsList,
          urgency,
          photoPath: uploadedPhoto,
          photoConsent,
        }),
      });
      const d = (await r.json()) as { ok?: boolean; message?: string; error?: string };
      if (!r.ok) {
        setFeedback(`Gagal mengirim laporan: ${d.error || "Input tidak valid."}`);
      } else {
        setSummary("");
        setUploadedPhoto(null);
        setFeedback(d.message || "Laporan lapangan berhasil dikirim.");
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyReport = async (
    id: string,
    verificationStatus: "terverifikasi" | "butuh_evaluasi_pvmbg" | "ditolak"
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      const r = await fetch("/api/lapangan", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          verificationStatus,
          verificationNote: verifNotes[id] || "",
        }),
      });
      const d = (await r.json()) as { ok?: boolean; error?: string };
      if (!r.ok) {
        setFeedback(`Verifikasi gagal: ${d.error || "Akses ditolak."}`);
      } else {
        setFeedback(`Status laporan ${id} diperbarui menjadi ${verificationStatus} & dicatat di Audit Log.`);
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const r = await fetch("/api/kolaborasi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kabName: taskKab,
          kecName: taskKec,
          title: taskTitle,
          actionCategory: taskCategory,
          description: taskDesc,
          neededVolunteers: 5,
          prohibitedZoneGuard: taskGuard,
        }),
      });
      const d = (await r.json()) as { ok?: boolean; error?: string };
      if (!r.ok) {
        setFeedback(`Gagal membuka kebutuhan: ${d.error || "Akses ditolak."}`);
      } else {
        setShowNewTask(false);
        setTaskTitle("");
        setTaskDesc("");
        setFeedback("Daftar kebutuhan kolaborasi dibuka dan terlihat oleh relawan terdaftar.");
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCollabAction = async (payload: Record<string, unknown>) => {
    setBusy(true);
    setFeedback(null);
    try {
      const r = await fetch("/api/kolaborasi", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = (await r.json()) as { ok?: boolean; error?: string };
      if (!r.ok) {
        setFeedback(`Aksi gagal: ${d.error || "Tidak diizinkan."}`);
      } else {
        setFeedback("Status kolaborasi diperbarui & tercatat di Audit Log.");
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const verifBadge = (st: string) => {
    if (st === "terverifikasi") return "border-emerald-500/35 bg-emerald-500/10 text-emerald-300";
    if (st === "butuh_evaluasi_pvmbg") return "border-[#E86C24]/45 bg-[#2B1A11] text-[#FF9B5A]";
    if (st === "ditolak") return "border-rose-500/35 bg-rose-500/10 text-rose-300";
    return "border-amber-500/35 bg-amber-500/10 text-amber-300";
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-4 py-4 sm:px-6">
      {/* Hero Banner */}
      <section className="siaga-hero-card rounded-2xl p-5 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 px-3 py-1 text-[11px] font-medium">
              <Users className="h-3.5 w-3.5" />
              F3 Laporan Lapangan Terstruktur &amp; F5 Kolaborasi Pemerintah–Relawan
            </div>
            <h1 className="mt-2.5 text-xl font-bold tracking-tight sm:text-2xl">
              Jalur Naik Relawan &amp; Komunitas → Verifikasi → Kolaborasi Aman
            </h1>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-orange-100/85">
              Mengubah pola relawan bergerak sendiri menjadi laporan terstruktur yang diverifikasi ESDM/Pemda, lalu
              dihubungkan pada daftar kebutuhan resmi di luar zona larangan rekomendasi PVMBG.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("f3")}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                tab === "f3"
                  ? "bg-black/45 text-white border border-white/30"
                  : "bg-black/20 text-orange-100/80 border border-white/10"
              }`}
            >
              F3 · Laporan Lapangan ({reports.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("f5")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                tab === "f5"
                  ? "bg-black/45 text-white border border-white/30"
                  : "bg-black/20 text-orange-100/80 border border-white/10"
              }`}
            >
              <Handshake className="h-3.5 w-3.5" />
              F5 · Kolaborasi Pemda–Relawan ({tasks.length})
            </button>
          </div>
        </div>
      </section>

      {feedback && (
        <div className="rounded-xl border border-[#E86C24]/45 bg-[#2B1A11] px-4 py-2.5 text-xs text-[#FFB37E]">
          {feedback}
        </div>
      )}

      {!user ? (
        <div className="siaga-panel flex flex-col items-center justify-center gap-3 py-14 text-center">
          <Lock className="h-8 w-8 text-[#F07427]" />
          <div className="text-base font-bold text-white">Autentikasi Peran Diperlukan</div>
          <p className="max-w-md text-xs text-[#9A9AA4]">
            Sesuai Bagian 6 &amp; 13, laporan lapangan memuat lokasi &amp; foto sehingga wajib login. Masuk sebagai
            Relawan, Pemda, atau ESDM untuk mengakses antrean dan kolaborasi.
          </p>
          <button
            type="button"
            onClick={openLoginModal}
            className="rounded-xl bg-[#E86C24] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#F07427]"
          >
            Masuk Peran (ESDM / Pemda / Relawan)
          </button>
        </div>
      ) : tab === "f3" ? (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Form Kirim Laporan Terstruktur */}
          <form onSubmit={handleSubmitReport} className="siaga-panel p-5 space-y-3 lg:col-span-5 h-fit">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Kirim Laporan Lapangan Terstruktur</h2>
              <span className="rounded border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                SIMULASI
              </span>
            </div>

            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-[11px] leading-relaxed text-rose-200">
              <strong>Batas Keselamatan Relawan:</strong> Dilarang memasuki zona yang dilarang rekomendasi resmi
              PVMBG. Laporan awal berstatus <em>Belum Terverifikasi</em> hingga diverifikasi Pos PGA/ESDM atau Pemda.
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] text-[#A0A0A8]">Lokasi Kecamatan</label>
                <select
                  value={kecCode}
                  onChange={(e) => setKecCode(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#2C2C32] bg-[#0E0E10] px-3 py-2 text-xs text-white"
                >
                  {areas.map((a) => (
                    <option key={a.kec_code} value={a.kec_code}>
                      {a.kec_name} ({a.kab_name})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#A0A0A8]">Jenis Bahaya &amp; Urgensi</label>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  <select
                    value={hazardType}
                    onChange={(e) => setHazardType(e.target.value as "VOLCANO" | "GROUNDMOVE" | "QUAKE")}
                    className="rounded-xl border border-[#2C2C32] bg-[#0E0E10] px-2 py-2 text-xs text-white"
                  >
                    <option value="VOLCANO">Gunung Api</option>
                    <option value="GROUNDMOVE">Gerakan Tanah</option>
                    <option value="QUAKE">Gempa</option>
                  </select>
                  <select
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value as "rendah" | "sedang" | "tinggi")}
                    className="rounded-xl border border-[#2C2C32] bg-[#0E0E10] px-2 py-2 text-xs text-white"
                  >
                    <option value="rendah">Rendah</option>
                    <option value="sedang">Sedang</option>
                    <option value="tinggi">Tinggi</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#A0A0A8]">Ringkasan Kondisi Lapangan</label>
              <textarea
                rows={3}
                required
                minLength={10}
                placeholder="Contoh: Hujan abu tipis teramati di luar radius 3 km, warga membutuhkan masker..."
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#2C2C32] bg-[#0E0E10] px-3 py-2 text-xs text-white outline-none focus:border-[#E86C24]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#A0A0A8]">
                Kebutuhan Mendesak (pisahkan dengan koma)
              </label>
              <input
                value={needsRaw}
                onChange={(e) => setNeedsRaw(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#2C2C32] bg-[#0E0E10] px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="siaga-subcard p-3 space-y-2">
              <label className="flex items-start gap-2 text-[11px] text-[#D4D4DC]">
                <input
                  type="checkbox"
                  checked={photoConsent}
                  onChange={(e) => setPhotoConsent(e.target.checked)}
                  className="mt-0.5 accent-[#E86C24]"
                />
                <span>
                  Saya menyetujui pelampiran foto lapangan untuk verifikasi operasional (metadata EXIF &amp; GPS kamera
                  akan dihapus otomatis di server).
                </span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2E2E36] bg-[#141416] px-3 py-1.5 text-[11px] text-[#FF9B5A] hover:border-[#E86C24]/50">
                <Camera className="h-3.5 w-3.5" />
                <span>{uploadedPhoto ? `Terunggah: ${uploadedPhoto}` : "Unggah Foto JPEG/PNG (maks 5 MB)"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  className="hidden"
                  onChange={(e) => void handlePhotoUpload(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#E86C24] py-2.5 text-xs font-semibold text-white hover:bg-[#F07427] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Kirim Laporan Lapangan (Status Awal: Belum Terverifikasi)
            </button>
          </form>

          {/* Antrean Laporan & Verifikasi ESDM / Pemda */}
          <div className="siaga-panel p-5 space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">Antrean &amp; Arsip Laporan Lapangan</h2>
                <p className="text-[11px] text-[#8E8E98]">
                  Verifikasi dilakukan oleh Pos PGA/ESDM atau Pemda sesuai cakupan kabupaten
                </p>
              </div>
              <span className="rounded bg-[#1B1B1E] border border-[#2C2C32] px-2 py-0.5 text-[10px] text-[#A0A0A8]">
                Peran Anda: <strong className="uppercase text-[#FF9B5A]">{user.role}</strong>
              </span>
            </div>

            <div className="space-y-3">
              {reports.map((rep) => (
                <div key={rep.id} className="siaga-subcard p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-white">
                          Kec. {rep.kec_name}, {rep.kab_name}
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${verifBadge(
                            rep.verification_status
                          )}`}
                        >
                          {rep.verification_status.replaceAll("_", " ")}
                        </span>
                        <span className="rounded bg-[#141416] border border-[#2A2A2F] px-1.5 py-0.5 text-[10px] uppercase text-[#9A9AA4]">
                          {rep.urgency}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#8E8E98]">Pelapor: {rep.reporter_name}</div>
                    </div>
                    <span className="font-mono text-[10px] text-[#6E6E78]">{rep.id}</span>
                  </div>

                  <p className="text-xs leading-relaxed text-[#E4E4EA]">{rep.condition_summary}</p>

                  {rep.needs_list.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {rep.needs_list.map((n) => (
                        <span
                          key={n}
                          className="rounded-md border border-[#2E2E36] bg-[#141416] px-2 py-0.5 text-[10px] text-[#D4D4DC]"
                        >
                          {n}
                        </span>
                      ))}
                    </div>
                  )}

                  {rep.photo_path && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/lapangan/upload?file=${encodeURIComponent(rep.photo_path)}`}
                      alt="Bukti lapangan"
                      className="h-36 w-auto rounded-lg border border-[#2A2A2F] object-cover"
                    />
                  )}

                  {rep.verification_note && (
                    <div className="rounded-lg border border-[#2A2A2F] bg-[#121214] px-3 py-2 text-[11px] text-[#B4B4BE]">
                      <strong className="text-emerald-300">Catatan Verifikator ({rep.verified_role}):</strong>{" "}
                      {rep.verification_note}
                    </div>
                  )}

                  {rep.can_verify && (
                    <div className="space-y-2 border-t border-[#26262A] pt-2.5">
                      <input
                        type="text"
                        placeholder="Catatan verifikasi teknis / evaluasi lapangan..."
                        value={verifNotes[rep.id] || ""}
                        onChange={(e) => setVerifNotes((p) => ({ ...p, [rep.id]: e.target.value }))}
                        className="w-full rounded-lg border border-[#2C2C32] bg-[#0E0E10] px-3 py-1.5 text-xs text-white"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleVerifyReport(rep.id, "terverifikasi")}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Verifikasi Sah
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleVerifyReport(rep.id, "butuh_evaluasi_pvmbg")}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E86C24]/45 bg-[#2B1A11] px-2.5 py-1 text-[11px] font-semibold text-[#FF9B5A]"
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Teruskan Evaluasi Pos PGA / PVMBG
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleVerifyReport(rep.id, "ditolak")}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-300"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Tolak
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* TAB F5: Kolaborasi Pemda - Relawan */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 siaga-panel p-4">
            <div className="text-xs text-[#D4D4DC]">
              <strong className="text-[#FF9B5A]">Prinsip Kolaborasi (Bagian 5 &amp; 7.5):</strong> Pemda membuka daftar
              kebutuhan aman → Relawan menyatakan kesediaan → <strong>Pemda menerima atau menolak</strong>. Dilarang
              mengarahkan relawan masuk ke zona larangan rekomendasi PVMBG.
            </div>
            {(user.role === "pemda" || user.role === "esdm" || user.role === "admin") && (
              <button
                type="button"
                onClick={() => setShowNewTask((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#E86C24] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#F07427]"
              >
                <Plus className="h-3.5 w-3.5" />
                Buka Kebutuhan Kolaborasi
              </button>
            )}
          </div>

          {showNewTask && (
            <form onSubmit={handleCreateTask} className="siaga-panel p-5 space-y-3 border-[#E86C24]/45">
              <h3 className="text-sm font-bold text-white">Buka Daftar Kebutuhan Kolaborasi Pemda [SIMULASI]</h3>
              <div className="grid gap-3 md:grid-cols-3">
                <select
                  value={taskKab}
                  onChange={(e) => setTaskKab(e.target.value)}
                  className="rounded-xl border border-[#2C2C32] bg-[#0E0E10] px-3 py-2 text-xs text-white"
                >
                  <option value="KABUPATEN AGAM">KABUPATEN AGAM</option>
                  <option value="KABUPATEN TANAH DATAR">KABUPATEN TANAH DATAR</option>
                  <option value="KOTA BUKITTINGGI">KOTA BUKITTINGGI</option>
                  <option value="KOTA PADANG">KOTA PADANG</option>
                </select>
                <input
                  required
                  placeholder="Kecamatan / Nagari"
                  value={taskKec}
                  onChange={(e) => setTaskKec(e.target.value)}
                  className="rounded-xl border border-[#2C2C32] bg-[#0E0E10] px-3 py-2 text-xs text-white"
                />
                <select
                  value={taskCategory}
                  onChange={(e) => setTaskCategory(e.target.value as typeof taskCategory)}
                  className="rounded-xl border border-[#2C2C32] bg-[#0E0E10] px-3 py-2 text-xs text-white"
                >
                  <option value="Penyampaian informasi ke warga">Penyampaian informasi ke warga</option>
                  <option value="Kesiapsiagaan">Kesiapsiagaan</option>
                  <option value="Pendampingan warga di zona aman">Pendampingan warga di zona aman</option>
                  <option value="Dukungan data & laporan lapangan">Dukungan data &amp; laporan lapangan</option>
                </select>
              </div>
              <input
                required
                placeholder="Judul kegiatan kolaborasi"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                className="w-full rounded-xl border border-[#2C2C32] bg-[#0E0E10] px-3 py-2 text-xs text-white"
              />
              <textarea
                required
                rows={2}
                placeholder="Deskripsi kebutuhan dukungan relawan..."
                value={taskDesc}
                onChange={(e) => setTaskDesc(e.target.value)}
                className="w-full rounded-xl border border-[#2C2C32] bg-[#0E0E10] px-3 py-2 text-xs text-white"
              />
              <input
                required
                value={taskGuard}
                onChange={(e) => setTaskGuard(e.target.value)}
                className="w-full rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewTask(false)}
                  className="rounded-xl border border-[#2C2C32] px-3 py-1.5 text-xs text-[#A0A0A8]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#E86C24] px-4 py-1.5 text-xs font-semibold text-white"
                >
                  Publikasikan Kebutuhan
                </button>
              </div>
            </form>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {tasks.map((t) => (
              <div key={t.id} className="siaga-panel p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded bg-[#2B1A11] border border-[#522D17] px-2 py-0.5 text-[10px] font-semibold text-[#FF9B5A]">
                      {t.action_category}
                    </span>
                    <h3 className="mt-1.5 text-sm font-bold text-white">{t.title}</h3>
                    <div className="text-[11px] text-[#8E8E98]">
                      Kec. {t.kec_name}, {t.kab_name} · Dibuka oleh {t.opened_by}
                    </div>
                  </div>
                  <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                    {t.status}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-[#D4D4DC]">{t.description}</p>

                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
                  <strong>Batas Zona Aman:</strong> {t.prohibited_zone_guard}
                </div>

                {/* Daftar Kesediaan Relawan */}
                <div className="space-y-2 border-t border-[#26262A] pt-3">
                  <div className="text-[11px] font-semibold text-[#A0A0A8]">
                    Kesediaan Relawan ({t.offers.length} / target {t.needed_volunteers})
                  </div>
                  {t.offers.map((o) => (
                    <div key={o.email} className="siaga-subcard p-3 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-white">{o.name}</span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            o.status === "diterima"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : o.status === "ditolak"
                              ? "bg-rose-500/15 text-rose-300"
                              : "bg-amber-500/15 text-amber-300"
                          }`}
                        >
                          {o.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#B4B4BE]">{o.note}</div>
                      {o.progressNote && (
                        <div className="text-[11px] text-emerald-300">Progres: {o.progressNote}</div>
                      )}
                      {t.can_manage && o.status === "menunggu" && (
                        <div className="flex gap-1.5 pt-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleCollabAction({
                                taskId: t.id,
                                action: "decide_offer",
                                volunteerEmail: o.email,
                                decision: "diterima",
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Terima (Pemda)
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleCollabAction({
                                taskId: t.id,
                                action: "decide_offer",
                                volunteerEmail: o.email,
                                decision: "ditolak",
                              })
                            }
                            className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] text-rose-200"
                          >
                            Tolak
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Tombol Kesediaan Relawan */}
                {user.role === "relawan" && t.status !== "selesai" && (
                  <div className="flex gap-2 border-t border-[#26262A] pt-3">
                    <input
                      type="text"
                      placeholder="Catatan kesiapan / progres lapangan (di luar zona larangan)..."
                      value={offerNotes[t.id] || ""}
                      onChange={(e) => setOfferNotes((p) => ({ ...p, [t.id]: e.target.value }))}
                      className="flex-1 rounded-lg border border-[#2C2C32] bg-[#0E0E10] px-3 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleCollabAction({
                          taskId: t.id,
                          action: t.offers.some((o) => o.email === user.email && o.status === "diterima")
                            ? "update_progress"
                            : "offer",
                          note: offerNotes[t.id] || "",
                        })
                      }
                      className="rounded-lg bg-[#E86C24] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#F07427]"
                    >
                      {t.offers.some((o) => o.email === user.email && o.status === "diterima")
                        ? "Perbarui Progres"
                        : "Nyatakan Kesediaan"}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
