"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, CircleDashed, Inbox, Map as MapIcon, Pencil, Plus, UserRound, UserRoundCheck, UserRoundX, Users, X } from "lucide-react";
import { BrandIcon, HAZARD_BRAND_ICON } from "@/components/ui/bits";
import { HAZARD_VISUAL } from "@/components/ui/tokens";
import type { AdminSettings, Hazard, KontakRow } from "@/lib/ops/admin";
import { HAZARD_LIST, sendJson, useBusy } from "@/components/admin/shared";
import { Lambang } from "@/components/admin/Lambang";
import { TidakDitemukan } from "@/components/admin/KeadaanMaskot";
import { ChipSimulasi, Galat, Label, Lencana, inputCls, namaRapi } from "@/components/admin/formAdmin";
import { DataTable, type DataTableColumn } from "@/components/admin/easyui/DataTable";
import { Sheet, SheetBody, SheetFooter, SheetHeader, SheetTitle } from "@/components/admin/easyui/Sheet";
import { Combobox, type ComboboxOption } from "@/components/admin/easyui/Combobox";
import { Switch } from "@/components/admin/easyui/Switch";

type Saringan = {
  prov: string;
  peran: "" | "penerima" | "eskalasi";
  akun: "" | "ada" | "tanpa";
  status: "" | "aktif" | "nonaktif";
};

const SARINGAN_AWAL: Saringan = { prov: "", peran: "", akun: "", status: "" };

type Baris = KontakRow & {
  daerah: string;
  keterangan: string;
  provKode: string;
  akunNama: string | null;
  tujuan: KontakRow | null;
};

/* ------------------------------------------------------------------ */
/*  Formulir (panel samping)                                           */
/* ------------------------------------------------------------------ */

