"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, Scale, XCircle } from "lucide-react";
import { Chip } from "@/components/ui/bits";
import type { buildUjiMundurView } from "@/lib/eval/ujiMundur";

export type UjiMundurView = ReturnType<typeof buildUjiMundurView>;

const METODE_WARNA: Record<string, string> = {
  siaga: "#141417",
  penduduk: "#2563EB",
  jarak: "#7C3AED",
  inarisk: "#A1A1AA",
};

const fmtTau = (t: number | null | undefined) => (t === null || t === undefined ? "–" : (t >= 0 ? "+" : "−") + Math.abs(t).toFixed(2).replace(".", ","));
const fmtP = (p: number | null | undefined) => (p === null || p === undefined ? "–" : p.toFixed(2).replace(".", ","));
const fmtN = (n: number) => n.toLocaleString("id-ID");

/** Batang tau dari −1 sampai +1, titik 0 di tengah. */
function TauBar({ tau, min, max, color }: { tau: number | null; min: number | null; max: number | null; color: string }) {
  const pos = (v: number) => `${((v + 1) / 2) * 100}%`;
  return (
    <div className="relative mt-2 h-3 rounded-full bg-[#F4F4F5]">
      <div className="absolute inset-y-0 left-1/2 w-px bg-[#A1A1AA]" />
      {min !== null && max !== null && max > min && (
        <div className="absolute inset-y-0.5 rounded-full opacity-25" style={{ left: pos(min), width: `${((max - min) / 2) * 100}%`, backgroundColor: color }} />
      )}
      {tau !== null && (
        <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow" style={{ left: pos(tau), backgroundColor: color }} />
      )}
    </div>
  );
}

