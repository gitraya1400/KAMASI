"use client";

import { useState } from "react";
import { CheckCircle2, MapPin, Send, ShieldAlert, Sparkles } from "lucide-react";
import EvidenceCardCanvas from "@/components/claims/EvidenceCardCanvas";
import type { ClaimVerificationResult } from "@/lib/claims/verify";
import type { LocationAnalysisResponse } from "@/lib/geo/mylocation";

interface ChatMessage {
  id: string;
  sender: "user" | "bot";
  text: string;
  timestamp: string;
  subLabel?: string;
}

type InspectorState =
  | { kind: "welcome" }
  | { kind: "claim"; data: ClaimVerificationResult }
  | { kind: "location"; data: LocationAnalysisResponse }
  | { kind: "volcano"; data: Record<string, unknown> }
  | { kind: "siaga"; data: Record<string, unknown> }
  | { kind: "info"; title: string; payload: unknown };

const CLAIM_PRESETS = [
  {
    label: "✅ Erupsi Marapi 4 Des",
    text: "Apakah benar Gunung Marapi meletus pada tanggal 4 Desember 2026 malam?",
  },
  {
    label: "❌ Marapi Level IV Awas",
    text: "Beredar pesan berantai Gunung Marapi sudah naik menjadi Level IV Awas hari ini",
  },
  {
    label: "❌ Video Hoaks Krakatau",
    text: "Viral video Gunung Anak Krakatau meletus dahsyat tanggal 4 Juli 2026",
  },
  {
    label: "ℹ️ Prediksi Gempa Tsunami",
    text: "Info grup sebelah bakal ada gempa Padang M 7.8 berpotensi tsunami besok jam 3 sore",
  },
];

const QUICK_LOCS = [
  { label: "Sungai Pua (Agam)", lat: -0.355, lng: 100.431 },
  { label: "Padang Barat (Pesisir)", lat: -0.947, lng: 100.358 },
  { label: "Bukittinggi", lat: -0.305, lng: 100.369 },
  { label: "Sikakap (Mentawai)", lat: -2.775, lng: 100.217 },
];

const KECAMATAN_OPTIONS = [
  { code: "1306060", label: "Sungai Pua (Kab. Agam)" },
  { code: "1306070", label: "Canduang (Kab. Agam)" },
  { code: "1306150", label: "Palembayan (Kab. Agam)" },
  { code: "1304010", label: "X Koto (Kab. Tanah Datar)" },
  { code: "1304060", label: "Sungai Tarab (Kab. Tanah Datar)" },
  { code: "1371050", label: "Padang Barat (Kota Padang)" },
  { code: "1371070", label: "Padang Utara (Kota Padang)" },
];

