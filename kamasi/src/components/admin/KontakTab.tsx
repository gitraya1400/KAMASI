"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, Pencil, Plus, Power, UserRound } from "lucide-react";
import { Chip, SimChip } from "@/components/ui/bits";
import { shortKabName } from "@/components/ui/roles";
import type { AdminSettings, KontakRow } from "@/lib/ops/admin";
import { Field, HAZARD_LIST, HazardChip, inputCls, Modal, sendJson, useBusy } from "@/components/admin/shared";

type FormState = {
  kabCode: string;
  kecCode: string;
  jabatan: string;
  instansi: string;
  userId: string;
  escalationLevel: number;
  eskalasiKeId: string;
  hazardScope: KontakRow["hazardScope"];
  active: boolean;
};

const kosong: FormState = {
  kabCode: "",
  kecCode: "",
  jabatan: "",
  instansi: "",
  userId: "",
  escalationLevel: 1,
  eskalasiKeId: "",
  hazardScope: ["VOLCANO"],
  active: true,
};

function toPayload(f: FormState) {
  return {
    kabCode: f.kabCode,
    kecCode: f.kecCode || null,
    jabatan: f.jabatan,
    instansi: f.instansi,
    userId: f.userId || null,
    escalationLevel: f.escalationLevel,
    eskalasiKeId: f.eskalasiKeId || null,
    hazardScope: f.hazardScope,
    active: f.active,
  };
}

