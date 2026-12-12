"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ClipboardList, Hand, HeartHandshake, Inbox, Loader2, MessageCircle, Plus, RefreshCw, Users } from "lucide-react";
import { usePipelineStream } from "@/hooks/usePipelineStream";
import { Chip, KpiTile, SimChip } from "@/components/ui/bits";
import { fmtDur } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import TugasCard from "@/components/penugasan/TugasCard";
import BuatTugasModal, { type Prefill } from "@/components/penugasan/BuatTugasModal";
import WaModal, { type WaMessage } from "@/components/penugasan/WaModal";
import { URGENCY_VISUAL } from "@/components/penugasan/visual";
import { callApi, type BoardPayload, type PenugasanView } from "@/components/penugasan/types";

type Filter = "aktif" | "arsip";

export default function PenugasanBoard() {
  const [data, setData] = useState<BoardPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("aktif");
  const [creating, setCreating] = useState<Prefill | null>(null);
  const [waMsg, setWaMsg] = useState<{ name: string; msg: WaMessage } | null>(null);
  const [nowMs, setNowMs] = useState(0);
  const loadingRef = useRef(false);

  const load = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    const r = await callApi<BoardPayload>("/api/tugas");
    loadingRef.current = false;
    if (r.ok) {
      setData(r.data);
      setNowMs(Date.now());
      setError(null);
    } else setError(r.data.error || "Gagal memuat.");
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => void load(), 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  usePipelineStream({
    onEvent: (evt) => {
      if (["tugas_updated", "laporan_updated", "lembar_created"].includes(evt.type)) void load();
    },
  });

  if (!data) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-[#71717A]">
        {error ? (
          <>
            <AlertTriangle className="h-8 w-8 text-rose-500" />
            <span className="font-semibold">{error}</span>
          </>
        ) : (
          <Loader2 className="h-8 w-8 animate-spin" />
        )}
      </div>
    );
  }

  const aktif = data.tugas.filter((t) => t.status === "dibuka" || t.status === "berjalan");
  const arsip = data.tugas.filter((t) => t.status === "selesai" || t.status === "ditutup");
  const tawaran = aktif.reduce((n, t) => n + t.penugasan.filter((p) => p.status === "ditawarkan").length, 0);
  const bertugas = aktif.reduce((n, t) => n + t.penugasan.filter((p) => p.status === "berjalan" || p.status === "diterima").length, 0);
  const tanpaTugas = data.kebutuhan.filter((k) => !k.tugasId);
  const shown = filter === "aktif" ? aktif : arsip;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6">
      <div className="mb-4 flex flex-wrap items-stretch gap-2">
        <KpiTile value={tanpaTugas.length} label="Kebutuhan belum ditangani" color="#DC2626" icon={HeartHandshake} />
        <KpiTile value={aktif.length} label="Tugas aktif" color="#1D4ED8" icon={ClipboardList} />
        <KpiTile value={tawaran} label="Tawaran menunggu" color="#6D28D9" icon={Hand} />
        <KpiTile value={bertugas} label="Relawan bertugas" color="#0F8A5F" icon={Users} />
        <button
          type="button"
          onClick={() => setCreating({})}
          className="flex min-w-[150px] items-center justify-center gap-2 rounded-2xl bg-[#0F8A5F] px-5 py-3 text-base font-extrabold text-white shadow-sm transition hover:bg-[#0B6E4B]"
        >
          <Plus className="h-5 w-5" />
          Buat tugas
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        {/* Tugas */}
        <section className="min-w-0">
          <div className="mb-2 flex items-center gap-2">
            {(
              [
                { id: "aktif", label: "Aktif", n: aktif.length },
                { id: "arsip", label: "Selesai & ditutup", n: arsip.length },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`flex items-center gap-2 rounded-xl border-2 px-3 py-1.5 text-sm font-bold transition ${
                  filter === f.id ? "border-[#141417] bg-[#141417] text-white" : "border-[#E6E4DF] bg-white text-[#3F3F46]"
                }`}
              >
                {f.label}
                <span className={`rounded-full px-1.5 text-xs tabular-nums ${filter === f.id ? "bg-white/20" : "bg-[#F4F4F5]"}`}>{f.n}</span>
              </button>
            ))}
            <button type="button" onClick={() => void load()} className="ml-auto rounded-xl border border-[#E6E4DF] bg-white p-2 text-[#71717A] hover:text-[#141417]" title="Muat ulang">
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>

          {shown.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#D4D0C8] text-[#71717A]">
              <Inbox className="h-7 w-7" />
              <span className="text-sm font-semibold">{filter === "aktif" ? "Belum ada tugas aktif" : "Belum ada tugas selesai"}</span>
            </div>
          ) : (
            <div className="grid gap-3 xl:grid-cols-2">
              {shown.map((t) => (
                <TugasCard
                  key={t.id}
                  t={t}
                  relawan={data.relawan}
                  nowMs={nowMs}
                  onChanged={() => void load()}
                  onWa={(p: PenugasanView, msg) => setWaMsg({ name: p.relawanName, msg })}
                />
              ))}
            </div>
          )}
        </section>

        {/* Samping: kebutuhan & relawan */}
        <aside className="min-w-0 space-y-4">
          <section className="rounded-2xl border border-[#E6E4DF] bg-white">
            <h2 className="flex items-center gap-2 border-b border-[#F1EFEA] px-4 py-2.5 text-sm font-extrabold text-[#141417]">
              <HeartHandshake className="h-4 w-4 text-[#DC2626]" />
              Kebutuhan dari lapangan
              <span className="ml-auto rounded-full bg-[#F4F4F5] px-2 text-xs tabular-nums">{data.kebutuhan.length}</span>
            </h2>
            {data.kebutuhan.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm font-semibold text-[#A1A1AA]">Belum ada kebutuhan terverifikasi</p>
            ) : (
              <ul className="divide-y divide-[#F1EFEA]">
                {data.kebutuhan.map((k) => {
                  const u = URGENCY_VISUAL[k.urgency];
                  return (
                    <li key={k.id} className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: u.color }} title={u.label} />
                        <span className="font-extrabold text-[#141417]">{k.kecName}</span>
                        <span className="text-xs font-medium text-[#71717A]">{shortKabName(k.kabName)}</span>
                        {k.isSimulation && <SimChip />}
                        <span className="ml-auto text-xs font-semibold text-[#A1A1AA]">{fmtDur((nowMs - new Date(k.createdAt).getTime()) / 60_000)}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {k.needs.map((n) => (
                          <Chip key={n} color="#1E40AF" soft="#DBEAFE">
                            {n}
                          </Chip>
                        ))}
                      </div>
                      <div className="mt-1.5">
                        {k.tugasId ? (
                          <Chip color="#0F8A5F" soft="#E8F6EF" icon={ClipboardList}>
                            Sudah ada tugas
                          </Chip>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCreating({ kebutuhan: k })}
                            className="flex items-center gap-1 rounded-lg bg-[#141417] px-2.5 py-1 text-xs font-extrabold text-white"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Jadikan tugas
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-[#E6E4DF] bg-white">
            <h2 className="flex items-center gap-2 border-b border-[#F1EFEA] px-4 py-2.5 text-sm font-extrabold text-[#141417]">
              <Users className="h-4 w-4 text-[#2563EB]" />
              Relawan di wilayah
              <span className="ml-auto rounded-full bg-[#F4F4F5] px-2 text-xs tabular-nums">{data.relawan.length}</span>
            </h2>
            <ul className="divide-y divide-[#F1EFEA]">
              {data.relawan.map((r) => (
                <li key={r.id} className="flex items-center gap-2 px-4 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-[#141417]">{r.name}</div>
                    <div className="truncate text-xs text-[#71717A]">{r.institution}</div>
                  </div>
                  {!r.hasWa && (
                    <span title="Nomor WhatsApp belum terdaftar" className="text-[#A1A1AA]">
                      <MessageCircle className="h-4 w-4" />
                    </span>
                  )}
                  <span
                    className="rounded-full px-2 py-0.5 text-xs font-extrabold tabular-nums"
                    style={{ backgroundColor: r.aktif ? "#E8F6EF" : "#F4F4F5", color: r.aktif ? "#0F8A5F" : "#71717A" }}
                    title="Tugas aktif"
                  >
                    {r.aktif}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      {creating && (
        <BuatTugasModal
          board={data}
          prefill={creating}
          onClose={() => setCreating(null)}
          onCreated={() => {
            setCreating(null);
            setFilter("aktif");
            void load();
          }}
        />
      )}
      {waMsg && <WaModal msg={waMsg.msg} relawanName={waMsg.name} onClose={() => setWaMsg(null)} />}
    </div>
  );
}
