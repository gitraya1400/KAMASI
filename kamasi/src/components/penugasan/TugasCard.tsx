"use client";

import { useState } from "react";
import { Check, Loader2, MapPin, MessageCircle, ShieldAlert, UserPlus, X } from "lucide-react";
import { Chip, SimChip } from "@/components/ui/bits";
import { fmtDateTime, fmtDur } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import { PENUGASAN_VISUAL, TUGAS_VISUAL, zonaLabel } from "@/components/penugasan/visual";
import { callApi, type PenugasanView, type RelawanOption, type TugasView } from "@/components/penugasan/types";
import type { WaMessage } from "@/components/penugasan/WaModal";

const ACTIVE = new Set(["diminta", "diterima", "berjalan"]);

/** Batang kuota: kotak hijau per relawan yang sudah bertugas/siap, abu untuk sisa. */
function Slots({ filled, total }: { filled: number; total: number }) {
  const shown = Math.min(total, 12);
  return (
    <div className="flex items-center gap-2">
      <div className="flex flex-1 gap-1">
        {Array.from({ length: shown }).map((_, i) => (
          <div key={i} className="h-2.5 flex-1 rounded-full" style={{ backgroundColor: i < Math.round((filled / total) * shown) ? "#0F8A5F" : "#E4E4E7" }} />
        ))}
      </div>
      <span className="text-sm font-extrabold tabular-nums text-[#141417]">
        {filled}/{total}
      </span>
    </div>
  );
}

function Initial({ name }: { name: string }) {
  const parts = name.replace(/^Relawan\s+/i, "").split(/\s+/);
  const ini = (parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "");
  return <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EAF1FE] text-xs font-extrabold uppercase text-[#1E3A8A]">{ini}</div>;
}