export default function UjiMundurPanel({ data }: { data: UjiMundurView }) {
  const [kbId, setKbId] = useState(data.kebenaran[0]?.id ?? "");
  const [ukuran, setUkuran] = useState<"total" | "berat">("total");
  const h = data.hasil.find((x) => x.kebenaranId === kbId && x.ukuran === ukuran) ?? data.hasil[0];
  const kb = data.kebenaran.find((k) => k.id === h.kebenaranId)!;
  const byKode = new Map(data.baris.map((b) => [b.kode, b]));
  const rusakOf = (kode: string) => byKode.get(kode)?.rusak[h.kebenaranId]?.[ukuran] ?? 0;
  const maxRusak = Math.max(1, ...h.urutanBenar.map(rusakOf));
  const metodeAktif = h.metode.filter((m) => m.tersedia);
  const siaga = h.metode.find((m) => m.id === "siaga")!;
  const pend = h.metode.find((m) => m.id === "penduduk")!;

  const verdict =
    h.putusan === "unggul"
      ? { icon: CheckCircle2, color: "#15803D", soft: "#DCFCE7", text: "Skor SIAGA mengalahkan urutan penduduk saja" }
      : h.putusan === "tergantung_skenario"
        ? { icon: AlertTriangle, color: "#B45309", soft: "#FEF3C7", text: "Hasil bergantung pada kelas guncangan yang belum ada" }
        : { icon: XCircle, color: "#B91C1C", soft: "#FEE2E2", text: "Skor SIAGA belum mengalahkan urutan penduduk saja" };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-extrabold text-[#141417]">Uji mundur: {data.kejadian.nama}</h2>
        <Chip color="#27272A" soft="#F4F4F5">
          M{String(data.kejadian.magnitudo).replace(".", ",")} · {data.kejadian.waktu_lokal.split(",")[0]}
        </Chip>
        <Chip color="#92400E" soft="#FEF3C7" title={kb.catatan}>
          Data BNPB {kb.status_sumber}
        </Chip>
        <Chip>{h.n} kabupaten</Chip>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl border border-[#E6E4DF] bg-white p-0.5 text-xs font-bold">
          {data.kebenaran.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => setKbId(k.id)}
              className={`rounded-lg px-2.5 py-1.5 ${k.id === h.kebenaranId ? "bg-[#141417] text-white" : "text-[#52525B]"}`}
            >
              {new Date(k.tanggal_data).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}
            </button>
          ))}
        </div>
        <div className="flex rounded-xl border border-[#E6E4DF] bg-white p-0.5 text-xs font-bold">
          {(["total", "berat"] as const).map((u) => (
            <button key={u} type="button" onClick={() => setUkuran(u)} className={`rounded-lg px-2.5 py-1.5 ${ukuran === u ? "bg-[#141417] text-white" : "text-[#52525B]"}`}>
              {u === "total" ? "Semua rumah rusak" : "Rusak berat"}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3 rounded-2xl px-4 py-3" style={{ backgroundColor: verdict.soft, color: verdict.color }}>
        <verdict.icon className="h-6 w-6 shrink-0" />
        <div className="text-sm font-extrabold">{verdict.text}</div>
        <div className="ml-auto text-xs font-bold tabular-nums">
          τ {fmtTau(siaga.tau)} vs {fmtTau(pend.tau)}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {h.metode.map((m) => {
          const c = METODE_WARNA[m.id];
          return (
            <div key={m.id} className={`rounded-2xl border bg-white p-3 ${m.tersedia ? "border-[#E6E4DF]" : "border-dashed border-[#D4D4D8] bg-[#FAFAF9]"}`}>
              <div className="flex items-center gap-2 text-sm font-bold text-[#27272A]">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c }} />
                {m.label}
              </div>
              {m.tersedia ? (
                <>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold tabular-nums" style={{ color: c }}>
                      τ {fmtTau(m.tau)}
                    </span>
                    <span className="text-xs font-semibold text-[#71717A]">p {fmtP(m.p)}</span>
                  </div>
                  {m.tauMin !== m.tauMax && (
                    <div className="text-xs font-semibold text-[#71717A]">
                      rentang {fmtTau(m.tauMin)} s.d. {fmtTau(m.tauMax)}
                    </div>
                  )}
                  <TauBar tau={m.tau} min={m.tauMin} max={m.tauMax} color={c} />
                </>
              ) : (
                <div className="mt-2 text-xs font-semibold text-[#71717A]">Belum ada data</div>
              )}
            </div>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E6E4DF] bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-[#F4F4F5] text-left text-xs font-bold text-[#71717A]">
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Kabupaten</th>
              <th className="px-3 py-2">{ukuran === "total" ? "Rumah rusak" : "Rusak berat"}</th>
              <th className="px-3 py-2 text-right">MMI</th>
              {metodeAktif.map((m) => (
                <th key={m.id} className="px-2 py-2 text-center" title={m.label}>
                  <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: METODE_WARNA[m.id] }} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {h.urutanBenar.map((kode, i) => {
              const b = byKode.get(kode)!;
              const r = rusakOf(kode);
              return (
                <tr key={kode} className="border-b border-[#F4F4F5] last:border-0">
                  <td className="px-3 py-2 font-extrabold tabular-nums text-[#141417]">{i + 1}</td>
                  <td className="px-3 py-2 font-bold text-[#27272A]">{b.nama}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-3 w-28 overflow-hidden rounded-full bg-[#F4F4F5]">
                        <div className="h-full rounded-full bg-[#B91C1C]" style={{ width: `${(r / maxRusak) * 100}%` }} />
                      </div>
                      <span className="text-xs font-bold tabular-nums text-[#52525B]">{fmtN(r)}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right text-xs font-bold tabular-nums" title={b.mmi === null ? "Ibu kota tidak tercantum di daftar kota USGS PAGER" : `di ${b.ibukota}`}>
                    {b.mmi === null ? <span className="text-[#B45309]">?</span> : String(b.mmi.toFixed(1)).replace(".", ",")}
                  </td>
                  {metodeAktif.map((m) => {
                    const rank = m.urutan.indexOf(kode) + 1;
                    const diff = Math.abs(rank - (i + 1));
                    const bg = diff === 0 ? "#DCFCE7" : diff === 1 ? "#FEF9C3" : diff <= 3 ? "#FFEDD5" : "#FEE2E2";
                    return (
                      <td key={m.id} className="px-2 py-2 text-center">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-extrabold tabular-nums text-[#27272A]" style={{ backgroundColor: bg }}>
                          {rank}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid gap-2 lg:grid-cols-2">
        <div className="flex flex-wrap gap-1.5">
          <a href={kb.url} target="_blank" rel="noopener noreferrer">
            <Chip icon={ExternalLink} title={kb.sumber}>
              Rumah rusak: BNPB
            </Chip>
          </a>
          <a href={data.sumber.guncangan.url} target="_blank" rel="noopener noreferrer">
            <Chip icon={ExternalLink} title={data.sumber.guncangan.sumber}>
              Guncangan: USGS PAGER
            </Chip>
          </a>
          <a href={data.kejadian.sumber.url} target="_blank" rel="noopener noreferrer">
            <Chip icon={ExternalLink} title={data.kejadian.jenis_magnitudo}>
              Episentrum: USGS
            </Chip>
          </a>
          <a href={data.sumber.penduduk.url} target="_blank" rel="noopener noreferrer">
            <Chip icon={ExternalLink} title={data.sumber.penduduk.sumber}>
              Penduduk: BPS SP2020
            </Chip>
          </a>
          <Chip color="#92400E" soft="#FEF3C7" title={data.sumber.jarak.sumber}>
            Jarak: ESTIMASI
          </Chip>
        </div>
        <div className="flex items-start gap-2 rounded-2xl border border-dashed border-[#D4D4D8] bg-[#FAFAF9] p-3 text-xs text-[#52525B]">
          <Scale className="mt-0.5 h-4 w-4 shrink-0 text-[#71717A]" />
          <div className="space-y-0.5">
            <div>MMI hanya di ibu kota; 3 kabupaten tanpa angka dihitung sebagai rentang</div>
            <div>7 kabupaten terlalu sedikit untuk uji yang kuat (p eksak)</div>
            <div>Berikutnya: penduduk × peta guncangan per kecamatan</div>
          </div>
        </div>
      </div>
    </section>
  );
}
