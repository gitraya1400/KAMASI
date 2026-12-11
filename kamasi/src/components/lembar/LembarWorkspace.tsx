"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  Lock,
  Plus,
  Send,
  ShieldAlert,
} from "lucide-react";
import HazardAttributionFooter from "@/components/common/HazardAttributionFooter";
import { useOpsAuth } from "@/components/auth/AuthContext";
import { usePipelineStream } from "@/hooks/usePipelineStream";

interface ExtractedAction {
  id: string;
  taxonomyId: number;
  category: string;
  suggestedAction: string;
  actor: string;
  sourceClause: string;
  radiusKm: number | null;
  label: string;
}

interface DispatchRow {
  id: string;
  lembar_id: string;
  kab_name: string;
  kec_name: string | null;
  jabatan: string;
  instansi: string;
  t0_at: string;
  sent_at: string;
  t1_received_at: string | null;
  t1_understood: boolean;
  t2_action_at: string | null;
  t2_action_note: string | null;
  t3_completed_at: string | null;
  t3_completion_note: string | null;
  kendala_note: string | null;
  status: string;
  sla_minutes: number;
  elapsed_minutes: number;
  is_overdue: boolean;
  escalated_at: string | null;
  escalated_to: string | null;
  confirmed_by: string | null;
  can_confirm: boolean;
  is_simulation: boolean;
}

interface LembarItem {
  id: string;
  source_type: string;
  hazard_type: string;
  volcano_code: string | null;
  title: string;
  status_label: string;
  official_text: string;
  official_number: string | null;
  official_share_url: string | null;
  extracted_actions: ExtractedAction[];
  affected_areas: Array<{ kab_name: string; krb_zones?: string[] }>;
  t0_issued_at: string;
  sla_minutes: number;
  is_simulation: boolean;
  dispatch_count: number;
  dispatches: DispatchRow[];
  helicorders: Array<{ scnl: string; station: string | null; preview_url: string | null }>;
}

