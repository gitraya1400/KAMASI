"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, Download, Loader2, Search } from "lucide-react";
import { ROLE_VISUAL } from "@/components/ui/roles";
import type { OpsRole } from "@/components/auth/AuthContext";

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
  KONFIRMASI_T1: "Diterima",
  KONFIRMASI_T2: "Diteruskan",
  KONFIRMASI_T3: "Ditindaklanjuti",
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
      <div className="mb-1 text-[11px] font-extrabold uppercase tracking-wide" style={{ color: tone }}>
        {title}
      </div>
      <pre className="max-h-64 overflow-auto rounded-lg bg-[#FAFAF9] p-2 text-[11px] leading-snug text-[#3F3F46]">
        {v === null || v === undefined ? "—" : JSON.stringify(v, null, 2)}
      </pre>
    </div>
  );
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const tampil = (v: unknown) => (v === null || v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v));

/** Bila sebelum & sesudah sama-sama objek: tampilkan hanya isian yang berubah (lama → baru). */
function Rincian({ before, after }: { before: unknown; after: unknown }) {
  if (isObj(before) && isObj(after)) {
    const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)])).filter(
      (k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])
    );
    return (
      <div className="px-3 pb-3">
        {keys.length === 0 ? (
          <div className="text-xs font-semibold text-[#A1A1AA]">Tidak ada isian yang berubah.</div>
        ) : (
          <div className="space-y-1">
            {keys.map((k) => (
              <div key={k} className="flex flex-wrap items-center gap-2 rounded-lg bg-[#FAFAF9] px-2 py-1 text-xs">
                <span className="w-30 shrink-0 font-bold text-[#52525B]">{k}</span>
                <span className="rounded bg-[#FEF2F2] px-1.5 py-0.5 font-mono text-[#B91C1C] line-through">{tampil(before[k])}</span>
                <span className="text-[#A1A1AA]">→</span>
                <span className="rounded bg-[#F0FDF4] px-1.5 py-0.5 font-mono text-[#15803D]">{tampil(after[k])}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 px-3 pb-3 sm:flex-row">
      {before !== null && before !== undefined && <JsonBox title="Sebelum" v={before} tone="#B91C1C" />}
      {after !== null && after !== undefined && <JsonBox title={before ? "Sesudah" : "Isi"} v={after} tone="#15803D" />}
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

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E6E4DF] bg-white p-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#A1A1AA]" />
          <input
            className="w-full rounded-xl border border-[#E4E4E7] py-2 pl-8 pr-3 text-sm outline-none focus:border-[#141417]"
            placeholder="Cari pelaku atau data…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <select className="rounded-xl border border-[#E4E4E7] bg-white px-3 py-2 text-sm font-semibold" value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">Semua aksi</option>
          {actions.map((a) => (
            <option key={a.action} value={a.action}>
              {labelAksi(a.action)} ({a.n})
            </option>
          ))}
        </select>
        <div className="flex gap-1">
          {ROLES.map((r) => {
            const rv = ROLE_VISUAL[r];
            const on = role === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => setRole(on ? "" : r)}
                className="flex items-center gap-1 rounded-xl border px-2 py-1.5 text-xs font-bold transition"
                style={on ? { backgroundColor: rv.color, borderColor: rv.color, color: "#fff" } : { borderColor: "#E4E4E7", color: rv.ink }}
              >
                <rv.icon className="h-3.5 w-3.5" />
                {rv.label}
              </button>
            );
          })}
        </div>
        <a
          href={`/api/admin/audit?${params({ format: "csv" })}`}
          className="ml-auto flex items-center gap-1.5 rounded-xl bg-[#141417] px-3 py-2 text-sm font-bold text-white"
        >
          <Download className="h-4 w-4" /> CSV
        </a>
      </div>

      <div className="flex items-baseline gap-2 px-1">
        <span className="text-2xl font-black tabular-nums text-[#141417]">{total.toLocaleString("id-ID")}</span>
        <span className="text-sm font-semibold text-[#71717A]">catatan · tidak bisa diubah atau dihapus</span>
      </div>

      {err && <div className="rounded-xl bg-[#FEF2F2] px-3 py-2 text-sm font-semibold text-[#B91C1C]">{err}</div>}

      <div className="overflow-hidden rounded-2xl border border-[#E6E4DF] bg-white">
        {rows.length === 0 && !loading && <div className="p-8 text-center text-sm font-semibold text-[#A1A1AA]">Tidak ada catatan.</div>}
        {rows.map((r) => {
          const rv = ROLE_VISUAL[r.actor_role as OpsRole];
          const isOpen = open === r.id;
          return (
            <div key={r.id} className="border-b border-[#F4F4F5] last:border-0">
              <button type="button" onClick={() => setOpen(isOpen ? null : r.id)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-[#FAFAF9]">
                <span className="w-[92px] shrink-0 text-xs tabular-nums text-[#71717A]">
                  {new Date(r.created_at).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                </span>
                <span
                  className="hidden w-[76px] shrink-0 items-center justify-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold sm:inline-flex"
                  style={rv ? { color: rv.ink, backgroundColor: rv.soft } : { color: "#52525B", backgroundColor: "#F4F4F5" }}
                >
                  {rv ? <rv.icon className="h-3 w-3" /> : null}
                  {rv?.label ?? (r.actor_role === "system" ? "Sistem" : r.actor_role)}
                </span>
                <span className="w-[150px] shrink-0 truncate text-sm font-bold text-[#141417] sm:w-[210px]">{labelAksi(r.action)}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-[#71717A]">{r.actor_email}</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-[#A1A1AA] transition ${isOpen ? "rotate-180" : ""}`} />
              </button>
              {isOpen && <Rincian before={r.before_json} after={r.after_json} />}
            </div>
          );
        })}
      </div>

      {(next || loading) && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={loading}
            onClick={() => void load(next)}
            className="flex items-center gap-2 rounded-xl border border-[#E4E4E7] bg-white px-4 py-2 text-sm font-bold text-[#52525B]"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Muat lagi
          </button>
        </div>
      )}
    </div>
  );
}
