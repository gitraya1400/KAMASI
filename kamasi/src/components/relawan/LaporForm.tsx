"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, Plus, RotateCcw, Send, Trash2 } from "lucide-react";
import { BrandIcon, HAZARD_BRAND_ICON } from "@/components/ui/bits";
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

  const kabOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const k of portal.kecamatan) {
      if (!map.has(k.kabCode)) map.set(k.kabCode, shortKabName(k.kabName));
    }
    return [...map.entries()]
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "id"));
  }, [portal.kecamatan]);

  const initialKec =
    (preset?.kecCode ? portal.kecamatan.find((k) => k.code === preset.kecCode) : null) ??
    (preset?.kabCode ? portal.kecamatan.find((k) => k.kabCode === preset.kabCode) : null) ??
    portal.kecamatan[0] ??
    null;

  const [kabCode, setKabCode] = useState<string>(initialKec?.kabCode ?? kabOptions[0]?.code ?? "");
  const [kecCode, setKecCode] = useState<string>(initialKec?.code ?? "");

  const kecOptions = useMemo(
    () => portal.kecamatan.filter((k) => !kabCode || k.kabCode === kabCode),
    [portal.kecamatan, kabCode]
  );

  const kec = kecOptions.find((k) => k.code === kecCode) ?? portal.kecamatan.find((k) => k.code === kecCode) ?? null;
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

  const chooseKab = (nextKab: string) => {
    setKabCode(nextKab);
    const first = portal.kecamatan.find((k) => k.kabCode === nextKab);
    setKecCode(first?.code ?? "");
  };

  const chooseTugas = (id: string) => {
    setTugasId(id);
    const t = tugasOptions.find((x) => x.id === id);
    if (t?.kecCode) {
      const match = portal.kecamatan.find((k) => k.code === t.kecCode);
      if (match) setKabCode(match.kabCode);
      else if (t.kabCode) setKabCode(t.kabCode);
      setKecCode(t.kecCode);
    } else if (t?.kabCode) {
      chooseKab(t.kabCode);
    }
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

  const gpsFar = gps && kec ? distKm(gps, kec) > 30 : false;
  const point = gps && !gpsFar ? gps : tugas && tugas.lat !== null && tugas.lon !== null && tugas.kecCode === kecCode ? { lat: tugas.lat, lon: tugas.lon } : kec ? { lat: kec.lat, lon: kec.lon } : null;
  const pointLabel = gps && !gpsFar ? `GPS akurasi ${gps.acc} m` : tugas && tugas.kecCode === kecCode ? "Titik tugas" : "Pusat kecamatan";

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

  const resetForm = () => {
    setTugasId(preset?.id ?? "");
    setKabCode(initialKec?.kabCode ?? kabOptions[0]?.code ?? "");
    setKecCode(initialKec?.code ?? "");
    setGps(null);
    setGpsState("idle");
    setHazard(lembar?.hazard ?? "VOLCANO");
    setSummary("");
    setNeeds([]);
    setCustom("");
    setUrgency("sedang");
    pickPhoto(null);
    setError(null);
  };

  const trimmedLen = summary.trim().length;
  const missingHint =
    trimmedLen < 10
      ? `Isi kondisi yang terlihat minimal 10 karakter (${trimmedLen}/10).`
      : photo && !consent
        ? "Centang persetujuan penggunaan foto sebelum mengirim."
        : null;

  const canSend = !!kec && !!point && trimmedLen >= 10 && (!photo || consent) && !busy;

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
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-12 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#26966F] text-white">
          <Check className="h-8 w-8" strokeWidth={2.5} />
        </div>
        <div className="text-lg font-bold text-[#17365D]">Laporan terkirim</div>
        <div className="text-sm font-normal text-[#64748B]">ESDM dan Pemda akan segera memeriksanya.</div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
      {/* Header Form ala Referensi Gambar 2 */}
      <header className="flex items-center gap-3 border-b border-[#E2E8F0] bg-[#F7F9FC] px-5 py-4">
        <BrandIcon name="dokumen" size={34} />
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[#17365D]">Laporkan Kondisi Lapangan</h2>
          <p className="text-xs font-normal text-[#64748B]">
            Kirim kondisi aktual dan kebutuhan warga agar segera diperiksa ESDM dan Pemda.
          </p>
        </div>
      </header>

      <div className="space-y-5 p-5">
        {tugasOptions.length > 0 && (
          <Section label="Terkait tugas">
            <select
              value={tugasId}
              onChange={(e) => chooseTugas(e.target.value)}
              className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-sm font-normal text-[#334155] outline-none focus:border-[#2563A6]"
            >
              <option value="">Tanpa tugas (laporan umum)</option>
              {tugasOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.judul} ({t.kecName ? `${t.kecName}, ` : ""}{shortKabName(t.kabName)})
                </option>
              ))}
            </select>
          </Section>
        )}

        {/* Baris Lokasi Berjenjang: Kabupaten/Kota -> Kecamatan */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Section label="Kabupaten / Kota">
            <select
              value={kabCode}
              onChange={(e) => chooseKab(e.target.value)}
              className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-sm font-normal text-[#334155] outline-none focus:border-[#2563A6]"
            >
              {kabOptions.map((kab) => (
                <option key={kab.code} value={kab.code}>
                  {kab.name}
                </option>
              ))}
            </select>
          </Section>

          <Section label="Kecamatan">
            <select
              value={kecCode}
              onChange={(e) => setKecCode(e.target.value)}
              className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-sm font-normal text-[#334155] outline-none focus:border-[#2563A6]"
            >
              {kecOptions.map((k) => (
                <option key={k.code} value={k.code}>
                  {k.name}
                </option>
              ))}
            </select>
          </Section>
        </div>

        {/* Baris GPS Lokasi */}
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] px-3.5 py-2.5">
          <button
            type="button"
            onClick={locate}
            className="inline-flex items-center gap-2 rounded-lg border border-[#CBDCEB] bg-white px-3 py-1.5 text-xs font-semibold text-[#17365D] transition hover:border-[#2563A6] hover:bg-[#EAF3FA]"
          >
            {gpsState === "busy" ? <Loader2 className="h-4 w-4 animate-spin text-[#2563A6]" /> : <BrandIcon name="kompas" size={18} />}
            Pakai lokasi saya
          </button>
          <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-normal text-[#64748B]">
            <BrandIcon name="pinLokasi" size={20} />
            <span className="truncate">{pointLabel}</span>
          </span>
          {gpsState === "error" && <span className="text-xs font-normal text-[#B45309]">GPS tidak didapat; dipakai {pointLabel.toLowerCase()}.</span>}
          {gpsFar && <span className="text-xs font-normal text-[#B45309]">Lokasi jauh dari kecamatan ini; dipakai {pointLabel.toLowerCase()}.</span>}
        </div>

        {/* Baris 2 (2 Kolom di Desktop): Jenis Bahaya + Tingkat Urgensi */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Section label="Jenis bahaya">
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(HAZARD_VISUAL).map(([id, h]) => {
                const active = hazard === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setHazard(id)}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border-[1.5px] px-2 py-2.5 text-xs transition ${
                      active
                        ? "border-[#2563A6] bg-[#EAF3FA] font-semibold text-[#17365D]"
                        : "border-[#E2E8F0] bg-white font-medium text-[#334155] hover:border-[#2563A6]"
                    }`}
                  >
                    <BrandIcon name={HAZARD_BRAND_ICON[id] ?? "gunungApi"} size={34} />
                    <span>{h.label}</span>
                  </button>
                );
              })}
            </div>
          </Section>

          <Section label="Tingkat urgensi">
            <div className="grid grid-cols-3 gap-2">
              {(["rendah", "sedang", "tinggi"] as const).map((u) => {
                const v = URGENCY_VISUAL[u];
                const on = urgency === u;
                return (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUrgency(u)}
                    className="flex items-center justify-center rounded-xl border py-2.5 text-xs font-semibold transition"
                    style={
                      on
                        ? { borderColor: v.color, backgroundColor: v.color, color: "#FFFFFF" }
                        : { borderColor: "#E2E8F0", color: v.color, backgroundColor: "#FFFFFF" }
                    }
                  >
                    {v.label}
                  </button>
                );
              })}
            </div>
          </Section>
        </div>

        {/* Kebutuhan Warga (Tag Chips) */}
        <Section label="Kebutuhan warga">
          <div className="flex flex-wrap gap-1.5">
            {[...portal.kebutuhanOpsi, ...needs.filter((n) => !portal.kebutuhanOpsi.includes(n))].map((n) => {
              const on = needs.includes(n);
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => toggleNeed(n)}
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    on ? "border-[#2563A6] bg-[#EAF3FA] text-[#17365D]" : "border-[#E2E8F0] bg-white text-[#334155] hover:border-[#2563A6]"
                  }`}
                >
                  {on && <Check className="h-3 w-3 text-[#2563A6]" strokeWidth={2.5} />}
                  {n}
                </button>
              );
            })}
          </div>
          <div className="mt-2.5 flex gap-2">
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustom())}
              maxLength={60}
              placeholder="Tambah kebutuhan lain…"
              className="min-w-0 flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-normal text-[#334155] outline-none focus:border-[#2563A6]"
            />
            <button
              type="button"
              onClick={addCustom}
              disabled={custom.trim().length < 2}
              className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#17365D] hover:border-[#2563A6] disabled:opacity-40"
              aria-label="Tambah kebutuhan"
            >
              <Plus className="h-4 w-4" />
              Tambah
            </button>
          </div>
        </Section>

        {/* Foto Lapangan ala Upload Box Referensi Gambar 2 */}
        <Section label="Foto lapangan (opsional)">
          {preview ? (
            <div className="relative overflow-hidden rounded-xl border border-[#E2E8F0]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="Pratinjau foto laporan" className="max-h-64 w-full object-cover" />
              <button type="button" onClick={() => pickPhoto(null)} className="absolute right-2 top-2 rounded-full bg-[#17365D]/85 p-2 text-white" aria-label="Hapus foto">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-[1.5px] border-dashed border-[#CBD5E1] bg-[#F7F9FC] px-4 py-6 text-center transition hover:border-[#2563A6]">
              <BrandIcon name="kamera" size={44} />
              <div>
                <div className="text-xs font-semibold text-[#17365D]">Ambil atau pilih foto lapangan</div>
                <div className="mt-0.5 text-[11px] font-normal text-[#64748B]">Format JPEG atau PNG, maksimal 5 MB</div>
              </div>
              <span className="mt-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#334155]">
                Pilih berkas
              </span>
              <input type="file" accept="image/jpeg,image/png" capture="environment" className="hidden" onChange={(e) => pickPhoto(e.target.files?.[0] ?? null)} />
            </label>
          )}
          {photo && (
            <label className="mt-2.5 flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#CBDCEB] bg-[#EAF3FA] px-3 py-2.5 text-xs font-normal leading-relaxed text-[#17365D]">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#2563A6]" />
              Saya setuju foto ini dipakai ESDM dan Pemda untuk verifikasi. Data lokasi di dalam foto dihapus otomatis.
            </label>
          )}
        </Section>

        {/* Deskripsi Kondisi */}
        <Section
          label="Kondisi yang terlihat"
          right={`${trimmedLen}/600`}
        >
          <textarea
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            maxLength={600}
            rows={3}
            placeholder="Jelaskan kondisi di lapangan, mis. Hujan abu tipis di halaman sekolah, jalan masih bisa dilalui…"
            className="w-full resize-none rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-sm font-normal text-[#334155] outline-none focus:border-[#2563A6]"
          />
          {missingHint && (
            <p className="mt-1.5 text-xs font-normal text-[#64748B]">{missingHint}</p>
          )}
        </Section>

        {error && <div className="rounded-xl border border-[#DC3F3F]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-normal text-[#DC3F3F]">{error}</div>}
      </div>

      {/* Footer Form ala Referensi Gambar 2 */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-[#F7F9FC] px-5 py-3.5">
        <button
          type="button"
          onClick={resetForm}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-[#64748B] transition hover:border-[#17365D] hover:text-[#17365D] disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset isian
        </button>

        <button
          type="button"
          disabled={!canSend}
          onClick={() => void send()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563A6] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#17365D] disabled:bg-[#94A3B8]"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Kirim laporan
        </button>
      </footer>
    </div>
  );
}

function Section({ label, right, children }: { label: string; right?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="text-xs font-bold uppercase tracking-wide text-[#64748B]">{label}</div>
        {right && <span className="text-[11px] font-normal tabular-nums text-[#64748B]">{right}</span>}
      </div>
      {children}
    </section>
  );
}