function nowTimeStr(): string {
  return new Date().toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function KamasiSimulator() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "m0",
      sender: "bot",
      timestamp: nowTimeStr(),
      text: [
        "Halo! Saya *Kamasi (Kabar MAGMA Siaga)* 🌋",
        "Teruskan kabar bencana untuk dicek ke data resmi MAGMA PVMBG, kirim lokasi untuk cek zona rawan, atau pilih menu cepat di bawah.",
        "",
        "Sumber: MAGMA Indonesia, PVMBG | Kamasi bukan kanal peringatan resmi PVMBG.",
      ].join("\n"),
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [inspector, setInspector] = useState<InspectorState>({ kind: "welcome" });
  const [showCheckinBox, setShowCheckinBox] = useState(false);

  // State formulir Check-in Keselamatan (Hilir L2)
  const [chkKec, setChkKec] = useState("1306060");
  const [chkStatus, setChkStatus] = useState<"aman" | "terdampak">("terdampak");
  const [chkFamily, setChkFamily] = useState(4);
  const [chkVuln, setChkVuln] = useState<string[]>(["lansia"]);
  const [chkNeeds, setChkNeeds] = useState<string[]>(["Air Bersih", "Masker / Medis"]);
  const [chkNotes, setChkNotes] = useState("");

  const appendMsg = (sender: "user" | "bot", text: string, subLabel?: string) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender,
        text,
        timestamp: nowTimeStr(),
        subLabel,
      },
    ]);
  };

  const handleVerifyClaim = async (claimText: string) => {
    setBusy(true);
    try {
      const resp = await fetch("/api/claims/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: claimText }),
      });
      const data = (await resp.json()) as ClaimVerificationResult & { error?: string };
      if (!resp.ok) {
        appendMsg("bot", `Maaf, gagal memeriksa kabar: ${data.error || "kesalahan server"}`);
        return;
      }

      setInspector({ kind: "claim", data });
      const lines = [
        `*${data.verdictLabel}* (ID: ${data.cardId})`,
        data.explanation,
        data.evidences[0] ? `\nBukti MAGMA: ${data.evidences[0].title}` : null,
        data.comparison.length > 0
          ? `\nPerbandingan:\n${data.comparison.map((c) => `• ${c.field}: Klaim "${c.klaim}" vs MAGMA "${c.magma}"`).join("\n")}`
          : null,
        data.caveat ? `\nCatatan: ${data.caveat}` : null,
        data.tsunamiNotice ? `\n⚠️ ${data.tsunamiNotice}` : null,
        `\nSumber: ${data.attribution.source} | Diperbarui: ${data.attribution.updatedAtWib}`,
        data.attribution.disclaimer,
      ]
        .filter(Boolean)
        .join("\n");

      appendMsg("bot", lines, `Skor kecocokan: ${(data.score * 100).toFixed(0)}/100`);
    } finally {
      setBusy(false);
    }
  };

  const handleCheckLocation = async (params: { lat?: number; lng?: number; q?: string; label?: string }) => {
    setBusy(true);
    appendMsg("user", params.label ? `📍 Lokasi Saya: ${params.label}` : `📍 Lokasi: ${params.q || `${params.lat}, ${params.lng}`}`);
    try {
      const url =
        params.lat !== undefined && params.lng !== undefined
          ? `/api/geo/my-location?lat=${params.lat}&lng=${params.lng}`
          : `/api/geo/my-location?q=${encodeURIComponent(params.q || "")}`;
      const resp = await fetch(url);
      const data = (await resp.json()) as LocationAnalysisResponse & {
        error?: string;
        attribution?: { updatedAtWib: string };
      };
      if (!resp.ok) {
        appendMsg("bot", data.error || "Lokasi tidak ditemukan.");
        return;
      }
      setInspector({ kind: "location", data });
      const lines = [
        `📍 *Profil Bahaya Lokasi* (${data.hazard.kab_kota || "Sumatera Barat"})`,
        `• Gunung Api: ${data.hazard.volcano ? `${data.hazard.volcano.namobj} — ${data.hazard.volcano.remark}` : "Tidak di zona KRB gunung api utama"}`,
        `• Gerakan Tanah: ${data.hazard.ground_movement ? `${data.hazard.ground_movement.unsur} (${data.hazard.ground_movement.keterangan})` : "-"}`,
        `• Gempabumi: ${data.hazard.earthquake?.kelas || "-"}`,
        data.hazard.tsunami ? `• Tsunami: ${data.hazard.tsunami.kelas || data.hazard.tsunami.remark}` : null,
        data.nearestVolcano
          ? `\n🌋 Gunung terdekat: G. ${data.nearestVolcano.name} (${data.nearestVolcano.distanceKm} km) — *${data.nearestVolcano.status_text}*`
          : null,
        data.nearestShelters.length > 0
          ? `\n🧭 TES Padang terdekat (bukan data MAGMA): ${data.nearestShelters.map((s) => `${s.name} (${s.distanceKm} km)`).join("; ")}`
          : null,
        `\nSumber: MAGMA Indonesia, PVMBG | Diperbarui: ${data.attribution?.updatedAtWib || "-"}`,
        `Kamasi bukan kanal peringatan resmi PVMBG.`,
      ]
        .filter(Boolean)
        .join("\n");
      appendMsg("bot", lines, `Sumber: ${data.hazard.source_mode}`);
    } finally {
      setBusy(false);
    }
  };

  const handleVolcanoStatus = async (code = "MAR") => {
    setBusy(true);
    appendMsg("user", `🥾 Cek Status Gunung (${code})`);
    try {
      const resp = await fetch(`/api/volcanoes?code=${code}`);
      const data = await resp.json();
      if (!resp.ok) {
        appendMsg("bot", data.error || "Gagal mengambil status gunung.");
        return;
      }
      setInspector({ kind: "volcano", data });
      const v = data.volcano;
      const lv = data.latestVar;
      const lines = [
        `🌋 *G. ${v.name} (${v.code})* — ${v.kab}, ${v.prov}`,
        `Status resmi: *${v.status_text}* (sejak ${v.status_since || "-"})`,
        lv?.rekomendasi ? `\nRekomendasi resmi PVMBG:\n${lv.rekomendasi}` : null,
        data.recentVens?.[0]
          ? `\nErupsi terakhir (VEN): ${data.recentVens[0].local_datetime} — ${data.recentVens[0].visual_desc?.slice(0, 180)}...`
          : null,
        `\nCatatan: Selalu cek izin resmi BKSDA/Taman Nasional sebelum beraktivitas.`,
        `Sumber: MAGMA Indonesia, PVMBG | Kamasi bukan kanal peringatan resmi PVMBG.`,
      ]
        .filter(Boolean)
        .join("\n");
      appendMsg("bot", lines);
    } finally {
      setBusy(false);
    }
  };

  const handleSubscribe = async (subscribe: boolean) => {
    setBusy(true);
    appendMsg("user", subscribe ? "🔔 Pantau Gunung Marapi" : "🔕 Berhenti Pantau");
    try {
      const resp = await fetch(
        subscribe ? "/api/subscriptions" : "/api/subscriptions?userSessionId=demo-simulator",
        subscribe
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                userSessionId: "demo-simulator",
                channel: "web_sim",
                kind: "volcano",
                targetCode: "MAR",
                targetLabel: "G. Marapi (MAR)",
              }),
            }
          : { method: "DELETE" }
      );
      const json = await resp.json();
      setInspector({ kind: "info", title: subscribe ? "Langganan Pantau (H5)" : "Berhenti Pantau", payload: json });
      appendMsg("bot", json.message || "Berhasil memperbarui langganan.");
    } finally {
      setBusy(false);
    }
  };

  const handleSiaga = async (topicKey = "VOLCANO") => {
    setBusy(true);
    appendMsg("user", `🎒 Siap Siaga (${topicKey})`);
    try {
      const resp = await fetch("/api/siaga");
      const json = await resp.json();
      const topic = json.siaga.topics[topicKey] || json.siaga.topics.VOLCANO;
      setInspector({ kind: "siaga", data: json });
      const lines = [
        `🎒 *Panduan Siap Siaga: ${topic.title}*`,
        `*Sebelum:* ${topic.before[0]}`,
        `*Saat:* ${topic.during[0]}`,
        `*Sesudah:* ${topic.after[0]}`,
        `\nTas Siaga: ${json.siaga.tas_siaga.slice(0, 3).join("; ")}`,
        `\n(${json.siaga.meta.source}. ${json.siaga.meta.disclaimer})`,
      ].join("\n");
      appendMsg("bot", lines);
    } finally {
      setBusy(false);
    }
  };

  const submitCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const resp = await fetch("/api/hilir/checkins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kecCode: chkKec,
          status: chkStatus,
          familyCount: chkFamily,
          vulnerableFlags: chkStatus === "terdampak" ? chkVuln : [],
          urgentNeeds: chkStatus === "terdampak" ? chkNeeds : [],
          notes: chkNotes,
          isSimulation: true,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        appendMsg("bot", json.error || "Gagal mengirim check-in.");
        return;
      }
      setShowCheckinBox(false);
      setInspector({ kind: "info", title: "Safety Check-in (Hilir L2 • SIMULASI)", payload: json });
      appendMsg("user", `🆘 Check-in Keselamatan (${chkStatus.toUpperCase()})`);
      appendMsg(
        "bot",
        `${json.message}\n\n[SIMULASI] Tiket ini langsung tampil di Ruang Kerja Staf (tab Relawan) untuk verifikasi sebelum dieskalasi ke Pemerintah.`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || busy) return;
    setInput("");
    const lower = q.toLowerCase();

    if (lower === "menu") {
      appendMsg("user", q);
      appendMsg(
        "bot",
        "Pilih menu cepat di bawah atau ketik langsung:\n• *cek <kabar>*\n• *lokasi <kecamatan>*\n• *gunung marapi / talang / tandikat / kerinci*\n• *pantau marapi* / *berhenti*\n• *siaga* / *shelter*"
      );
      return;
    }
    if (lower.startsWith("lokasi ")) {
      await handleCheckLocation({ q: q.slice(7).trim() });
      return;
    }
    if (lower.startsWith("gunung ")) {
      const name = lower.slice(7).trim();
      const mapCode = name.includes("talang")
        ? "TAL"
        : name.includes("tandikat")
        ? "TAN"
        : name.includes("kerinci")
        ? "KER"
        : "MAR";
      await handleVolcanoStatus(mapCode);
      return;
    }
    if (lower.startsWith("pantau")) {
      await handleSubscribe(true);
      return;
    }
    if (lower === "berhenti") {
      await handleSubscribe(false);
      return;
    }
    if (lower.startsWith("siaga")) {
      await handleSiaga(lower.includes("tsunami") ? "TSUNAMI" : "VOLCANO");
      return;
    }
    if (lower.includes("shelter")) {
      await handleCheckLocation({ lat: -0.947, lng: 100.358, label: "Padang Barat (Cari Shelter TES)" });
      return;
    }

    appendMsg("user", q);
    await handleVerifyClaim(q);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-4">
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-white flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-emerald-400" />
            Simulator Kamasi (WhatsApp Adapter Open Source)
          </h1>
          <p className="text-xs text-slate-400">
            Kiri: pengalaman warga di WhatsApp tanpa install aplikasi. Kanan: jejak sumber MAGMA, skor aturan, & Kartu Bukti PNG.
          </p>
        </div>
        <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
          ChannelAdapter: Web Simulator (Siap sambung WA Cloud API)
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Panel Kiri: Chat ala WhatsApp */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-700 bg-slate-950 overflow-hidden flex flex-col h-[760px] shadow-xl">
          {/* Header WA */}
          <div className="bg-emerald-950/90 border-b border-emerald-800/60 px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-amber-500 text-slate-950 font-black flex items-center justify-center">
                K
              </div>
              <div>
                <div className="text-sm font-bold text-white">Kamasi — Kabar MAGMA Siaga</div>
                <div className="text-[11px] text-emerald-300">Bot Edukasi & Cek Kabar • Sumbar</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowCheckinBox((v) => !v)}
              className="rounded-lg bg-rose-600/90 hover:bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              {showCheckinBox ? "Tutup Check-in" : "🆘 Check-in Keselamatan"}
            </button>
          </div>

          {/* Preset Klaim Uji Cepat */}
          <div className="bg-slate-900/90 border-b border-slate-800 px-3 py-2 space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Uji Cepat Cek Kabar (T1):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CLAIM_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    appendMsg("user", p.text);
                    handleVerifyClaim(p.text);
                  }}
                  className="rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-1 text-[11px] text-slate-200 disabled:opacity-50"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Form Check-in Keselamatan Inline (Hilir L2) */}
          {showCheckinBox && (
            <form onSubmit={submitCheckin} className="bg-amber-950/30 border-b border-amber-500/40 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-300">[SIMULASI] Form Check-in Radius Kejadian (L2)</span>
                <span className="rounded bg-amber-500 text-slate-950 px-1.5 py-0.5 text-[10px] font-bold">
                  SIMULASI
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={chkKec}
                  onChange={(e) => setChkKec(e.target.value)}
                  className="rounded bg-slate-950 border border-slate-700 px-2 py-1 text-slate-100"
                >
                  {KECAMATAN_OPTIONS.map((k) => (
                    <option key={k.code} value={k.code}>
                      {k.label}
                    </option>
                  ))}
                </select>
                <select
                  value={chkStatus}
                  onChange={(e) => setChkStatus(e.target.value as "aman" | "terdampak")}
                  className="rounded bg-slate-950 border border-slate-700 px-2 py-1 text-slate-100"
                >
                  <option value="terdampak">🆘 Terdampak / Butuh Bantuan</option>
                  <option value="aman">✅ Saya Aman</option>
                </select>
              </div>
              {chkStatus === "terdampak" && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center gap-2 text-slate-300">
                    Jml Anggota Keluarga:
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={chkFamily}
                      onChange={(e) => setChkFamily(Number(e.target.value))}
                      className="w-14 rounded bg-slate-950 border border-slate-700 px-2 py-0.5 text-white"
                    />
                  </label>
                  <input
                    type="text"
                    placeholder="Catatan singkat kondisi..."
                    value={chkNotes}
                    onChange={(e) => setChkNotes(e.target.value)}
                    className="rounded bg-slate-950 border border-slate-700 px-2 py-0.5 text-white"
                  />
                  <div className="col-span-2 flex flex-wrap gap-1.5 items-center">
                    <span className="text-[11px] text-slate-400">Rentan:</span>
                    {["balita", "lansia", "sakit"].map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() =>
                          setChkVuln((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]))
                        }
                        className={`rounded px-2 py-0.5 text-[10px] border ${
                          chkVuln.includes(f)
                            ? "bg-amber-500 text-slate-950 border-amber-400 font-semibold"
                            : "bg-slate-900 text-slate-300 border-slate-700"
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                    <span className="text-[11px] text-slate-400 ml-2">Kebutuhan:</span>
                    {["Air Bersih", "Masker / Medis", "Evakuasi", "Makanan/Selimut"].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          setChkNeeds((prev) => (prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n]))
                        }
                        className={`rounded px-2 py-0.5 text-[10px] border ${
                          chkNeeds.includes(n)
                            ? "bg-rose-500 text-white border-rose-400 font-semibold"
                            : "bg-slate-900 text-slate-300 border-slate-700"
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-amber-500 hover:bg-amber-400 py-1.5 font-bold text-slate-950"
              >
                Kirim Check-in Simulasi
              </button>
            </form>
          )}

          {/* Area Pesan Chat */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0b141a]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.sender === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line shadow ${
                    m.sender === "user"
                      ? "bg-emerald-800 text-emerald-50 rounded-tr-none"
                      : "bg-slate-800 text-slate-100 rounded-tl-none border border-slate-700"
                  }`}
                >
                  <div>{m.text}</div>
                  <div className="mt-1 flex items-center justify-between gap-3 text-[10px] opacity-70">
                    {m.subLabel && <span>{m.subLabel}</span>}
                    <span className="ml-auto">{m.timestamp}</span>
                  </div>
                </div>
              </div>
            ))}
            {busy && <div className="text-xs text-emerald-400 animate-pulse">Kamasi sedang memeriksa data MAGMA...</div>}
          </div>

          {/* Menu Interaktif Cepat ala List Message WA */}
          <div className="border-t border-slate-800 bg-slate-900 px-3 py-2 space-y-1.5">
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {QUICK_LOCS.map((l) => (
                <button
                  key={l.label}
                  type="button"
                  disabled={busy}
                  onClick={() => handleCheckLocation(l)}
                  className="inline-flex items-center gap-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-1 text-sky-300"
                >
                  <MapPin className="h-3 w-3" />
                  {l.label}
                </button>
              ))}
              <button
                type="button"
                disabled={busy}
                onClick={() => handleVolcanoStatus("MAR")}
                className="rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-1 text-amber-300"
              >
                🥾 Status Marapi
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleVolcanoStatus("TAL")}
                className="rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-1 text-amber-300"
              >
                🥾 Status Talang
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSubscribe(true)}
                className="rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-1 text-emerald-300"
              >
                🔔 Pantau Marapi
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSiaga("TSUNAMI")}
                className="rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-1 text-purple-300"
              >
                🎒 Siaga Tsunami
              </button>
            </div>

            <form onSubmit={handleSendText} className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ketik/forward kabar bencana atau perintah (mis. 'lokasi padang', 'gunung marapi')..."
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                Kirim
              </button>
            </form>
          </div>
        </div>

        {/* Panel Kanan: Live Trace Provenance & Kartu Bukti PNG */}
        <div className="lg:col-span-6 space-y-4">
          {inspector.kind === "welcome" && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 space-y-3 text-xs text-slate-300">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <ShieldAlert className="h-5 w-5 text-amber-400" />
                Live Provenance & Kartu Bukti Inspector
              </div>
              <p>
                Panel ini memperlihatkan cara kerja mesin aturan Kamasi di balik layar setiap kali pesan dikirim di
                simulator sebelah kiri:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-slate-400">
                <li>Ekstraksi entitas rule-based (tanpa LLM berbayar) & pencegahan vonis &quot;HOAKS&quot; tanpa bukti eksplisit.</li>
                <li>Dekomposisi skor <code>0.40·Lokasi + 0.30·Waktu + 0.30·Detail</code>.</li>
                <li>Kartu Bukti 1080×1350 PNG siap unduh untuk diteruskan kembali ke grup WhatsApp (*counter-forward*).</li>
              </ul>
            </div>
          )}

          {inspector.kind === "claim" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white text-sm">Trace Pencocokan Rule-Based</span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                    Skor: {(inspector.data.score * 100).toFixed(0)} / 100
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-slate-950 border border-slate-800 p-2">
                    <div className="text-[10px] text-slate-400">Lokasi (40%)</div>
                    <div className="text-sm font-bold text-white">
                      {(inspector.data.scoreBreakdown.location * 100).toFixed(0)}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-950 border border-slate-800 p-2">
                    <div className="text-[10px] text-slate-400">Waktu (30%)</div>
                    <div className="text-sm font-bold text-white">
                      {(inspector.data.scoreBreakdown.time * 100).toFixed(0)}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-950 border border-slate-800 p-2">
                    <div className="text-[10px] text-slate-400">Detail (30%)</div>
                    <div className="text-sm font-bold text-white">
                      {(inspector.data.scoreBreakdown.detail * 100).toFixed(0)}%
                    </div>
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950 border border-slate-800 p-2.5 text-[11px] text-slate-300 space-y-1">
                  <div>
                    <b>Entitas terekstrak:</b> Bahaya=<code>{inspector.data.extracted.hazardType}</code> • Jenis=
                    <code>{inspector.data.extracted.claimKind}</code> • Gunung=
                    <code>{inspector.data.extracted.volcanoCode || "-"}</code>
                  </div>
                  {inspector.data.evidences.length > 0 && (
                    <div>
                      <b>Sumber tabel MAGMA:</b>{" "}
                      {inspector.data.evidences.map((e) => e.sourceTable).join(", ")}
                    </div>
                  )}
                </div>
              </div>

              <EvidenceCardCanvas result={inspector.data} />
            </div>
          )}

          {inspector.kind === "location" && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3 text-xs">
              <div className="flex items-center gap-2 font-bold text-white text-sm">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Payload Analisis Lokasi (`my-location` + Haversine)
              </div>
              <pre className="max-h-[540px] overflow-auto rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] text-emerald-300">
                {JSON.stringify(inspector.data, null, 2)}
              </pre>
            </div>
          )}

          {(inspector.kind === "volcano" || inspector.kind === "siaga" || inspector.kind === "info") && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3 text-xs">
              <div className="font-bold text-white text-sm">
                {inspector.kind === "info"
                  ? inspector.title
                  : inspector.kind === "volcano"
                  ? "Respons Detail Gunung Api MAGMA (H2)"
                  : "Konten Siap Siaga & Shelter Padang (H3/H4)"}
              </div>
              <pre className="max-h-[540px] overflow-auto rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] text-sky-300">
                {JSON.stringify(inspector.kind === "info" ? inspector.payload : inspector.data, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
