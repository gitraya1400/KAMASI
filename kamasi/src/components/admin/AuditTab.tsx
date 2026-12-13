"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, Download, History, ListFilter, Loader2, Lock, Search, Users, X } from "lucide-react";
import type { OpsRole } from "@/components/auth/AuthContext";
import { subscribeCopilotUiEvent } from "@/lib/copilot/sandboxStore";
import { Combobox, type ComboboxOption } from "@/components/admin/easyui/Combobox";
import { TidakDitemukan } from "@/components/admin/KeadaanMaskot";
import { Galat, LencanaPeran, btnOutline, inputCls, visualPeranAdmin } from "@/components/admin/formAdmin";

interface Row {
  id: string;
  actor_email: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  before_json: unknown;
  after_json: unknown;
  created_at: string;
}

/** Nama aksi yang mudah dibaca; kode aksi tetap utuh di ekspor CSV. */
const AKSI: Record<string, string> = {
  OPS_LOGIN: "Masuk",
  OPS_LOGIN_DEMO: "Masuk (demo)",
  LEMBAR_TERBIT: "Lembar terbit",
  SIMULASI_LEMBAR: "Lembar simulasi",
  VERIFIKASI_TEKNIS: "Verifikasi teknis",
  VERIFIKASI_KEBUTUHAN: "Verifikasi kebutuhan",
  KONFIRMASI_T1: "Diterima",
  KONFIRMASI_T2: "Diteruskan",
  KONFIRMASI_T3: "Ditindaklanjuti",
  KENDALA_DILAPORKAN: "Kendala dilaporkan",
  AKSI_SANDBOX_DICEGAT: "Aksi simulasi (cache)",
  ESKALASI_OTOMATIS: "Eskalasi otomatis",
  PENGINGAT_OTOMATIS: "Pengingat otomatis",
  PESAN_WA_DIBUAT: "Pesan WA dibuat",
  TUGAS_DIBUAT: "Tugas dibuat",
  TUGAS_STATUS: "Status tugas",
  TUGAS_DIBLOKIR_ZONA: "Tugas ditolak zona",
  PENUGASAN_DIMINTA: "Relawan diminta",
  PENUGASAN_DITAWARKAN: "Tugas ditawarkan",
  PENUGASAN_DITERIMA: "Tugas diterima",
  PENUGASAN_MULAI: "Tugas dimulai",
  PENUGASAN_PROGRES: "Progres tugas",
  PENUGASAN_SELESAI: "Tugas selesai",
  LAPORAN_DIKIRIM: "Laporan lapangan",
  KONTAK_DITAMBAH: "Kontak ditambah",
  KONTAK_DIUBAH: "Kontak diubah",
  KONTAK_DINONAKTIFKAN: "Kontak dinonaktifkan",
  AKUN_WILAYAH_WA_DIUBAH: "Wilayah/WA akun",
  TAU_DIUBAH: "Batas waktu diubah",
  TAU_KHUSUS_DIHAPUS: "Batas waktu khusus dihapus",
  EKSPOR_SNAPSHOT_MAGMA: "Snapshot MAGMA",
  RESET_SKENARIO_DEMO: "Reset demo",
  SEED_DEMO: "Data awal demo",
};
const labelAksi = (a: string) => AKSI[a] ?? a.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const ROLES: OpsRole[] = ["esdm", "pemda", "relawan", "admin"];

function JsonBox({ title, v, tone }: { title: string; v: unknown; tone: string }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="mb-1 text-[13px] font-semibold" style={{ color: tone }}>
        {title}
      </div>
      <pre className="max-h-64 overflow-auto rounded-lg border border-[#E2E8F0] bg-white p-2.5 text-[13px] leading-snug text-[#334155]">
        {v === null || v === undefined ? "-" : JSON.stringify(v, null, 2)}
      </pre>
    </div>
  );
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const tampil = (v: unknown) => (v === null || v === undefined ? "-" : typeof v === "string" ? v : JSON.stringify(v));