export default function TugasCard({
  t,
  relawan,
  nowMs,
  onChanged,
  onWa,
}: {
  t: TugasView;
  relawan: RelawanOption[];
  nowMs: number;
  onChanged: () => void;
  onWa: (p: PenugasanView, msg: WaMessage) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState("");
  const tv = TUGAS_VISUAL[t.status];
  const open = t.status === "dibuka" || t.status === "berjalan";
  const zl = zonaLabel(t.zonaKrb, t.zonaSumber);

  const taken = new Set(t.penugasan.filter((p) => p.status !== "ditolak_pemda" && p.status !== "ditolak_relawan").map((p) => p.relawanId));
  const candidates = relawan.filter((r) => r.kabCodes.includes(t.kabCode) && !taken.has(r.id));

  const run = async (key: string, url: string, method: string, body?: unknown) => {
    setBusy(key);
    setError(null);
    const r = await callApi(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    setBusy(null);
    if (!r.ok) {
      setError(r.data.error || "Gagal menyimpan.");
      return null;
    }
    return r.data;
  };

  const decide = async (p: PenugasanView, aksi: "terima" | "tolak") => {
    if (await run(`${p.id}:${aksi}`, `/api/penugasan/${p.id}`, "PATCH", { aksi })) onChanged();
  };
  const request = async () => {
    if (!pick) return;
    if (await run("pilih", `/api/tugas/${t.id}`, "PATCH", { aksi: "pilih", relawanId: pick })) {
      setPick("");
      onChanged();
    }
  };
  const setStatus = async (status: "dibuka" | "selesai" | "ditutup") => {
    if (await run(`status:${status}`, `/api/tugas/${t.id}`, "PATCH", { aksi: "status", status })) onChanged();
  };
  const wa = async (p: PenugasanView) => {
    const d = await run(`${p.id}:wa`, `/api/penugasan/${p.id}/wa`, "POST");
    if (d) {
      onWa(p, d as unknown as WaMessage);
      onChanged();
    }
  };

  const shown = t.penugasan.filter((p) => open || p.status === "selesai" || p.status === "berjalan");

  return (
    <article className="flex min-w-0 flex-col rounded-2xl border border-[#E6E4DF] bg-white" style={{ borderLeft: `5px solid ${tv.color}`, opacity: open ? 1 : 0.85 }}>
      <div className="px-4 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip color={tv.color} soft={tv.soft}>
            {tv.label}
          </Chip>
          <Chip>{t.kategori}</Chip>
          {zl && (
            <Chip color="#9A3B0E" soft="#FFF1E6" title={t.zonaSumber === "estimasi" ? "Perkiraan dari data kecamatan" : "Peta KRB MAGMA"}>
              {zl}
            </Chip>
          )}
          {t.peringatan && (
            <Chip color="#92400E" soft="#FEF3C7" icon={ShieldAlert} title={t.peringatan}>
              Peringatan zona
            </Chip>
          )}
          {t.isSimulation && <SimChip />}
          <span className="ml-auto text-xs font-semibold text-[#A1A1AA]">{fmtDur((nowMs - new Date(t.createdAt).getTime()) / 60_000)} lalu</span>
        </div>
        <h3 className="mt-1.5 text-base font-extrabold leading-tight text-[#141417]">{t.judul}</h3>
        <div className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-[#52525B]">
          <MapPin className="h-3.5 w-3.5" />
          {t.kecName} · {shortKabName(t.kabName)}
        </div>
        <p className="mt-1 line-clamp-2 text-sm leading-snug text-[#52525B]">{t.deskripsi}</p>
        <div className="mt-2">
          <Slots filled={t.terisi} total={t.kebutuhan} />
        </div>
      </div>

      {shown.length > 0 && (
        <ul className="mt-3 divide-y divide-[#F1EFEA] border-t border-[#F1EFEA]">
          {shown.map((p) => {
            const pv = PENUGASAN_VISUAL[p.status];
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-2 px-4 py-2">
                <Initial name={p.relawanName} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-[#141417]">{p.relawanName}</div>
                  {p.progres ? (
                    <div className="truncate text-xs italic text-[#52525B]" title={p.progres}>
                      “{p.progres}” · {fmtDateTime(p.progresAt)}
                    </div>
                  ) : p.catatanRelawan ? (
                    <div className="truncate text-xs italic text-[#71717A]">“{p.catatanRelawan}”</div>
                  ) : null}
                </div>
                <Chip color={pv.color} soft={pv.soft} icon={pv.icon}>
                  {pv.label}
                </Chip>
                {p.status === "ditawarkan" && open && (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => void decide(p, "terima")}
                      className="flex items-center gap-1 rounded-lg bg-[#0F8A5F] px-2.5 py-1.5 text-xs font-extrabold text-white disabled:opacity-50"
                    >
                      {busy === `${p.id}:terima` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      Terima
                    </button>
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => void decide(p, "tolak")}
                      className="rounded-lg border border-[#E6E4DF] p-1.5 text-[#9F1239] disabled:opacity-50"
                      title="Tolak tawaran"
                      aria-label="Tolak tawaran"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                {ACTIVE.has(p.status) && open && (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => void wa(p)}
                    className="relative flex items-center gap-1 rounded-lg bg-[#25D366] px-2.5 py-1.5 text-xs font-extrabold text-white disabled:opacity-50"
                    title={p.waCount ? `Pesan terakhir ${fmtDateTime(p.waLastAt)}` : "Kirim tugas lewat WhatsApp"}
                  >
                    {busy === `${p.id}:wa` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageCircle className="h-3.5 w-3.5" />}
                    WA
                    {p.waCount > 0 && <span className="rounded-full bg-white/25 px-1 tabular-nums">{p.waCount}</span>}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {error && <div className="mx-4 mt-2 rounded-lg bg-rose-50 px-3 py-1.5 text-sm font-semibold text-rose-700">{error}</div>}

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-[#F1EFEA] px-4 py-2.5">
        {open && candidates.length > 0 && (
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <select
              value={pick}
              onChange={(e) => setPick(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-[#DDDAD3] bg-white px-2 py-1.5 text-sm font-semibold outline-none"
              aria-label="Pilih relawan"
            >
              <option value="">Minta relawan…</option>
              {candidates.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.aktif ? ` · ${r.aktif} tugas aktif` : ""}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!pick || !!busy}
              onClick={() => void request()}
              className="flex items-center gap-1 rounded-lg bg-[#141417] px-2.5 py-1.5 text-xs font-extrabold text-white disabled:opacity-40"
            >
              {busy === "pilih" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
              Minta
            </button>
          </div>
        )}
        <div className="ml-auto flex gap-1.5">
          {t.status === "berjalan" && (
            <button type="button" disabled={!!busy} onClick={() => void setStatus("selesai")} className="rounded-lg bg-[#3F3F46] px-2.5 py-1.5 text-xs font-extrabold text-white disabled:opacity-50">
              Tandai selesai
            </button>
          )}
          {open && (
            <button type="button" disabled={!!busy} onClick={() => void setStatus("ditutup")} className="rounded-lg border border-[#E6E4DF] px-2.5 py-1.5 text-xs font-bold text-[#52525B] disabled:opacity-50">
              Tutup
            </button>
          )}
          {t.status === "ditutup" && (
            <button type="button" disabled={!!busy} onClick={() => void setStatus("dibuka")} className="rounded-lg border border-[#E6E4DF] px-2.5 py-1.5 text-xs font-bold text-[#1D4ED8] disabled:opacity-50">
              Buka lagi
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