type FormState = {
  kabCode: string;
  kecCode: string;
  jabatan: string;
  instansi: string;
  userId: string;
  escalationLevel: number;
  eskalasiKeId: string;
  hazardScope: Hazard[];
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

function dariKontak(k: KontakRow): FormState {
  return {
    kabCode: k.kabCode,
    kecCode: k.kecCode ?? "",
    jabatan: k.jabatan,
    instansi: k.instansi,
    userId: k.userId ?? "",
    escalationLevel: k.escalationLevel,
    eskalasiKeId: k.eskalasiKeId ?? "",
    hazardScope: k.hazardScope,
    active: k.active,
  };
}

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

function KontakForm({
  data,
  edit,
  wilayahOptions,
  onClose,
  onSaved,
}: {
  data: AdminSettings;
  edit: KontakRow | null;
  wilayahOptions: ComboboxOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState<FormState>(edit ? dariKontak(edit) : kosong);
  const { busy, err, run } = useBusy();
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

  const kecOptions = data.areas.filter((a) => a.level === "district" && a.parentCode === f.kabCode);
  const pemda = data.akun.filter((a) => a.role === "pemda");
  const tujuanOptions = useMemo<ComboboxOption[]>(
    () => [
      { value: "", label: "Tidak ada" },
      ...data.kontak
        .filter((k) => k.id !== edit?.id && k.active)
        .map((k) => ({
          value: k.id,
          label: k.jabatan,
          description: namaRapi(k.kabName) + (k.kecName ? `, Kec. ${k.kecName}` : ""),
          icon: <Lambang kode={k.kabCode} nama={k.kabName} size={24} />,
          keywords: [k.kabName, k.instansi],
        })),
    ],
    [data.kontak, edit?.id]
  );
  const wilayah = wilayahOptions.find((o) => o.value === f.kabCode);
  const valid = !!f.kabCode && f.jabatan.trim().length >= 2 && f.instansi.trim().length >= 2 && f.hazardScope.length > 0;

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
    <>
      <SheetHeader>
        <div className="flex items-center gap-3">
          {wilayah ? <Lambang kode={f.kabCode} nama={wilayah.label} size={44} /> : <span className="grid size-11 place-items-center rounded-full bg-[#EAF3FA] text-[#2563A6]"><MapIcon className="size-5" /></span>}
          <div className="min-w-0">
            <SheetTitle>{edit ? "Ubah kontak" : "Tambah kontak"}</SheetTitle>
            <p className="truncate text-[14px] text-[#64748B]">{wilayah?.label ?? "Pilih wilayah dulu"}</p>
          </div>
        </div>
        {edit?.isSimulation && (
          <ChipSimulasi className="mt-2 w-fit" />
        )}
      </SheetHeader>

      <SheetBody className="space-y-5">
        <div>
          <Label htmlFor="kontak-wilayah">Wilayah</Label>
          <Combobox
            id="kontak-wilayah"
            options={wilayahOptions}
            value={f.kabCode}
            onValueChange={(v) => setF((s) => ({ ...s, kabCode: v, kecCode: "" }))}
            placeholder="Pilih provinsi atau kab/kota"
            searchPlaceholder="Cari nama daerah…"
          />
        </div>

        <div>
          <Label htmlFor="kontak-kec">Kecamatan</Label>
          <select id="kontak-kec" className={inputCls} value={f.kecCode} onChange={(e) => set("kecCode", e.target.value)} disabled={kecOptions.length === 0}>
            <option value="">Seluruh wilayah</option>
            {kecOptions.map((a) => (
              <option key={a.code} value={a.code}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="kontak-jabatan">Jabatan</Label>
            <input id="kontak-jabatan" className={inputCls} value={f.jabatan} onChange={(e) => set("jabatan", e.target.value)} placeholder="Pusdalops BPBD Kab. Agam" />
          </div>
          <div>
            <Label htmlFor="kontak-instansi">Instansi</Label>
            <input id="kontak-instansi" className={inputCls} value={f.instansi} onChange={(e) => set("instansi", e.target.value)} placeholder="BPBD Kabupaten Agam" />
          </div>
        </div>

        <div>
          <Label>Peran</Label>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Peran">
            {[
              { n: 1, label: "Penerima" },
              { n: 2, label: "Eskalasi" },
            ].map((o) => (
              <button
                key={o.n}
                type="button"
                role="radio"
                aria-checked={f.escalationLevel === o.n}
                onClick={() => set("escalationLevel", o.n)}
                className={`h-11 rounded-xl border text-[15px] font-semibold transition ${
                  f.escalationLevel === o.n ? "border-[#17365D] bg-[#17365D] text-white" : "border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F7F9FC]"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label htmlFor="kontak-tujuan">Eskalasi ke (bila lewat batas waktu)</Label>
          <Combobox
            id="kontak-tujuan"
            options={tujuanOptions}
            value={f.eskalasiKeId}
            onValueChange={(v) => set("eskalasiKeId", v)}
            placeholder="Tidak ada"
            searchPlaceholder="Cari jabatan atau daerah…"
          />
        </div>

        <div>
          <Label htmlFor="kontak-akun">Akun penerima</Label>
          <select id="kontak-akun" className={inputCls} value={f.userId} onChange={(e) => set("userId", e.target.value)}>
            <option value="">Belum ada akun</option>
            {pemda.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <Label>Jenis bahaya</Label>
          <div className="flex flex-wrap gap-2">
            {HAZARD_LIST.map((h) => {
              const v = HAZARD_VISUAL[h];
              const on = f.hazardScope.includes(h);
              return (
                <button
                  key={h}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set("hazardScope", on ? f.hazardScope.filter((x) => x !== h) : [...f.hazardScope, h])}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border px-3.5 text-[14px] font-semibold transition"
                  style={on ? { color: "#17365D", backgroundColor: "#EAF3FA", borderColor: "#2563A6" } : { color: "#64748B", backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}
                >
                  <BrandIcon name={HAZARD_BRAND_ICON[h] ?? "gunungApi"} size={22} className={on ? "" : "opacity-55 grayscale"} />
                  {v.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] px-4 py-3">
          <div>
            <div className="text-[15px] font-semibold text-[#17365D]">Kontak aktif</div>
            <div className="text-[13px] text-[#64748B]">Nonaktif berarti tidak menerima lembar baru</div>
          </div>
          <Switch checked={f.active} onChange={(v) => set("active", v)} label="Kontak aktif" />
        </div>

        {err && <Galat>{err}</Galat>}
      </SheetBody>

      <SheetFooter>
        <button type="button" onClick={onClose} className="h-11 rounded-xl px-4 text-[15px] font-semibold text-[#334155] hover:bg-[#F7F9FC]">
          Batal
        </button>
        <button
          type="button"
          disabled={busy || !valid}
          onClick={() => void save()}
          className="h-11 rounded-xl bg-[#17365D] px-5 text-[15px] font-semibold text-white transition hover:bg-[#1F4677] disabled:opacity-40"
        >
          {busy ? "Menyimpan…" : "Simpan"}
        </button>
      </SheetFooter>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Tab                                                                */
/* ------------------------------------------------------------------ */

/** Lolos semua saringan. `kecuali` dilewati agar angka di tiap dropdown menunjukkan hasil bila pilihan itu diganti. */
function lolos(k: Baris, s: Saringan, kecuali?: keyof Saringan): boolean {
  if (kecuali !== "prov" && s.prov && k.provKode !== s.prov) return false;
  if (kecuali !== "peran" && s.peran && (s.peran === "eskalasi") !== (k.escalationLevel >= 2)) return false;
  if (kecuali !== "akun" && s.akun && (s.akun === "ada") !== !!k.userId) return false;
  if (kecuali !== "status" && s.status && (s.status === "aktif") !== k.active) return false;
  return true;
}

function Titik({ warna, isi = true }: { warna: string; isi?: boolean }) {
  return <span className="size-2.5 rounded-full" style={isi ? { backgroundColor: warna } : { boxShadow: `inset 0 0 0 2px ${warna}` }} />;
}

export default function KontakTab({ data, onChanged }: { data: AdminSettings; onChanged: () => void }) {
  const [s, setS] = useState<Saringan>(SARINGAN_AWAL);
  const [query, setQuery] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [form, setForm] = useState<{ edit: KontakRow | null; key: number }>({ edit: null, key: 0 });
  const [pending, setPending] = useState<string | null>(null);
  const [rowErr, setRowErr] = useState<string | null>(null);

  const areaByCode = useMemo(() => new Map(data.areas.map((a) => [a.code, a])), [data.areas]);

  const baris = useMemo<Baris[]>(() => {
    const byId = new Map(data.kontak.map((k) => [k.id, k]));
    const akunName = new Map(data.akun.map((a) => [a.id, a.name]));
    return data.kontak.map((k) => {
      const isProv = k.kabCode.length === 2;
      const provKode = k.kabCode.slice(0, 2);
      const provNama = areaByCode.get(provKode)?.name;
      return {
        ...k,
        daerah: namaRapi(k.kabName),
        keterangan: k.kecName ? `Kec. ${k.kecName}` : isProv ? "Tingkat provinsi" : provNama ? namaRapi(provNama) : "",
        provKode,
        akunNama: k.userId ? (akunName.get(k.userId) ?? k.userId) : null,
        tujuan: k.eskalasiKeId ? (byId.get(k.eskalasiKeId) ?? null) : null,
      };
    });
  }, [data.kontak, data.akun, areaByCode]);

  const rows = useMemo(() => baris.filter((k) => lolos(k, s)), [baris, s]);

  // angka di tiap pilihan dropdown
  const hitung = useMemo(() => {
    const dasar = (kecuali: keyof Saringan) => baris.filter((k) => lolos(k, s, kecuali));
    const n = (list: Baris[], f: (k: Baris) => boolean) => list.filter(f).length;
    const dProv = dasar("prov");
    const perProv = new Map<string, number>();
    for (const k of dProv) perProv.set(k.provKode, (perProv.get(k.provKode) ?? 0) + 1);
    const dPeran = dasar("peran");
    const dAkun = dasar("akun");
    const dStatus = dasar("status");
    return {
      provSemua: dProv.length,
      perProv,
      peran: { semua: dPeran.length, penerima: n(dPeran, (k) => k.escalationLevel < 2), eskalasi: n(dPeran, (k) => k.escalationLevel >= 2) },
      akun: { semua: dAkun.length, ada: n(dAkun, (k) => !!k.userId), tanpa: n(dAkun, (k) => !k.userId) },
      status: { semua: dStatus.length, aktif: n(dStatus, (k) => k.active), nonaktif: n(dStatus, (k) => !k.active) },
    };
  }, [baris, s]);

  const provOptions = useMemo<ComboboxOption[]>(
    () => [
      { value: "", label: "Semua provinsi", icon: <MapIcon className="size-5 text-[#2563A6]" />, trailing: hitung.provSemua },
      ...data.areas
        .filter((a) => a.level === "province")
        .map((a) => ({
          value: a.code,
          label: namaRapi(a.name),
          icon: <Lambang kode={a.code} nama={a.name} size={24} />,
          trailing: hitung.perProv.get(a.code) ?? 0,
        }))
        .sort((a, b) => a.label.localeCompare(b.label, "id")),
    ],
    [data.areas, hitung]
  );

  const peranOptions: ComboboxOption[] = [
    { value: "", label: "Semua peran", short: "Peran", icon: <Users className="size-4 text-[#64748B]" />, trailing: hitung.peran.semua },
    { value: "penerima", label: "Penerima", icon: <Inbox className="size-4 text-[#2563A6]" />, trailing: hitung.peran.penerima },
    { value: "eskalasi", label: "Eskalasi", icon: <ArrowUpRight className="size-4 text-[#168C8C]" />, trailing: hitung.peran.eskalasi },
  ];
  const akunOptions: ComboboxOption[] = [
    { value: "", label: "Semua akun", short: "Akun", icon: <Users className="size-4 text-[#64748B]" />, trailing: hitung.akun.semua },
    { value: "ada", label: "Punya akun", icon: <UserRoundCheck className="size-4 text-[#26966F]" />, trailing: hitung.akun.ada },
    { value: "tanpa", label: "Tanpa akun", icon: <UserRoundX className="size-4 text-[#64748B]" />, trailing: hitung.akun.tanpa },
  ];
  const statusOptions: ComboboxOption[] = [
    { value: "", label: "Semua status", short: "Status", icon: <CircleDashed className="size-4 text-[#64748B]" />, trailing: hitung.status.semua },
    { value: "aktif", label: "Aktif", icon: <Titik warna="#26966F" />, trailing: hitung.status.aktif },
    { value: "nonaktif", label: "Nonaktif", icon: <Titik warna="#64748B" isi={false} />, trailing: hitung.status.nonaktif },
  ];

  const ubahSaringan = <K extends keyof Saringan>(k: K, v: Saringan[K]) => setS((x) => ({ ...x, [k]: v }));
  const adaSaringan = query.trim() !== "" || Object.values(s).some(Boolean);
  const hapusSaringan = () => {
    setS(SARINGAN_AWAL);
    setQuery("");
  };

  const wilayahOptions = useMemo<ComboboxOption[]>(
    () =>
      data.areas
        .filter((a) => a.level !== "district")
        .map((a) => ({
          value: a.code,
          label: a.level === "province" ? `Provinsi ${namaRapi(a.name)}` : namaRapi(a.name),
          description: a.level === "province" ? "Tingkat provinsi" : namaRapi(areaByCode.get(a.parentCode ?? "")?.name ?? ""),
          icon: <Lambang kode={a.code} nama={a.name} size={24} />,
          keywords: [a.code],
        }))
        .sort((a, b) => a.label.localeCompare(b.label, "id")),
    [data.areas, areaByCode]
  );

  const jumlahSimulasi = data.kontak.filter((k) => k.isSimulation).length;

  const buka = (edit: KontakRow | null) => {
    setForm((s) => ({ edit, key: s.key + 1 }));
    setSheetOpen(true);
  };

  const toggle = async (k: KontakRow) => {
    setPending(k.id);
    setRowErr(null);
    const e = await sendJson(`/api/admin/kontak/${k.id}`, "PATCH", toPayload({ ...dariKontak(k), active: !k.active }));
    setPending(null);
    if (e) setRowErr(`${namaRapi(k.kabName)}: ${e}`);
    else onChanged();
  };

  const columns: DataTableColumn<Baris>[] = [
    {
      key: "daerah",
      header: "Daerah",
      primary: true,
      width: "minmax(0,1.5fr)",
      cell: (k) => (
        <span className="flex min-w-0 items-center gap-3">
          <Lambang kode={k.kabCode} nama={k.kabName} size={36} />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate">{k.daerah}</span>
            <span className="mt-0.5 truncate text-[13px] font-normal text-[#64748B]">{k.keterangan}</span>
          </span>
        </span>
      ),
    },
    {
      key: "jabatan",
      header: "Kontak",
      width: "minmax(0,1.6fr)",
      fullWidthOnMobile: true,
      cell: (k) => (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate font-medium text-[#17365D]">{k.jabatan}</span>
          {k.tujuan ? (
            <span className="mt-1 flex min-w-0 items-center gap-1 text-[13px] text-[#64748B]" title={`Eskalasi ke ${k.tujuan.jabatan}`}>
              <ArrowUpRight className="size-3.5 shrink-0 text-[#168C8C]" />
              <span className="truncate">{k.tujuan.jabatan}</span>
            </span>
          ) : (
            <span className="mt-1 truncate text-[13px] text-[#64748B]">{k.instansi.replace(/\s*\[SIMULASI\]\s*$/, "")}</span>
          )}
        </span>
      ),
    },
    {
      key: "peran",
      header: "Peran",
      width: "128px",
      accessor: (k) => k.escalationLevel,
      cell: (k) =>
        k.escalationLevel >= 2 ? (
          <Lencana nada="teal" ikon={ArrowUpRight}>
            Eskalasi
          </Lencana>
        ) : (
          <Lencana nada="info" ikon={Inbox}>
            Penerima
          </Lencana>
        ),
    },
    {
      key: "bahaya",
      header: "Bahaya",
      width: "128px",
      sortable: false,
      cell: (k) => (
        <span className="flex items-center gap-1.5">
          {k.hazardScope.map((h) => {
            const v = HAZARD_VISUAL[h];
            return (
              <span key={h} title={v.label} className="grid size-8 place-items-center rounded-full border border-[#E2E8F0] bg-[#F7F9FC]">
                <BrandIcon name={HAZARD_BRAND_ICON[h] ?? "gunungApi"} size={20} />
                <span className="sr-only">{v.label}</span>
              </span>
            );
          })}
        </span>
      ),
    },
    {
      key: "akun",
      header: "Akun",
      width: "minmax(0,1fr)",
      accessor: (k) => k.akunNama,
      cell: (k) =>
        k.akunNama ? (
          <span className="flex min-w-0 items-center gap-1.5 text-[#17365D]">
            <UserRound className="size-4 shrink-0 text-[#2563A6]" />
            <span className="truncate">{k.akunNama}</span>
          </span>
        ) : (
          <span className="text-[13px] text-[#64748B]">Belum ada</span>
        ),
    },
    {
      key: "active",
      header: "Aktif",
      width: "88px",
      align: "center",
      cell: (k) => <Switch checked={k.active} disabled={pending === k.id} onChange={() => void toggle(k)} label={`${k.active ? "Nonaktifkan" : "Aktifkan"} ${k.jabatan}`} />,
    },
    {
      key: "ubah",
      header: "Ubah",
      width: "72px",
      align: "center",
      sortable: false,
      hideOnMobile: true,
      cell: (k) => (
        <button
          type="button"
          onClick={() => buka(k)}
          aria-label={`Ubah ${k.jabatan}`}
          className="grid size-11 place-items-center rounded-xl text-[#64748B] transition hover:bg-[#EAF3FA] hover:text-[#2563A6]"
        >
          <Pencil className="size-4" />
        </button>
      ),
    },
  ];

  const saringan = (
    <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
      <Combobox
        className="col-span-2 sm:w-64"
        aria-label="Saring provinsi"
        options={provOptions}
        value={s.prov}
        onValueChange={(v) => ubahSaringan("prov", v)}
        placeholder="Semua provinsi"
        searchPlaceholder="Cari provinsi…"
        highlighted={!!s.prov}
      />
      <Combobox
        className="sm:w-44"
        searchable={false}
        aria-label="Saring peran"
        options={peranOptions}
        value={s.peran}
        onValueChange={(v) => ubahSaringan("peran", v as Saringan["peran"])}
        highlighted={!!s.peran}
      />
      <Combobox
        className="sm:w-44"
        searchable={false}
        aria-label="Saring akun"
        options={akunOptions}
        value={s.akun}
        onValueChange={(v) => ubahSaringan("akun", v as Saringan["akun"])}
        highlighted={!!s.akun}
      />
      <Combobox
        className="sm:w-44"
        searchable={false}
        aria-label="Saring status"
        options={statusOptions}
        value={s.status}
        onValueChange={(v) => ubahSaringan("status", v as Saringan["status"])}
        highlighted={!!s.status}
      />
      {adaSaringan && (
        <button
          type="button"
          onClick={hapusSaringan}
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-[14px] font-semibold text-[#2563A6] transition hover:bg-[#EAF3FA]"
        >
          <X className="size-4" /> Hapus saringan
        </button>
      )}
      {jumlahSimulasi > 0 && (
        <ChipSimulasi className="col-span-2 justify-self-start sm:ml-auto" title="Kontak contoh untuk demonstrasi, bukan kontak resmi">
          {jumlahSimulasi === data.kontak.length ? "Semua kontak SIMULASI" : `${jumlahSimulasi} kontak SIMULASI`}
        </ChipSimulasi>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {rowErr && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-[#DC3F3F]/30 bg-[#DC3F3F]/8 px-4 py-2.5 text-[14px] font-semibold text-[#17365D]">
          {rowErr}
          <button type="button" onClick={() => setRowErr(null)} className="rounded-lg px-2 py-1 hover:bg-white/60">
            Tutup
          </button>
        </div>
      )}

      <DataTable
        rows={rows}
        columns={columns}
        unitLabel="kontak"
        searchPlaceholder="Cari daerah atau jabatan…"
        searchText={(k) => `${k.daerah} ${k.keterangan} ${k.jabatan} ${k.instansi} ${k.akunNama ?? ""}`}
        query={query}
        onQueryChange={setQuery}
        filters={saringan}
        pageSize={10}
        resetKey={`${s.prov}|${s.peran}|${s.akun}|${s.status}`}
        onRowClick={(k) => buka(k)}
        ariaLabel="Kontak daerah"
        toolbar={
          <button
            type="button"
            onClick={() => buka(null)}
            aria-label="Tambah kontak"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#17365D] px-3.5 text-[15px] font-semibold text-white transition hover:bg-[#1F4677] sm:px-4"
          >
            <Plus className="size-4" />
            <span className="hidden sm:inline">Tambah kontak</span>
          </button>
        }
        emptyState={
          <TidakDitemukan judul="Tidak ada kontak">
            {adaSaringan && (
              <button
                type="button"
                onClick={hapusSaringan}
                className="h-11 rounded-xl border border-[#E2E8F0] bg-white px-4 text-[14px] font-semibold text-[#17365D] transition hover:bg-[#F7F9FC]"
              >
                Hapus saringan
              </button>
            )}
          </TidakDitemukan>
        }
      />

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <KontakForm key={form.key} data={data} edit={form.edit} wilayahOptions={wilayahOptions} onClose={() => setSheetOpen(false)} onSaved={onChanged} />
      </Sheet>
    </div>
  );
}