function fmtShortWib(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

function statusPill(status: string, isOverdue: boolean) {
  if (status === "selesai") return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (status === "eskalasi" || isOverdue) return "border-rose-200 bg-rose-50 text-rose-700";
  if (status === "kendala") return "border-amber-200 bg-amber-50 text-amber-800";
  if (status === "ditindaklanjuti") return "border-[#F6C8A6] bg-[#FFF1E6] text-[#C85312]";
  if (status === "diterima") return "border-sky-200 bg-sky-50 text-sky-700";
  return "border-[#E6E4DF] bg-[#F4F3EF] text-[#52525B]";
}

export default function LembarWorkspace() {
  const { user, openLoginModal } = useOpsAuth();
  const [items, setItems] = useState<LembarItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionNotes, setActionNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showHeli, setShowHeli] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const [showSimForm, setShowSimForm] = useState(false);
  const [simTitle, setSimTitle] = useState("Simulasi Peningkatan Aktivitas Erupsi G. Marapi");
  const [simText, setSimText] = useState(
    "Masyarakat di sekitar G. Marapi dan wisatawan agar tidak memasuki wilayah radius 3 km dari Kawah Verbeek. Warga di bantaran sungai berhulu puncak agar mewaspadai potensi aliran lahar saat hujan dan menggunakan masker jika terjadi hujan abu."
  );
  const [simVolcano, setSimVolcano] = useState("MAR");
  const [simKab, setSimKab] = useState("KABUPATEN AGAM");

  const loadLembar = useCallback(async () => {
    try {
      const r = await fetch("/api/lembar", { cache: "no-store" });
      if (r.ok) {
        const d = (await r.json()) as { items: LembarItem[] };
        setItems(d.items);
        setSelectedId((prev) => prev ?? d.items[0]?.id ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLembar();
  }, [loadLembar, user]);

  usePipelineStream({
    onEvent: (evt) => {
      if (evt.type === "lembar_created" || evt.type === "konfirmasi_updated") {
        void loadLembar();
      }
    },
  });

  const selected = items.find((i) => i.id === selectedId) ?? items[0] ?? null;

  const handleConfirm = async (
    dispatchId: string,
    action: "confirm_t1" | "confirm_t2" | "confirm_t3" | "report_kendala" | "escalate"
  ) => {
    setBusyId(dispatchId);
    setFeedback(null);
    try {
      const r = await fetch("/api/konfirmasi", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dispatchId,
          action,
          note: actionNotes[dispatchId] || "",
        }),
      });
      const data = (await r.json()) as { ok?: boolean; error?: string };
      if (!r.ok) {
        setFeedback(`Gagal: ${data.error || "Tidak diizinkan."}`);
      } else {
        setFeedback(`Berhasil mencatat ${action.toUpperCase()} ke PostgreSQL & Audit Log.`);
        setActionNotes((prev) => ({ ...prev, [dispatchId]: "" }));
        await loadLembar();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleTriggerSim = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId("sim");
    setFeedback(null);
    try {
      const r = await fetch("/api/pipeline/simulate-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          volcanoCode: simVolcano,
          kabName: simKab,
          title: simTitle,
          officialText: simText,
          slaMinutes: 30,
        }),
      });
      const d = (await r.json()) as { ok?: boolean; lembarId?: string; dispatchesCreated?: number; error?: string };
      if (!r.ok) {
        setFeedback(`Gagal simulasi: ${d.error || "Akses ditolak."}`);
      } else {
        setShowSimForm(false);
        setFeedback(
          `[SIMULASI] Lembar ${d.lembarId} terbentuk dan diteruskan ke ${d.dispatchesCreated} kontak daerah.`
        );
        await loadLembar();
        if (d.lembarId) setSelectedId(d.lembarId);
      }
    } finally {
      setBusyId(null);
    }
  };

  const totalDispatches = items.reduce((acc, i) => acc + i.dispatch_count, 0);
  const escalatedCount = items.reduce(
    (acc, i) => acc + i.dispatches.filter((d) => d.status === "eskalasi" || d.is_overdue).length,
    0
  );

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-4 py-4 sm:px-6">
      {/* Header Volcanic Gradient + 3 KPI */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="siaga-hero-card rounded-2xl p-5 text-white lg:col-span-7 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[11px] font-medium">
              <ClipboardCheck className="h-3.5 w-3.5" />
              F1 Lembar Rekomendasi Otomatis &amp; F2 Konfirmasi T0–T3
            </div>
            <h1 className="mt-3 text-xl font-bold tracking-tight sm:text-2xl">
              Jalur Turun Rekomendasi Resmi → Konfirmasi &amp; Eskalasi Daerah
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-orange-50/90">
              Teks rekomendasi PVMBG disalin utuh (Tindakan A), diekstrak secara deterministik menjadi daftar periksa
              berlabel usulan (Tindakan B), lalu dilacak waktunya sejak terbit (T0) hingga diterima (T1),
              ditindaklanjuti (T2), dan selesai (T3).
            </p>
          </div>
          {user && (user.role === "esdm" || user.role === "admin") && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setShowSimForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/15 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/25"
              >
                <Plus className="h-3.5 w-3.5" />
                Simulasi Kejadian Baru → Terbitkan Lembar (ESDM)
              </button>
            </div>
          )}
        </div>

        <div className="siaga-panel p-4 lg:col-span-5 grid grid-cols-3 gap-3 items-stretch">
          <div className="siaga-subcard p-3.5 flex flex-col justify-between">
            <div className="text-3xl font-bold text-[#D45D18]">{items.length}</div>
            <div className="text-xs text-[#64646E]">Lembar Rekomendasi Aktif</div>
          </div>
          <div className="siaga-subcard p-3.5 flex flex-col justify-between">
            <div className="text-3xl font-bold text-[#D45D18]">{totalDispatches}</div>
            <div className="text-xs text-[#64646E]">Kartu Tindak Lanjut Daerah</div>
          </div>
          <div className="siaga-subcard p-3.5 flex flex-col justify-between">
            <div className="text-3xl font-bold text-rose-600">{escalatedCount}</div>
            <div className="text-xs text-[#64646E]">Lewat SLA / Eskalasi</div>
          </div>
        </div>
      </section>

      {feedback && (
        <div className="rounded-xl border border-[#F5C29B] bg-[#FFF1E6] px-4 py-2.5 text-xs font-medium text-[#B5470E]">
          {feedback}
        </div>
      )}

      {/* ESDM Simulate New Lembar Drawer */}
      {showSimForm && (
        <form onSubmit={handleTriggerSim} className="siaga-panel p-5 space-y-3 border-[#F5C29B]">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#141417]">
              Simulasi Kejadian MAGMA → Pembentukan Lembar F1 &amp; Penerusan F2 [SIMULASI]
            </h2>
            <span className="rounded bg-[#FFF1E6] border border-[#F6C8A6] px-2 py-0.5 text-[10px] font-semibold text-[#C85312]">
              SIMULASI DEMO
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="block text-[11px] font-medium text-[#52525B]">Judul Kejadian</label>
              <input
                value={simTitle}
                onChange={(e) => setSimTitle(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-[#DDDAD3] bg-[#FAF9F7] px-3 py-2 text-xs text-[#141417] focus:border-[#D45D18] focus:bg-white outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#52525B]">Kode Gunung Api</label>
              <select
                value={simVolcano}
                onChange={(e) => setSimVolcano(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#DDDAD3] bg-[#FAF9F7] px-3 py-2 text-xs text-[#141417]"
              >
                <option value="MAR">MAR — G. Marapi</option>
                <option value="KER">KER — G. Kerinci</option>
                <option value="TAL">TAL — G. Talang</option>
                <option value="TAN">TAN — G. Tandikat</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#52525B]">Kabupaten Utama</label>
              <select
                value={simKab}
                onChange={(e) => setSimKab(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#DDDAD3] bg-[#FAF9F7] px-3 py-2 text-xs text-[#141417]"
              >
                <option value="KABUPATEN AGAM">KABUPATEN AGAM</option>
                <option value="KABUPATEN TANAH DATAR">KABUPATEN TANAH DATAR</option>
                <option value="KABUPATEN SOLOK">KABUPATEN SOLOK</option>
                <option value="KOTA PADANG">KOTA PADANG</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#52525B]">
              Teks Rekomendasi Resmi Acuan (untuk diuji oleh Ekstraktor Aturan F1)
            </label>
            <textarea
              rows={3}
              value={simText}
              onChange={(e) => setSimText(e.target.value)}
              required
              className="mt-1 w-full rounded-xl border border-[#DDDAD3] bg-[#FAF9F7] px-3 py-2 text-xs text-[#141417] focus:border-[#D45D18] focus:bg-white outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowSimForm(false)}
              className="rounded-xl border border-[#E6E4DF] bg-[#FAF9F7] px-3.5 py-2 text-xs font-medium text-[#52525B]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busyId === "sim"}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D45D18] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E86C24]"
            >
              <Send className="h-3.5 w-3.5" />
              {busyId === "sim" ? "Meneruskan..." : "Bentuk Lembar & Teruskan"}
            </button>
          </div>
        </form>
      )}

      {/* Main Split Workspace */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: List of Lembar */}
        <aside className="siaga-panel p-4 space-y-2.5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#141417]">Daftar Lembar Rekomendasi</h2>
            <span className="text-[10px] text-[#787882]">Urut T0 terbaru</span>
          </div>
          {loading ? (
            <div className="text-xs text-[#64646E]">Memuat lembar rekomendasi...</div>
          ) : (
            items.map((item) => {
              const active = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    active
                      ? "border-[#D45D18] bg-[#FFF7F1] shadow-xs"
                      : "border-[#EAE7E1] bg-[#FAF9F7] hover:border-[#D4D0C8] hover:bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-white border border-[#E6E4DF] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#C85312]">
                      {item.source_type}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        item.is_simulation
                          ? "bg-amber-50 text-amber-800 border border-amber-200"
                          : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      }`}
                    >
                      {item.is_simulation ? "SIMULASI" : "NYATA · MAGMA"}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs font-bold text-[#141417] leading-snug">
                    {item.title}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-[#787882]">
                    <span>T0: {fmtShortWib(item.t0_issued_at)} WIB</span>
                    <span>{item.dispatch_count} kontak</span>
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {/* Right: Detail Sheet */}
        <div className="space-y-4 lg:col-span-8">
          {selected && (
            <>
              <div className="siaga-panel p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-[#F6C8A6] bg-[#FFF1E6] px-2 py-0.5 text-[11px] font-semibold text-[#C85312]">
                        {selected.status_label}
                      </span>
                      <span className="rounded-md border border-[#E6E4DF] bg-[#FAF9F7] px-2 py-0.5 font-mono text-[10px] text-[#52525B]">
                        T0: {fmtShortWib(selected.t0_issued_at)} WIB
                      </span>
                      <span className="rounded-md border border-[#E6E4DF] bg-[#FAF9F7] px-2 py-0.5 text-[10px] text-[#52525B]">
                        SLA Konfirmasi: {selected.sla_minutes} menit
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[#141417]">{selected.title}</h2>
                  </div>
                  {selected.official_share_url && (
                    <a
                      href={selected.official_share_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-[#E6E4DF] bg-[#FAF9F7] px-3 py-1.5 text-xs font-semibold text-[#C85312] hover:border-[#D45D18]"
                    >
                      Tautan Resmi MAGMA
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                {/* Tindakan A: Verbatim Official Text */}
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                      A. Rekomendasi Resmi PVMBG (Disalin Apa Adanya / Verbatim)
                    </span>
                    <span className="font-mono text-[10px] text-emerald-700/80">
                      Ref: {selected.official_number || selected.id}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#1F2937]">
                    {selected.official_text}
                  </p>
                </div>

                {/* Tindakan B: Deterministic Rule-Extracted Checklist */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-[#C85312]">
                      B. Usulan Daftar Periksa Tindak Lanjut (Ekstraksi Aturan 7 Taksonomi — Tanpa AI)
                    </span>
                    <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                      Usulan tim, bukan rekomendasi PVMBG
                    </span>
                  </div>
                  <div className="grid gap-2.5 md:grid-cols-2">
                    {selected.extracted_actions.map((act) => (
                      <div key={act.id} className="siaga-subcard p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-[#FFF1E6] border border-[#F6C8A6] px-2 py-0.5 text-[10px] font-semibold text-[#C85312]">
                            #{act.taxonomyId} · {act.category}
                          </span>
                          {act.radiusKm && (
                            <span className="rounded bg-rose-50 border border-rose-200 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-rose-700">
                              Radius {act.radiusKm} km
                            </span>
                          )}
                        </div>
                        <p className="text-xs leading-relaxed text-[#27272A]">{act.suggestedAction}</p>
                        <div className="text-[10px] text-[#64646E]">
                          Pelaksana umum: <span className="font-medium text-[#141417]">{act.actor}</span>
                        </div>
                        <div className="rounded bg-white border border-[#ECEAE4] px-2 py-1 text-[10px] italic text-[#71717A] line-clamp-2">
                          Klausa sumber: &ldquo;{act.sourceClause}&rdquo;
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* P1 Optional Visual Proof: Helicorder */}
                {selected.helicorders.length > 0 && (
                  <div className="border-t border-[#ECEAE4] pt-3">
                    <button
                      type="button"
                      onClick={() => setShowHeli((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C85312] hover:underline"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      {showHeli ? "Sembunyikan" : "Tampilkan"} Bukti Visual Helicorder ({selected.helicorders.length} stasiun · P1)
                    </button>
                    {showHeli && (
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        {selected.helicorders.map((h) => (
                          <div key={h.scnl} className="siaga-subcard p-2.5">
                            <div className="text-[11px] font-semibold text-[#141417]">
                              {h.station || h.scnl}
                            </div>
                            {h.preview_url && !failedImages[h.scnl] ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={`/api/proxy/media?url=${encodeURIComponent(h.preview_url)}`}
                                alt={`Helicorder ${h.scnl}`}
                                onError={() => setFailedImages((p) => ({ ...p, [h.scnl]: true }))}
                                className="mt-2 h-36 w-full rounded-lg border border-[#E6E4DF] bg-white object-contain"
                              />
                            ) : (
                              <div className="mt-2 flex h-24 items-center justify-center rounded-lg border border-dashed border-[#DDDAD3] bg-white text-[11px] text-[#787882]">
                                Pratinjau helicorder tidak tersedia pada mode offline/snapshot
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <HazardAttributionFooter
                  compact
                  updatedAtWib={`${fmtShortWib(selected.t0_issued_at)} WIB`}
                  dataMode="snapshot"
                />
              </div>

              {/* F2: Penerusan & Konfirmasi Kontak Daerah */}
              <div className="siaga-panel p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#141417]">
                      F2 · Kartu Tindak Lanjut &amp; Pelacakan Waktu (T0 → T1 → T2 → T3)
                    </h3>
                    <p className="text-[11px] text-[#64646E]">
                      Kontak terdaftar daerah &amp; stempel konfirmasi berlabel SIMULASI (tanpa nomor pribadi sungguhan)
                    </p>
                  </div>
                  <span className="rounded border border-[#F6C8A6] bg-[#FFF1E6] px-2 py-0.5 text-[10px] font-semibold text-[#C85312]">
                    DATA KONTAK: SIMULASI
                  </span>
                </div>

                {!user ? (
                  <div className="siaga-subcard flex flex-col items-center justify-center gap-3 p-6 text-center">
                    <Lock className="h-6 w-6 text-[#D45D18]" />
                    <div className="text-xs text-[#3F3F46]">
                      Semua peran wajib login untuk melihat kartu kontak terdaftar dan melakukan konfirmasi T1–T3 (Bagian 6).
                    </div>
                    <button
                      type="button"
                      onClick={openLoginModal}
                      className="rounded-xl bg-[#D45D18] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E86C24]"
                    >
                      Masuk sebagai Pemda / ESDM
                    </button>
                  </div>
                ) : selected.dispatches.length === 0 ? (
                  <div className="siaga-subcard p-4 text-xs text-[#64646E]">
                    Belum ada kartu pengiriman ke kontak daerah pada lembar ini.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selected.dispatches.map((d) => (
                      <div key={d.id} className="siaga-subcard p-4 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-[#141417]">{d.kab_name}</span>
                              {d.kec_name && (
                                <span className="text-[11px] text-[#52525B]">• Kec. {d.kec_name}</span>
                              )}
                              <span
                                className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${statusPill(
                                  d.status,
                                  d.is_overdue
                                )}`}
                              >
                                {d.status}
                                {d.is_overdue && d.status !== "eskalasi" ? " · LEWAT SLA" : ""}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#64646E]">
                              {d.jabatan} — {d.instansi}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#52525B]">
                            <Clock className="h-3.5 w-3.5 text-[#D45D18]" />
                            <span>
                              {d.elapsed_minutes} mnt / SLA {d.sla_minutes} mnt
                            </span>
                          </div>
                        </div>

                        {/* Timeline T0 -> T1 -> T2 -> T3 */}
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-[11px]">
                          <div className="rounded-lg border border-[#E6E4DF] bg-white p-2">
                            <div className="text-[10px] text-[#787882]">T0 Terbit</div>
                            <div className="font-mono font-medium text-[#141417]">{fmtShortWib(d.t0_at)}</div>
                          </div>
                          <div
                            className={`rounded-lg border p-2 ${
                              d.t1_received_at
                                ? "border-sky-200 bg-sky-50"
                                : "border-[#E6E4DF] bg-white"
                            }`}
                          >
                            <div className="text-[10px] text-[#64646E]">T1 Diterima &amp; Dipahami</div>
                            <div className="font-mono font-semibold text-[#141417]">
                              {fmtShortWib(d.t1_received_at)}
                            </div>
                          </div>
                          <div
                            className={`rounded-lg border p-2 ${
                              d.t2_action_at
                                ? "border-[#F6C8A6] bg-[#FFF1E6]"
                                : "border-[#E6E4DF] bg-white"
                            }`}
                          >
                            <div className="text-[10px] text-[#64646E]">T2 Tindak Lanjut 1</div>
                            <div className="font-mono font-semibold text-[#141417]">
                              {fmtShortWib(d.t2_action_at)}
                            </div>
                          </div>
                          <div
                            className={`rounded-lg border p-2 ${
                              d.t3_completed_at
                                ? "border-emerald-200 bg-emerald-50"
                                : "border-[#E6E4DF] bg-white"
                            }`}
                          >
                            <div className="text-[10px] text-[#64646E]">T3 Selesai</div>
                            <div className="font-mono font-semibold text-[#141417]">
                              {fmtShortWib(d.t3_completed_at)}
                            </div>
                          </div>
                        </div>

                        {(d.t2_action_note || d.t3_completion_note || d.kendala_note || d.escalated_to) && (
                          <div className="space-y-1 text-[11px]">
                            {d.t2_action_note && (
                              <div className="text-[#27272A]">
                                <span className="text-[#C85312] font-semibold">Catatan T2:</span> {d.t2_action_note}
                              </div>
                            )}
                            {d.t3_completion_note && (
                              <div className="text-emerald-700">
                                <span className="font-semibold">Penyelesaian T3:</span> {d.t3_completion_note}
                              </div>
                            )}
                            {d.kendala_note && (
                              <div className="text-amber-800">
                                <span className="font-semibold">Kendala:</span> {d.kendala_note}
                              </div>
                            )}
                            {d.escalated_to && (
                              <div className="inline-flex items-center gap-1.5 font-medium text-rose-700">
                                <ShieldAlert className="h-3.5 w-3.5" />
                                Dieskalasi ke {d.escalated_to} ({fmtShortWib(d.escalated_at)})
                              </div>
                            )}
                          </div>
                        )}

                        {d.can_confirm && d.status !== "selesai" && (
                          <div className="space-y-2 border-t border-[#EAE7E1] pt-2.5">
                            <input
                              type="text"
                              placeholder="Catatan tindak lanjut T2, penyelesaian T3, atau kendala..."
                              value={actionNotes[d.id] || ""}
                              onChange={(e) =>
                                setActionNotes((prev) => ({ ...prev, [d.id]: e.target.value }))
                              }
                              className="w-full rounded-lg border border-[#DDDAD3] bg-white px-3 py-1.5 text-xs text-[#141417] outline-none focus:border-[#D45D18]"
                            />
                            <div className="flex flex-wrap gap-1.5">
                              {!d.t1_received_at && (
                                <button
                                  type="button"
                                  disabled={busyId === d.id}
                                  onClick={() => void handleConfirm(d.id, "confirm_t1")}
                                  className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                                >
                                  Konfirmasi T1 (Diterima &amp; Dipahami)
                                </button>
                              )}
                              {!d.t2_action_at && (
                                <button
                                  type="button"
                                  disabled={busyId === d.id}
                                  onClick={() => void handleConfirm(d.id, "confirm_t2")}
                                  className="rounded-lg bg-[#D45D18] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#E86C24]"
                                >
                                  Catat T2 (Tindak Lanjut Pertama)
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busyId === d.id}
                                onClick={() => void handleConfirm(d.id, "confirm_t3")}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Tandai T3 (Selesai)
                              </button>
                              <button
                                type="button"
                                disabled={busyId === d.id}
                                onClick={() => void handleConfirm(d.id, "report_kendala")}
                                className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                              >
                                Lapor Kendala
                              </button>
                              {d.status !== "eskalasi" && (
                                <button
                                  type="button"
                                  disabled={busyId === d.id}
                                  onClick={() => void handleConfirm(d.id, "escalate")}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                                >
                                  <AlertTriangle className="h-3 w-3" />
                                  Eskalasi
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
