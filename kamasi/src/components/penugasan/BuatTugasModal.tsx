"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { ChevronDown, Loader2, MapPin, Minus, MousePointerClick, Plus, X } from "lucide-react";
import { STATUS_COLOR, type StatusName } from "@/lib/siagaops/status";
import { shortKabName } from "@/components/ui/roles";
import { ZONE_VISUAL, zonaLabel } from "@/components/penugasan/visual";
import { callApi, type BoardPayload, type KebutuhanView, type ZoneCheck } from "@/components/penugasan/types";

const TugasMap = dynamic(() => import("@/components/penugasan/TugasMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-[#EEEDEA]" />,
});

export interface Prefill {
  kebutuhan?: KebutuhanView;
}

export default function BuatTugasModal({
  board,
  prefill,
  onClose,
  onCreated,
}: {
  board: BoardPayload;
  prefill?: Prefill;
  onClose: () => void;
  onCreated: () => void;
}) {
  const k = prefill?.kebutuhan;
  const initialLembar = board.lembar.find((l) => l.id === k?.lembarId) ?? board.lembar[0] ?? null;
  const [lembarId, setLembarId] = useState<string | null>(initialLembar?.id ?? null);
  const lembar = board.lembar.find((l) => l.id === lembarId) ?? null;

  const kecOptions = useMemo(
    () => board.kecamatan.filter((c) => !lembar || lembar.kabCodes.includes(c.kabCode)),
    [board.kecamatan, lembar]
  );
  const [kecCode, setKecCode] = useState<string>(k?.kecCode ?? kecOptions[0]?.code ?? "");
  const kec = board.kecamatan.find((c) => c.code === kecCode) ?? kecOptions[0] ?? null;
  const [point, setPoint] = useState<{ lat: number; lon: number } | null>(k ? { lat: k.lat, lon: k.lon } : kec ? { lat: kec.lat, lon: kec.lon } : null);

  const [judul, setJudul] = useState("");
  const [kategori, setKategori] = useState<string>(board.kategori[0] ?? "");
  const [deskripsi, setDeskripsi] = useState(k ? `Tindak lanjut laporan: ${k.summary}` : "");
  const [kebutuhan, setKebutuhan] = useState(3);
  const [akui, setAkui] = useState(false);
  const [showText, setShowText] = useState(false);

  const [zona, setZona] = useState<ZoneCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Cek zona setiap titik / rekomendasi berubah (ditunda sebentar agar klik beruntun tidak membanjiri server)
  useEffect(() => {
    if (!lembarId || !point) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setChecking(true);
      const r = await callApi<ZoneCheck>(`/api/tugas/zona?lembarId=${encodeURIComponent(lembarId)}&lat=${point.lat}&lon=${point.lon}`);
      if (cancelled) return;
      setChecking(false);
      if (r.ok) {
        setZona(r.data);
        setAkui(false);
      } else setError(r.data.error || "Zona tidak dapat diperiksa.");
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [lembarId, point]);

  const pickKec = (code: string) => {
    setKecCode(code);
    const c = board.kecamatan.find((x) => x.code === code);
    if (c) setPoint({ lat: c.lat, lon: c.lon });
  };

  const level = zona?.level ?? null;
  const zv = level ? ZONE_VISUAL[level] : null;
  const canSubmit =
    !!lembar && !!kec && !!point && !!zona && !checking && level !== "blokir" && (level !== "peringatan" || akui) && judul.trim().length >= 4 && deskripsi.trim().length >= 10;

  const submit = async () => {
    if (!lembar || !kec || !point) return;
    setBusy(true);
    setError(null);
    const r = await callApi<{ zona?: ZoneCheck; perluAkui?: boolean }>("/api/tugas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lembarId: lembar.id,
        laporanId: k?.id ?? null,
        kecCode: kec.code,
        lat: point.lat,
        lon: point.lon,
        judul,
        kategori,
        deskripsi,
        kebutuhan,
        akuiPeringatan: akui,
      }),
    });
    setBusy(false);
    if (r.ok) {
      onCreated();
      return;
    }
    if (r.data.zona) setZona(r.data.zona);
    setError(r.data.error || "Tugas gagal disimpan.");
  };

  const statusColor = lembar?.hazard === "VOLCANO" && lembar.status ? STATUS_COLOR[lembar.status as StatusName] ?? "#D45D18" : "#92400E";

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-black/50 p-2 backdrop-blur-sm sm:p-4">
      <div className="relative w-full max-w-[1040px] overflow-hidden rounded-2xl bg-[#FAF9F7] shadow-2xl">
        <header className="flex items-center gap-3 border-b border-[#E6E4DF] bg-white px-5 py-3">
          <h2 className="text-lg font-extrabold text-[#141417]">Tugas relawan baru</h2>
          {k && (
            <span className="rounded-full bg-[#DBEAFE] px-2.5 py-0.5 text-xs font-bold text-[#1E40AF]">dari laporan {k.kecName}</span>
          )}
          <button type="button" onClick={onClose} className="ml-auto rounded-xl p-2 text-[#71717A] hover:bg-[#F4F4F5]" aria-label="Tutup">
            <X className="h-5 w-5" />
          </button>
        </header>

        {board.lembar.length === 0 ? (
          <div className="p-10 text-center font-semibold text-[#71717A]">Belum ada rekomendasi resmi aktif di wilayah Anda.</div>
        ) : (
          <div className="grid md:grid-cols-[1.15fr_1fr]">
            {/* Kiri: rekomendasi, peta, hasil cek zona */}
            <div className="border-b border-[#E6E4DF] p-4 md:border-b-0 md:border-r">
              <div className="flex flex-wrap gap-1.5">
                {board.lembar.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setLembarId(l.id)}
                    className={`rounded-xl border-2 px-3 py-1.5 text-sm font-bold transition ${
                      l.id === lembarId ? "border-[#141417] bg-[#141417] text-white" : "border-[#E6E4DF] bg-white text-[#3F3F46]"
                    }`}
                  >
                    {l.title.includes(l.status) ? l.title : `${l.title} · ${l.status}`}
                  </button>
                ))}
              </div>

              <div className="relative isolate mt-3 h-[300px] overflow-hidden rounded-2xl border border-[#E6E4DF] sm:h-[360px]">
                {kec && (
                  <TugasMap
                    heightClassName="h-full"
                    center={{ lat: kec.lat, lon: kec.lon }}
                    point={point}
                    volcano={
                      lembar?.volcano
                        ? {
                            lat: lembar.volcano.lat,
                            lon: lembar.volcano.lon,
                            name: lembar.volcano.name,
                            status: (["Normal", "Waspada", "Siaga", "Awas"].includes(lembar.status)
                              ? lembar.status
                              : "Waspada") as StatusName,
                          }
                        : null
                    }
                    radiusKm={lembar?.radiusKm ?? null}
                    zone={level}
                    onPick={(lat, lon) => setPoint({ lat, lon })}
                  />
                )}
                <div className="pointer-events-none absolute right-2 top-2 z-[500] flex items-center gap-1.5 rounded-lg bg-white/95 px-2 py-1 text-xs font-bold text-[#3F3F46] shadow">
                  <MousePointerClick className="h-3.5 w-3.5" /> Klik peta untuk memindah titik
                </div>
                {lembar?.radiusKm && (
                  <div className="pointer-events-none absolute bottom-2 left-2 z-[500] flex items-center gap-1.5 rounded-lg bg-white/95 px-2 py-1 text-xs font-bold text-[#B91C1C] shadow">
                    <span className="h-3 w-3 rounded-full border-2 border-dashed border-[#DC2626] bg-[#DC2626]/20" />
                    Radius larangan resmi
                  </div>
                )}
              </div>

              {/* Hasil cek zona */}
              <div
                className="mt-3 rounded-2xl border-2 p-3 transition"
                style={{ borderColor: zv?.color ?? "#E6E4DF", backgroundColor: zv?.soft ?? "#fff" }}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ backgroundColor: zv?.color ?? "#A1A1AA" }}>
                    {checking || !zv ? <Loader2 className="h-6 w-6 animate-spin" /> : <zv.icon className="h-6 w-6" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-lg font-extrabold" style={{ color: zv?.color ?? "#52525B" }}>
                      {zv ? zv.label : "Memeriksa zona…"}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#52525B]">
                      {zona?.jarakKm !== null && zona?.jarakKm !== undefined && zona.volcano && (
                        <span>{String(zona.jarakKm).replace(".", ",")} km dari kawah</span>
                      )}
                      {zona?.zonaKrb && (
                        <span className="rounded-full bg-white px-2 py-0.5" title={zona.zonaSumber === "estimasi" ? "Perkiraan dari data kecamatan" : "Peta KRB MAGMA"}>
                          {zonaLabel(zona.zonaKrb, zona.zonaSumber)}
                        </span>
                      )}
                      {lembar && (
                        <span className="rounded-full px-2 py-0.5" style={{ backgroundColor: statusColor, color: lembar.status === "Waspada" ? "#422006" : "#fff" }}>
                          {lembar.status}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {zona && zona.alasan.length > 0 && (
                  <ul className="mt-2 space-y-1 text-sm font-semibold" style={{ color: zv?.color }}>
                    {zona.alasan.map((a) => (
                      <li key={a}>• {a}</li>
                    ))}
                  </ul>
                )}
                {level === "blokir" && <p className="mt-1 text-sm font-bold text-[#991B1B]">Pindahkan titik ke luar lingkaran merah.</p>}
                {level === "peringatan" && (
                  <label className="mt-2 flex cursor-pointer items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm font-bold text-[#92400E]">
                    <input type="checkbox" checked={akui} onChange={(e) => setAkui(e.target.checked)} className="h-5 w-5 accent-[#B45309]" />
                    Saya sudah membaca peringatan ini
                  </label>
                )}
                {lembar && (lembar.klausaLarangan.length > 0 || lembar.klausaWaspada.length > 0) && (
                  <button type="button" onClick={() => setShowText((s) => !s)} className="mt-2 flex items-center gap-1 text-xs font-bold text-[#52525B]">
                    <ChevronDown className={`h-4 w-4 transition ${showText ? "rotate-180" : ""}`} />
                    Kalimat larangan resmi
                  </button>
                )}
                {showText && lembar && (
                  <div className="mt-1 space-y-1.5 text-xs leading-snug">
                    {lembar.klausaLarangan.map((c) => (
                      <p key={c} className="rounded-lg bg-[#FEE2E2] px-2 py-1.5 text-[#7F1D1D]">
                        ⛔ {c}
                      </p>
                    ))}
                    {lembar.klausaWaspada.map((c) => (
                      <p key={c} className="rounded-lg bg-[#FEF3C7] px-2 py-1.5 text-[#78350F]">
                        ⚠️ {c}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Kanan: isi tugas */}
            <div className="space-y-3 p-4">
              <Field label="Kecamatan">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-[#71717A]" />
                  <select
                    value={kec?.code ?? ""}
                    onChange={(e) => pickKec(e.target.value)}
                    className="w-full rounded-xl border border-[#DDDAD3] bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#141417]"
                  >
                    {kecOptions.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} · {shortKabName(c.kabName)}
                      </option>
                    ))}
                  </select>
                </div>
              </Field>

              <Field label="Jenis tugas">
                <div className="flex flex-wrap gap-1.5">
                  {board.kategori.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setKategori(c)}
                      className={`rounded-xl border-2 px-3 py-1.5 text-sm font-bold transition ${
                        c === kategori ? "border-[#0F8A5F] bg-[#0F8A5F] text-white" : "border-[#E6E4DF] bg-white text-[#3F3F46]"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </Field>

              <Field label="Judul">
                <input
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  maxLength={120}
                  placeholder="mis. Bagikan masker di posko nagari"
                  className="w-full rounded-xl border border-[#DDDAD3] bg-white px-3 py-2 text-sm outline-none focus:border-[#141417]"
                />
              </Field>

              <Field label="Yang dikerjakan relawan">
                <textarea
                  value={deskripsi}
                  onChange={(e) => setDeskripsi(e.target.value)}
                  maxLength={800}
                  rows={4}
                  placeholder="Langkah singkat, aman, dan di luar zona larangan"
                  className="w-full resize-none rounded-xl border border-[#DDDAD3] bg-white px-3 py-2 text-sm outline-none focus:border-[#141417]"
                />
              </Field>

              <Field label="Jumlah relawan">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setKebutuhan((n) => Math.max(1, n - 1))} className="rounded-xl border border-[#E6E4DF] bg-white p-2" aria-label="Kurangi">
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-12 text-center text-2xl font-extrabold tabular-nums text-[#141417]">{kebutuhan}</span>
                  <button type="button" onClick={() => setKebutuhan((n) => Math.min(200, n + 1))} className="rounded-xl border border-[#E6E4DF] bg-white p-2" aria-label="Tambah">
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </Field>

              {error && <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</div>}

              <button
                type="button"
                disabled={!canSubmit || busy}
                onClick={() => void submit()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F8A5F] px-4 py-3 text-base font-extrabold text-white transition hover:bg-[#0B6E4B] disabled:cursor-not-allowed disabled:bg-[#A1A1AA]"
              >
                {busy && <Loader2 className="h-5 w-5 animate-spin" />}
                {level === "blokir" ? "Titik di zona larangan" : "Buka tugas"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-xs font-extrabold uppercase tracking-wide text-[#71717A]">{label}</div>
      {children}
    </div>
  );
}