/** Bila sebelum & sesudah sama-sama objek: tampilkan hanya isian yang berubah (lama → baru). */
function Rincian({ before, after }: { before: unknown; after: unknown }) {
  if (isObj(before) && isObj(after)) {
    const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)])).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
    return (
      <div className="bg-[#F7F9FC] px-4 py-3">
        {keys.length === 0 ? (
          <div className="text-[13px] text-[#64748B]">Tidak ada isian yang berubah.</div>
        ) : (
          <div className="space-y-1.5">
            {keys.map((k) => (
              <div key={k} className="flex flex-wrap items-center gap-2 text-[13px]">
                <span className="w-32 shrink-0 font-semibold text-[#334155]">{k}</span>
                <span className="rounded-md bg-[#DC3F3F]/10 px-2 py-0.5 font-mono text-[#334155] line-through decoration-[#DC3F3F]">{tampil(before[k])}</span>
                <span className="text-[#94A3B8]">→</span>
                <span className="rounded-md bg-[#26966F]/12 px-2 py-0.5 font-mono text-[#17365D]">{tampil(after[k])}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 bg-[#F7F9FC] px-4 py-3 sm:flex-row">
      {before !== null && before !== undefined && <JsonBox title="Sebelum" v={before} tone="#DC3F3F" />}
      {after !== null && after !== undefined && <JsonBox title={before ? "Sesudah" : "Isi"} v={after} tone="#26966F" />}
    </div>
  );
}

export default function AuditTab() {
  const [rows, setRows] = useState<Row[]>([]);
  const [actions, setActions] = useState<Array<{ action: string; n: number }>>([]);
  const [total, setTotal] = useState(0);
  const [next, setNext] = useState<string | null>(null);
  const [action, setAction] = useState("");
  const [role, setRole] = useState("");
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const params = useCallback(
    (extra: Record<string, string> = {}) => {
      const p = new URLSearchParams();
      if (action) p.set("action", action);
      if (role) p.set("role", role);
      if (qDebounced) p.set("q", qDebounced);
      for (const [k, v] of Object.entries(extra)) p.set(k, v);
      return p.toString();
    },
    [action, role, qDebounced]
  );

  const load = useCallback(
    async (before: string | null) => {
      setLoading(true);
      try {
        const r = await fetch(`/api/admin/audit?${params(before ? { before } : {})}`, { cache: "no-store" });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Gagal memuat.");
        setRows((s) => (before ? [...s, ...j.rows] : j.rows));
        setNext(j.nextBefore);
        setActions(j.actions);
        setTotal(j.total);
        setErr(null);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Gagal memuat.");
      }
      setLoading(false);
    },
    [params]
  );

  useEffect(() => {
    const t = setTimeout(() => void load(null), 0);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    return subscribeCopilotUiEvent((evt) => {
      if (evt.type === "admin:refresh") void load(null);
    });
  }, [load]);

  const aksiOptions = useMemo<ComboboxOption[]>(
    () => [
      { value: "", label: "Semua aksi", short: "Aksi", icon: <ListFilter className="size-4 text-[#64748B]" /> },
      ...actions.map((a) => ({ value: a.action, label: labelAksi(a.action), trailing: a.n.toLocaleString("id-ID") })),
    ],
    [actions]
  );
  const peranOptions: ComboboxOption[] = [
    { value: "", label: "Semua peran", short: "Peran", icon: <Users className="size-4 text-[#64748B]" /> },
    ...ROLES.map((r) => {
      const v = visualPeranAdmin(r);
      return { value: r, label: v.label, icon: <v.icon className="size-4" style={{ color: v.ikon }} /> };
    }),
  ];
  const adaSaringan = !!(q.trim() || action || role);

  return (
    <div data-tour="admin-audit-section" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-[#EAF3FA] text-[#2563A6]">
            <History className="size-5" />
          </span>
          <div>
            <div className="text-[26px] font-bold leading-none tabular-nums text-[#17365D]">{total.toLocaleString("id-ID")}</div>
            <div className="mt-1 flex items-center gap-1 text-[13px] text-[#64748B]">
              <Lock className="size-3.5" /> catatan, tidak bisa diubah atau dihapus
            </div>
          </div>
        </div>
        <a href={`/api/admin/audit?${params({ format: "csv" })}`} className={btnOutline}>
          <Download className="size-4" /> Unduh CSV
        </a>
      </div>

      <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        <div className="relative col-span-2 sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#64748B]" />
          <input type="search" className={`${inputCls} pl-9`} placeholder="Cari pelaku atau data…" aria-label="Cari pelaku atau data" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Combobox
          className="sm:w-64"
          aria-label="Saring aksi"
          options={aksiOptions}
          value={action}
          onValueChange={setAction}
          searchPlaceholder="Cari aksi…"
          highlighted={!!action}
        />
        <Combobox className="sm:w-44" searchable={false} aria-label="Saring peran" options={peranOptions} value={role} onValueChange={setRole} highlighted={!!role} />
        {adaSaringan && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              setAction("");
              setRole("");
            }}
            className="col-span-2 inline-flex h-11 items-center justify-center gap-1.5 justify-self-start rounded-xl px-3 text-[14px] font-semibold text-[#2563A6] transition hover:bg-[#EAF3FA]"
          >
            <X className="size-4" /> Hapus saringan
          </button>
        )}
      </div>

      {err && <Galat>{err}</Galat>}

      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        {rows.length === 0 && !loading && (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <TidakDitemukan judul="Tidak ada catatan" />
          </div>
        )}
        {rows.length === 0 && loading && (
          <div className="flex justify-center py-14">
            <Loader2 className="size-6 animate-spin text-[#2563A6]" />
          </div>
        )}
        {rows.map((r) => {
          const isOpen = open === r.id;
          const waktu = new Date(r.created_at);
          return (
            <div key={r.id} className="border-b border-[#E2E8F0] last:border-0">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : r.id)}
                aria-expanded={isOpen}
                className={`flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-[#F7F9FC] ${isOpen ? "bg-[#F7F9FC]" : ""}`}
              >
                <span className="w-16 shrink-0 leading-tight tabular-nums">
                  <span className="block text-[15px] font-semibold text-[#17365D]">{waktu.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</span>
                  <span className="block text-[13px] text-[#64748B]">{waktu.toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</span>
                </span>
                <span className="hidden sm:inline-flex">
                  <LencanaPeran role={r.actor_role} className="w-24 justify-center" />
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[15px] font-semibold text-[#17365D]">{labelAksi(r.action)}</span>
                  <span className="mt-0.5 block truncate text-[13px] text-[#64748B]">{r.actor_email}</span>
                </span>
                <ChevronDown className={`size-5 shrink-0 text-[#94A3B8] transition-transform ${isOpen ? "rotate-180" : ""}`} />
              </button>
              {isOpen && <Rincian before={r.before_json} after={r.after_json} />}
            </div>
          );
        })}
      </div>

      {rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-[14px] text-[#64748B]">
          <span className="tabular-nums">
            <span className="font-semibold text-[#17365D]">{rows.length.toLocaleString("id-ID")}</span> dari {total.toLocaleString("id-ID")} catatan
          </span>
          {(next || loading) && (
            <button type="button" disabled={loading} onClick={() => void load(next)} className={btnOutline}>
              {loading && <Loader2 className="size-4 animate-spin" />}
              Tampilkan lebih banyak
            </button>
          )}
        </div>
      )}
    </div>
  );
}
