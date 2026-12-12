"use client";

import { useMemo, useState } from "react";
import { Check, MessageCircle, TriangleAlert } from "lucide-react";
import { ROLE_VISUAL, shortKabName } from "@/components/ui/roles";
import type { OpsRole } from "@/components/auth/AuthContext";
import type { AdminSettings, AkunRow } from "@/lib/ops/admin";
import { inputCls, sendJson, useBusy } from "@/components/admin/shared";

function AkunCard({ akun, kota, onChanged }: { akun: AkunRow; kota: AdminSettings["areas"]; onChanged: () => void }) {
  const [wa, setWa] = useState(akun.waNumber ?? "");
  const [wil, setWil] = useState<string[]>(akun.wilayah);
  const [saved, setSaved] = useState(false);
  const { busy, err, run } = useBusy();
  const rv = ROLE_VISUAL[akun.role as OpsRole] ?? ROLE_VISUAL.admin;
  const Icon = rv.icon;
  const dirty = wa.trim() !== (akun.waNumber ?? "") || wil.slice().sort().join() !== akun.wilayah.slice().sort().join();

  const save = () =>
    run(async () => {
      const e = await sendJson(`/api/admin/akun/${akun.id}`, "PATCH", { waNumber: wa.trim() || null, wilayah: wil });
      if (!e) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
        onChanged();
      }
      return e;
    });

  return (
    <div className="rounded-2xl border border-[#E6E4DF] bg-white p-3">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: rv.soft, color: rv.color }}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-extrabold leading-tight text-[#141417]">{akun.name}</div>
          <div className="text-xs font-bold" style={{ color: rv.ink }}>
            {rv.label}
          </div>
        </div>
        {!akun.waNumber && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-xs font-bold text-[#92400E]">
            <TriangleAlert className="h-3.5 w-3.5" /> Tanpa WA
          </span>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2">
        <MessageCircle className="h-4 w-4 shrink-0 text-[#16A34A]" />
        <input className={inputCls} inputMode="tel" placeholder="0812xxxxxxx" value={wa} onChange={(e) => setWa(e.target.value)} />
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {kota.map((k) => {
          const on = wil.includes(k.code);
          return (
            <button
              key={k.code}
              type="button"
              onClick={() => setWil((s) => (on ? s.filter((x) => x !== k.code) : [...s, k.code]))}
              className={`rounded-full border px-2.5 py-1 text-xs font-bold transition ${on ? "" : "border-[#E4E4E7] bg-[#FAFAFA] text-[#A1A1AA]"}`}
              style={on ? { color: rv.ink, backgroundColor: rv.soft, borderColor: rv.color + "55" } : undefined}
            >
              {shortKabName(k.name)}
            </button>
          );
        })}
      </div>

      {err && <div className="mt-2 rounded-xl bg-[#FEF2F2] px-3 py-2 text-sm font-semibold text-[#B91C1C]">{err}</div>}
      <div className="mt-3 flex items-center justify-end gap-2">
        {saved && (
          <span className="inline-flex items-center gap-1 text-sm font-bold text-[#15803D]">
            <Check className="h-4 w-4" /> Tersimpan
          </span>
        )}
        <button
          type="button"
          disabled={!dirty || busy || wil.length === 0}
          onClick={() => void save()}
          className="rounded-xl bg-[#141417] px-4 py-1.5 text-sm font-bold text-white disabled:opacity-30"
        >
          Simpan
        </button>
      </div>
    </div>
  );
}

export default function AkunTab({ data, onChanged }: { data: AdminSettings; onChanged: () => void }) {
  const kota = useMemo(() => data.areas.filter((a) => a.level === "city"), [data.areas]);
  const lapangan = data.akun.filter((a) => a.role === "pemda" || a.role === "relawan");
  const lain = data.akun.filter((a) => a.role !== "pemda" && a.role !== "relawan");

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {lapangan.map((a) => (
          <AkunCard key={`${a.id}:${a.waNumber}:${a.wilayah.join()}`} akun={a} kota={kota} onChanged={onChanged} />
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {lain.map((a) => {
          const rv = ROLE_VISUAL[a.role as OpsRole] ?? ROLE_VISUAL.admin;
          return (
            <span key={a.id} className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E4DF] bg-white px-3 py-1 text-xs font-bold text-[#52525B]">
              <rv.icon className="h-3.5 w-3.5" style={{ color: rv.color }} />
              {a.name} · {a.role === "esdm" ? "semua wilayah" : "tanpa wilayah"}
            </span>
          );
        })}
      </div>
    </div>
  );
}