function KontakForm({ data, edit, onClose, onSaved }: { data: AdminSettings; edit: KontakRow | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<FormState>(
    edit
      ? {
          kabCode: edit.kabCode,
          kecCode: edit.kecCode ?? "",
          jabatan: edit.jabatan,
          instansi: edit.instansi,
          userId: edit.userId ?? "",
          escalationLevel: edit.escalationLevel,
          eskalasiKeId: edit.eskalasiKeId ?? "",
          hazardScope: edit.hazardScope,
          active: edit.active,
        }
      : kosong
  );
  const { busy, err, run } = useBusy();
  const kabOptions = data.areas.filter((a) => a.level !== "district");
  const kecOptions = data.areas.filter((a) => a.level === "district" && a.parentCode === f.kabCode);
  const pemda = data.akun.filter((a) => a.role === "pemda");
  const tujuan = data.kontak.filter((k) => k.id !== edit?.id && k.active);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

  const save = () =>
    run(async () => {
      const e = await sendJson(edit ? `/api/admin/kontak/${edit.id}` : "/api/admin/kontak", edit ? "PATCH" : "POST", toPayload(f));
      if (!e) {
        onSaved();
        onClose();
      }
      return e;
    });

  return (
    <Modal title={edit ? "Ubah kontak" : "Tambah kontak"} onClose={onClose}>
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Kabupaten/kota">
            <select className={inputCls} value={f.kabCode} onChange={(e) => setF((s) => ({ ...s, kabCode: e.target.value, kecCode: "" }))}>
              <option value="">Pilih…</option>
              {kabOptions.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.level === "province" ? `Provinsi ${a.name}` : shortKabName(a.name)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Kecamatan (opsional)">
            <select className={inputCls} value={f.kecCode} onChange={(e) => set("kecCode", e.target.value)} disabled={kecOptions.length === 0}>
              <option value="">Seluruh wilayah</option>
              {kecOptions.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Jabatan">
          <input className={inputCls} value={f.jabatan} onChange={(e) => set("jabatan", e.target.value)} placeholder="mis. Pusdalops BPBD Kab. Agam" />
        </Field>
        <Field label="Instansi">
          <input className={inputCls} value={f.instansi} onChange={(e) => set("instansi", e.target.value)} placeholder="mis. BPBD Kabupaten Agam" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Akun penerima">
            <select className={inputCls} value={f.userId} onChange={(e) => set("userId", e.target.value)}>
              <option value="">Belum ada akun</option>
              {pemda.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Jenjang">
            <div className="flex gap-1">
              {[1, 2].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => set("escalationLevel", n)}
                  className={`flex-1 rounded-xl border px-3 py-2 text-sm font-bold ${f.escalationLevel === n ? "border-[#141417] bg-[#141417] text-white" : "border-[#E4E4E7] text-[#52525B]"}`}
                >
                  {n === 1 ? "Penerima" : "Eskalasi"}
                </button>
              ))}
            </div>
          </Field>
        </div>
        <Field label="Eskalasi ke (bila lewat batas waktu)">
          <select className={inputCls} value={f.eskalasiKeId} onChange={(e) => set("eskalasiKeId", e.target.value)}>
            <option value="">Tidak ada</option>
            {tujuan.map((k) => (
              <option key={k.id} value={k.id}>
                {k.jabatan}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Jenis bahaya">
          <div className="flex flex-wrap gap-1.5">
            {HAZARD_LIST.map((h) => (
              <HazardChip
                key={h}
                h={h}
                on={f.hazardScope.includes(h)}
                onClick={() => set("hazardScope", f.hazardScope.includes(h) ? f.hazardScope.filter((x) => x !== h) : [...f.hazardScope, h])}
              />
            ))}
          </div>
        </Field>
        {err && <div className="rounded-xl bg-[#FEF2F2] px-3 py-2 text-sm font-semibold text-[#B91C1C]">{err}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm font-bold text-[#52525B] hover:bg-[#F4F4F5]">
            Batal
          </button>
          <button
            type="button"
            disabled={busy || !f.kabCode || f.jabatan.trim().length < 2 || f.instansi.trim().length < 2 || f.hazardScope.length === 0}
            onClick={() => void save()}
            className="rounded-xl bg-[#141417] px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
          >
            Simpan
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default function KontakTab({ data, onChanged }: { data: AdminSettings; onChanged: () => void }) {
  const [form, setForm] = useState<{ edit: KontakRow | null } | null>(null);
  const [rowErr, setRowErr] = useState<Record<string, string>>({});
  const byId = useMemo(() => new Map(data.kontak.map((k) => [k.id, k])), [data.kontak]);
  const akunName = useMemo(() => new Map(data.akun.map((a) => [a.id, a.name])), [data.akun]);

  const groups = useMemo(() => {
    const m = new Map<string, KontakRow[]>();
    for (const k of data.kontak) m.set(k.kabName, [...(m.get(k.kabName) ?? []), k]);
    return Array.from(m.entries());
  }, [data.kontak]);

  const toggle = async (k: KontakRow) => {
    const e = await sendJson(`/api/admin/kontak/${k.id}`, "PATCH", {
      ...toPayload({
        kabCode: k.kabCode,
        kecCode: k.kecCode ?? "",
        jabatan: k.jabatan,
        instansi: k.instansi,
        userId: k.userId ?? "",
        escalationLevel: k.escalationLevel,
        eskalasiKeId: k.eskalasiKeId ?? "",
        hazardScope: k.hazardScope,
        active: !k.active,
      }),
    });
    setRowErr((s) => ({ ...s, [k.id]: e ?? "" }));
    if (!e) onChanged();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Chip>{data.kontak.filter((k) => k.active).length} aktif</Chip>
        <Chip color="#71717A">{data.kontak.filter((k) => !k.active).length} nonaktif</Chip>
        <button type="button" onClick={() => setForm({ edit: null })} className="ml-auto flex items-center gap-1.5 rounded-xl bg-[#141417] px-3 py-2 text-sm font-bold text-white">
          <Plus className="h-4 w-4" /> Tambah kontak
        </button>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {groups.map(([kab, list]) => (
          <div key={kab} className="min-w-0 rounded-2xl border border-[#E6E4DF] bg-white p-3">
            <div className="mb-2 text-sm font-extrabold text-[#141417]">{shortKabName(kab)}</div>
            <div className="space-y-2">
              {list.map((k) => {
                const target = k.eskalasiKeId ? byId.get(k.eskalasiKeId) : null;
                return (
                  <div key={k.id} className={`rounded-xl border p-2.5 ${k.active ? "border-[#F4F4F5]" : "border-dashed border-[#E4E4E7] opacity-60"}`}>
                    <div className="flex items-start gap-2">
                      <span
                        className="mt-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-extrabold"
                        style={k.escalationLevel >= 2 ? { color: "#9A3412", backgroundColor: "#FFEDD5" } : { color: "#166534", backgroundColor: "#DCFCE7" }}
                      >
                        {k.escalationLevel >= 2 ? "ESKALASI" : "PENERIMA"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-[#27272A]">{k.jabatan}</div>
                        <div className="text-xs text-[#71717A]">{k.kecName ? `Kec. ${k.kecName}` : "Seluruh wilayah"}</div>
                      </div>
                      <button type="button" onClick={() => setForm({ edit: k })} className="rounded-lg p-1.5 text-[#71717A] hover:bg-[#F4F4F5]" title="Ubah">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggle(k)}
                        className={`rounded-lg p-1.5 hover:bg-[#F4F4F5] ${k.active ? "text-[#15803D]" : "text-[#A1A1AA]"}`}
                        title={k.active ? "Nonaktifkan" : "Aktifkan"}
                      >
                        <Power className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {k.isSimulation && <SimChip />}
                      {k.hazardScope.map((h) => (
                        <HazardChip key={h} h={h} />
                      ))}
                      {k.userId ? (
                        <Chip icon={UserRound} className="max-w-full whitespace-normal!">{akunName.get(k.userId) ?? k.userId}</Chip>
                      ) : (
                        <Chip color="#92400E" soft="#FEF3C7">
                          Tanpa akun
                        </Chip>
                      )}
                      {target && (
                        <Chip icon={ArrowUpRight} color="#9A3412" soft="#FFF7ED" className="max-w-full whitespace-normal!">
                          {target.jabatan}
                        </Chip>
                      )}
                    </div>
                    {rowErr[k.id] && <div className="mt-1.5 text-xs font-semibold text-[#B91C1C]">{rowErr[k.id]}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {form && <KontakForm data={data} edit={form.edit} onClose={() => setForm(null)} onSaved={onChanged} />}
    </div>
  );
}
