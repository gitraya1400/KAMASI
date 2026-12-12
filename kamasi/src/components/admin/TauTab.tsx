"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { SimChip } from "@/components/ui/bits";
import { HAZARD_VISUAL } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import type { AdminSettings, Hazard, TauRow } from "@/lib/ops/admin";
import { HAZARD_LIST, inputCls, sendJson, useBusy } from "@/components/admin/shared";

const PRESET = [15, 30, 60, 120, 360, 1440];

export function formatMenit(m: number): string {
  if (m % 1440 === 0) return `${m / 1440} hari`;
  if (m % 60 === 0) return `${m / 60} jam`;
  if (m > 60) return `${Math.floor(m / 60)} j ${m % 60} m`;
  return `${m} menit`;
}

type Draft = { hazard: Hazard; kabCode: string | null; tauMenit: number; atasArahan: "ESDM" | "Pemda" };

function TauEditor({ draft, kota, onCancel, onSaved }: { draft: Draft; kota: AdminSettings["areas"] | null; onCancel: () => void; onSaved: () => void }) {
  const [d, setD] = useState(draft);
  const { busy, err, run } = useBusy();
  const save = () =>
    run(async () => {
      const e = await sendJson("/api/admin/tau", "PUT", d);
      if (!e) onSaved();
      return e;
    });
  return (
    <div className="mt-2 space-y-2 rounded-xl border border-[#E4E4E7] bg-[#FAFAF9] p-2.5">
      {kota && (
        <select className={inputCls} value={d.kabCode ?? ""} onChange={(e) => setD({ ...d, kabCode: e.target.value || null })}>
          <option value="">Pilih kabupaten/kota…</option>
          {kota.map((k) => (
            <option key={k.code} value={k.code}>
              {shortKabName(k.name)}
            </option>
          ))}
        </select>
      )}
      <div className="flex flex-wrap gap-1">
        {PRESET.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setD({ ...d, tauMenit: m })}
            className={`rounded-lg border px-2 py-1 text-xs font-bold ${d.tauMenit === m ? "border-[#141417] bg-[#141417] text-white" : "border-[#E4E4E7] bg-white text-[#52525B]"}`}
          >
            {formatMenit(m)}
          </button>
        ))}
        <input
          type="number"
          min={5}
          max={10080}
          className="w-20 rounded-lg border border-[#E4E4E7] bg-white px-2 py-1 text-xs font-bold"
          value={d.tauMenit}
          onChange={(e) => setD({ ...d, tauMenit: Number(e.target.value) })}
          aria-label="Menit"
        />
      </div>
      <div className="flex gap-1">
        {(["ESDM", "Pemda"] as const).map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setD({ ...d, atasArahan: a })}
            className={`flex-1 rounded-lg border px-2 py-1 text-xs font-bold ${d.atasArahan === a ? "border-[#141417] bg-[#141417] text-white" : "border-[#E4E4E7] bg-white text-[#52525B]"}`}
          >
            Arahan {a}
          </button>
        ))}
      </div>
      {err && <div className="text-xs font-semibold text-[#B91C1C]">{err}</div>}
      <div className="flex justify-end gap-1">
        <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1 text-xs font-bold text-[#52525B] hover:bg-[#F4F4F5]">
          Batal
        </button>
        <button
          type="button"
          disabled={busy || (kota !== null && !d.kabCode) || !(d.tauMenit >= 5 && d.tauMenit <= 10080)}
          onClick={() => void save()}
          className="rounded-lg bg-[#141417] px-3 py-1 text-xs font-bold text-white disabled:opacity-30"
        >
          Simpan
        </button>
      </div>
    </div>
  );
}

