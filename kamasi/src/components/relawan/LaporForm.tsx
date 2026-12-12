"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, Crosshair, Loader2, MapPin, Plus, Trash2 } from "lucide-react";
import { HAZARD_VISUAL } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import { URGENCY_VISUAL } from "@/components/penugasan/visual";
import { callApi, type PortalPayload, type TugasSaya } from "@/components/penugasan/types";

const MAX_PHOTO = 5 * 1024 * 1024;

function distKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export default function LaporForm({ portal, preset, onSent }: { portal: PortalPayload; preset: TugasSaya | null; onSent: () => void }) {
  const tugasOptions = portal.tugasSaya.filter((t) => ["diterima", "berjalan", "selesai"].includes(t.saya.status));
  const [tugasId, setTugasId] = useState<string>(preset?.id ?? "");
  const tugas = tugasOptions.find((t) => t.id === tugasId) ?? null;
  const lembar = tugas?.lembarId ? portal.lembar[tugas.lembarId] : null;

  const [kecCode, setKecCode] = useState<string>(preset?.kecCode ?? portal.kecamatan[0]?.code ?? "");
  const kec = portal.kecamatan.find((k) => k.code === kecCode) ?? null;
  const [gps, setGps] = useState<{ lat: number; lon: number; acc: number } | null>(null);
  const [gpsState, setGpsState] = useState<"idle" | "busy" | "error">("idle");

  const [hazard, setHazard] = useState<string>(lembar?.hazard ?? "VOLCANO");
  const [summary, setSummary] = useState("");
  const [needs, setNeeds] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [urgency, setUrgency] = useState<"rendah" | "sedang" | "tinggi">("sedang");
  const [photo, setPhoto] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const [preview, setPreview] = useState<string | null>(null);
  const previewRef = useRef<string | null>(null);
  useEffect(() => () => void (previewRef.current && URL.revokeObjectURL(previewRef.current)), []);

  const chooseTugas = (id: string) => {
    setTugasId(id);
    const t = tugasOptions.find((x) => x.id === id);
    if (t?.kecCode) setKecCode(t.kecCode);
    const l = t?.lembarId ? portal.lembar[t.lembarId] : null;
    if (l) setHazard(l.hazard);
  };

  const locate = () => {
    if (!navigator.geolocation) {
      setGpsState("error");
      return;
    }
    setGpsState("busy");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({ lat: Number(pos.coords.latitude.toFixed(5)), lon: Number(pos.coords.longitude.toFixed(5)), acc: Math.round(pos.coords.accuracy) });
        setGpsState("idle");
      },
      () => setGpsState("error"),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 }
    );
  };

  // Titik laporan: GPS bila dekat kecamatan terpilih; selain itu titik tugas atau pusat kecamatan
  const gpsFar = gps && kec ? distKm(gps, kec) > 30 : false;
  const point = gps && !gpsFar ? gps : tugas && tugas.lat !== null && tugas.lon !== null && tugas.kecCode === kecCode ? { lat: tugas.lat, lon: tugas.lon } : kec ? { lat: kec.lat, lon: kec.lon } : null;
  const pointLabel = gps && !gpsFar ? `GPS ±${gps.acc} m` : tugas && tugas.kecCode === kecCode ? "Titik tugas" : "Pusat kecamatan";

  const toggleNeed = (n: string) => setNeeds((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : cur.length >= 8 ? cur : [...cur, n]));
  const addCustom = () => {
    const v = custom.trim();
    if (v.length >= 2 && !needs.includes(v) && needs.length < 8) setNeeds([...needs, v]);
    setCustom("");
  };

  const pickPhoto = (f: File | null) => {
    setError(null);
    if (f && f.size > MAX_PHOTO) {
      setError("Foto maksimal 5 MB.");
      return;
    }
    if (f && !["image/jpeg", "image/png"].includes(f.type)) {
      setError("Foto harus JPEG atau PNG.");
      return;
    }
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = f ? URL.createObjectURL(f) : null;
    setPreview(previewRef.current);
    setPhoto(f);
    if (!f) setConsent(false);
  };

  const canSend = !!kec && !!point && summary.trim().length >= 10 && (!photo || consent) && !busy;

  const send = async () => {
    if (!kec || !point) return;
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.set("kecCode", kec.code);
    fd.set("lat", String(point.lat));
    fd.set("lon", String(point.lon));
    fd.set("hazard", hazard);
    fd.set("summary", summary);
    fd.set("needs", JSON.stringify(needs));
    fd.set("urgency", urgency);
    if (tugas) fd.set("tugasId", tugas.id);
    if (photo) {
      fd.set("photo", photo);
      if (consent) fd.set("consent", "true");
    }
    const r = await callApi("/api/laporan", { method: "POST", body: fd });
    setBusy(false);
    if (!r.ok) return setError(r.data.error || "Laporan gagal dikirim.");
    setSent(true);
    setTimeout(onSent, 1200);
  };

  if (sent) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#E6E4DF] bg-white px-6 py-12 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#0F8A5F] text-white">
          <Check className="h-9 w-9" strokeWidth={3} />
        </div>
        <div className="text-xl font-extrabold text-[#141417]">Laporan terkirim</div>
        <div className="text-sm font-semibold text-[#71717A]">ESDM dan Pemda akan memeriksanya</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {tugasOptions.length > 0 && (
        <Section label="Dari tugas">
          <select value={tugasId} onChange={(e) => chooseTugas(e.target.value)} className="w-full rounded-xl border border-[#DDDAD3] bg-white px-3 py-3 text-base font-semibold outline-none">
            <option value="">Tanpa tugas (laporan umum)</option>
            {tugasOptions.map((t) => (
              <option key={t.id} value={t.id}>
                {t.judul} · {t.kecName}
              </option>
            ))}
          </select>
        </Section>
      )}

      <Section label="Lokasi">
        <select value={kecCode} onChange={(e) => setKecCode(e.target.value)} className="w-full rounded-xl border border-[#DDDAD3] bg-white px-3 py-3 text-base font-semibold outline-none">
          {portal.kecamatan.map((k) => (
            <option key={k.code} value={k.code}>
              {k.name} · {shortKabName(k.kabName)}
            </option>
          ))}
        </select>
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={locate}
            className="flex items-center gap-2 rounded-xl border-2 border-[#2563EB] px-3 py-2.5 text-sm font-extrabold text-[#2563EB] active:bg-[#EAF1FE]"
          >
            {gpsState === "busy" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
            Pakai lokasi saya
          </button>
          <span className="flex min-w-0 items-center gap-1 text-sm font-semibold text-[#52525B]">
            <MapPin className="h-4 w-4 shrink-0" />
            <span className="truncate">{pointLabel}</span>
          </span>
        </div>
        {gpsState === "error" && <p className="mt-1 text-xs font-semibold text-[#B45309]">Lokasi tidak didapat; dipakai titik {pointLabel.toLowerCase()}.</p>}
        {gpsFar && <p className="mt-1 text-xs font-semibold text-[#B45309]">Lokasi Anda jauh dari kecamatan ini; dipakai {pointLabel.toLowerCase()}.</p>}
      </Section>

      <Section label="Jenis bahaya">
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(HAZARD_VISUAL).map(([id, h]) => (
            <button
              key={id}
              type="button"
              onClick={() => setHazard(id)}
              className="flex flex-col items-center gap-1 rounded-xl border-2 px-2 py-2.5 text-xs font-extrabold transition"
              style={hazard === id ? { borderColor: h.color, backgroundColor: h.color, color: "#fff" } : { borderColor: "#E6E4DF", color: "#3F3F46", backgroundColor: "#fff" }}
            >
              <h.icon className="h-6 w-6" />
              {h.label}
            </button>
          ))}
        </div>
      </Section>

      <Section label="Kondisi yang terlihat">
        <textarea
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          maxLength={600}
          rows={3}
          placeholder="mis. Hujan abu tipis di halaman sekolah"
          className="w-full resize-none rounded-xl border border-[#DDDAD3] bg-white px-3 py-3 text-base outline-none focus:border-[#141417]"
        />
      </Section>

      <Section label="Kebutuhan warga">
        <div className="flex flex-wrap gap-1.5">
          {[...portal.kebutuhanOpsi, ...needs.filter((n) => !portal.kebutuhanOpsi.includes(n))].map((n) => {
            const on = needs.includes(n);
            return (
              <button
                key={n}
                type="button"
                onClick={() => toggleNeed(n)}
                className={`rounded-full border-2 px-3 py-1.5 text-sm font-bold transition ${on ? "border-[#1E40AF] bg-[#1E40AF] text-white" : "border-[#E6E4DF] bg-white text-[#3F3F46]"}`}
              >
                {on && "✓ "}
                {n}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex gap-2">
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustom())}
            maxLength={60}
            placeholder="Kebutuhan lain"
            className="min-w-0 flex-1 rounded-xl border border-[#DDDAD3] bg-white px-3 py-2 text-sm outline-none"
          />
          <button type="button" onClick={addCustom} disabled={custom.trim().length < 2} className="rounded-xl border border-[#E6E4DF] bg-white px-3 disabled:opacity-40" aria-label="Tambah kebutuhan">
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </Section>

      <Section label="Seberapa mendesak">
        <div className="grid grid-cols-3 gap-2">
          {(["rendah", "sedang", "tinggi"] as const).map((u) => {
            const v = URGENCY_VISUAL[u];
            const on = urgency === u;
            return (
              <button
                key={u}
                type="button"
                onClick={() => setUrgency(u)}
                className="rounded-xl border-2 py-3 text-base font-extrabold transition"
                style={on ? { borderColor: v.color, backgroundColor: v.color, color: "#fff" } : { borderColor: "#E6E4DF", color: v.color, backgroundColor: "#fff" }}
              >
                {v.label}
              </button>
            );
          })}
        </div>
      </Section>

      <Section label="Foto (boleh tidak)">
        {preview ? (
          <div className="relative overflow-hidden rounded-xl border border-[#E6E4DF]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Pratinjau foto laporan" className="max-h-64 w-full object-cover" />
            <button type="button" onClick={() => pickPhoto(null)} className="absolute right-2 top-2 rounded-full bg-black/60 p-2 text-white" aria-label="Hapus foto">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-[#D4D0C8] bg-white py-6 text-[#52525B] active:bg-[#FAF9F7]">
            <Camera className="h-8 w-8" />
            <span className="text-sm font-extrabold">Ambil foto</span>
            <input type="file" accept="image/jpeg,image/png" capture="environment" className="hidden" onChange={(e) => pickPhoto(e.target.files?.[0] ?? null)} />
          </label>
        )}
        {photo && (
          <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-xl bg-[#EAF1FE] px-3 py-3 text-sm font-semibold text-[#1E3A8A]">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#2563EB]" />
            Saya setuju foto ini dipakai ESDM dan Pemda untuk verifikasi. Data lokasi di dalam foto dihapus otomatis.
          </label>
        )}
      </Section>

      {error && <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</div>}

      <button
        type="button"
        disabled={!canSend}
        onClick={() => void send()}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-4 py-4 text-lg font-extrabold text-white shadow-sm transition active:bg-[#1D4ED8] disabled:bg-[#A1A1AA]"
      >
        {busy && <Loader2 className="h-5 w-5 animate-spin" />}
        Kirim laporan
      </button>
    </div>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-[#71717A]">{label}</div>
      {children}
    </section>
  );
}