function HazardTau({ hazard, rows, data, onChanged }: { hazard: Hazard; rows: TauRow[]; data: AdminSettings; onChanged: () => void }) {
  const v = HAZARD_VISUAL[hazard];
  const Icon = v.icon;
  const umum = rows.find((r) => r.kabCode === null);
  const khusus = rows.filter((r) => r.kabCode !== null);
  const [edit, setEdit] = useState<string | null>(null);
  const [delErr, setDelErr] = useState<string | null>(null);
  const kabName = useMemo(() => new Map(data.areas.map((a) => [a.code, shortKabName(a.name)])), [data.areas]);
  const kotaBebas = data.areas.filter((a) => a.level === "city" && !khusus.some((k) => k.kabCode === a.code));

  const hapus = async (kab: string) => {
    const e = await sendJson(`/api/admin/tau?hazard=${hazard}&kab=${kab}`, "DELETE");
    setDelErr(e);
    if (!e) onChanged();
  };
  const done = () => {
    setEdit(null);
    onChanged();
  };

  return (
    <div className="rounded-2xl border border-[#E6E4DF] bg-white p-3">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: v.color + "18", color: v.color }}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="text-sm font-extrabold text-[#141417]">{v.label}</div>
      </div>

      <div className="mt-3 flex items-end gap-2">
        <div className="text-4xl font-black tabular-nums text-[#141417]">{umum ? formatMenit(umum.tauMenit) : "—"}</div>
        <button type="button" onClick={() => setEdit(edit === "umum" ? null : "umum")} className="mb-1 rounded-lg p-1.5 text-[#71717A] hover:bg-[#F4F4F5]" title="Ubah">
          <Pencil className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#71717A]">
        <span>Semua wilayah · arahan {umum?.atasArahan ?? "-"}</span>
        {umum?.isSimulation && <SimChip />}
      </div>
      {edit === "umum" && (
        <TauEditor
          draft={{ hazard, kabCode: null, tauMenit: umum?.tauMenit ?? 60, atasArahan: (umum?.atasArahan as "ESDM" | "Pemda") ?? "ESDM" }}
          kota={null}
          onCancel={() => setEdit(null)}
          onSaved={done}
        />
      )}

      <div className="mt-3 space-y-1.5 border-t border-[#F4F4F5] pt-3">
        {khusus.map((r) => (
          <div key={r.id}>
            <div className="flex items-center gap-2 rounded-xl bg-[#FAFAF9] px-2.5 py-1.5">
              <span className="flex-1 text-sm font-bold text-[#27272A]">{kabName.get(r.kabCode!) ?? r.kabCode}</span>
              <span className="text-sm font-black tabular-nums" style={{ color: v.color }}>
                {formatMenit(r.tauMenit)}
              </span>
              <span className="rounded-md bg-white px-1.5 text-[11px] font-bold text-[#71717A]">{r.atasArahan}</span>
              <button type="button" onClick={() => setEdit(edit === r.kabCode ? null : r.kabCode)} className="rounded-lg p-1 text-[#71717A] hover:bg-white" title="Ubah">
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => void hapus(r.kabCode!)} className="rounded-lg p-1 text-[#B91C1C] hover:bg-white" title="Hapus">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            {edit === r.kabCode && (
              <TauEditor
                draft={{ hazard, kabCode: r.kabCode, tauMenit: r.tauMenit, atasArahan: r.atasArahan as "ESDM" | "Pemda" }}
                kota={null}
                onCancel={() => setEdit(null)}
                onSaved={done}
              />
            )}
          </div>
        ))}
        {delErr && <div className="text-xs font-semibold text-[#B91C1C]">{delErr}</div>}
        {edit === "baru" ? (
          <TauEditor draft={{ hazard, kabCode: null, tauMenit: 30, atasArahan: "Pemda" }} kota={kotaBebas} onCancel={() => setEdit(null)} onSaved={done} />
        ) : (
          kotaBebas.length > 0 && (
            <button
              type="button"
              onClick={() => setEdit("baru")}
              className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-[#D4D4D8] py-1.5 text-xs font-bold text-[#71717A] hover:bg-[#FAFAF9]"
            >
              <Plus className="h-3.5 w-3.5" /> Khusus satu wilayah
            </button>
          )
        )}
      </div>
    </div>
  );
}

export default function TauTab({ data, onChanged }: { data: AdminSettings; onChanged: () => void }) {
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {HAZARD_LIST.map((h) => (
        <HazardTau key={h} hazard={h} rows={data.tau.filter((t) => t.hazard === h)} data={data} onChanged={onChanged} />
      ))}
    </div>
  );
}
