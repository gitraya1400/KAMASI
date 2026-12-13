"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Check, MessageCircle, Pencil, Plus, Search, TriangleAlert, Users, X } from "lucide-react";
import type { AdminSettings, AkunRow } from "@/lib/ops/admin";
import { sendJson, useBusy } from "@/components/admin/shared";
import { Lambang } from "@/components/admin/Lambang";
import { TidakDitemukan } from "@/components/admin/KeadaanMaskot";
import { Maskot } from "@/components/ui/Maskot";
import { DataTable, type DataTableColumn } from "@/components/admin/easyui/DataTable";
import { Sheet, SheetBody, SheetFooter, SheetHeader, SheetTitle } from "@/components/admin/easyui/Sheet";
import { Combobox, type ComboboxOption } from "@/components/admin/easyui/Combobox";
import { Galat, IkonPeran, Label, LencanaPeran, btnGhost, btnOutline, btnPrimary, iconBtn, inputCls, namaPendek, namaRapi, visualPeranAdmin } from "@/components/admin/formAdmin";
import { IlustrasiPeta, IlustrasiPonselPesan } from "@/components/admin/ilustrasi";

const MAKS_WILAYAH = 20; // batas API

type Area = AdminSettings["areas"][number];

/** "081234567890" → "0812 3456 7890" */
const rapiWa = (wa: string) => wa.replace(/(\d{4})(?=\d)/g, "$1 ");

/* ------------------------------------------------------------------ */
/*  Penjelasan di atas tabel                                           */
/* ------------------------------------------------------------------ */

function KartuPenjelasan({ ilustrasi, judul, isi, children }: { ilustrasi: ReactNode; judul: string; isi: string; children: ReactNode }) {
  return (
    <div className="flex flex-col rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
      <div className="flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC]">{ilustrasi}</span>
        <div className="min-w-0">
          <h3 className="text-[17px] font-bold text-[#17365D]">{judul}</h3>
          <p className="mt-0.5 text-[15px] text-[#475569]">{isi}</p>
        </div>
      </div>
      <div className="mt-4 flex min-h-12 flex-col justify-center border-t border-[#E2E8F0] pt-3">{children}</div>
    </div>
  );
}

function Penjelasan({
  dilayani,
  totalKota,
  tanpaWa,
  totalAkun,
  saringBelum,
  onLihatBelum,
}: {
  dilayani: number;
  totalKota: number;
  tanpaWa: number;
  totalAkun: number;
  saringBelum: boolean;
  onLihatBelum: () => void;
}) {
  const persen = totalKota ? (dilayani / totalKota) * 100 : 0;
  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-linear-to-br from-[#EAF3FA] via-[#F7F9FC] to-white p-5 sm:p-6">
      <div className="-mt-1 flex items-center justify-between gap-4 sm:-mt-2">
        <h2 className="text-[20px] font-semibold text-[#17365D]">Atur daerah dan nomor WhatsApp tiap petugas</h2>
        {/* Maskot Pemda dan Relawan berdiri di tepi atas kartu */}
        <div className="flex shrink-0 items-end gap-3 sm:mr-5">
          <Maskot nama="pemda" tinggi={112} />
          <Maskot nama="relawan" tinggi={104} className="hidden sm:block" />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <KartuPenjelasan ilustrasi={<IlustrasiPeta size={50} />} judul="Wilayah kerja" isi="Lembar dan tugas dari daerah ini masuk ke petugasnya">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-[26px] font-bold leading-none tabular-nums text-[#17365D]">{dilayani}</span>
            <span className="text-[14px] text-[#64748B]">dari {totalKota} kab/kota sudah ada petugas</span>
          </div>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#E2E8F0]">
            <div className="h-full rounded-full bg-linear-to-r from-[#2563A6] to-[#168C8C]" style={{ width: `${Math.max(persen, 1.5)}%` }} />
          </div>
        </KartuPenjelasan>

        <KartuPenjelasan ilustrasi={<IlustrasiPonselPesan size={50} />} judul="Nomor WhatsApp" isi="Pesan tugas dikirim ke nomor ini">
          {tanpaWa > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <TriangleAlert className="size-5 self-center text-[#E99A27]" aria-hidden />
                <span className="text-[26px] font-bold leading-none tabular-nums text-[#17365D]">{tanpaWa}</span>
                <span className="text-[14px] text-[#64748B]">dari {totalAkun} akun belum ada nomor</span>
              </div>
              <button
                type="button"
                onClick={onLihatBelum}
                aria-pressed={saringBelum}
                className={saringBelum ? `${btnPrimary} h-10 px-3 text-[14px]` : `${btnOutline} h-10 border-[#17365D] px-3 text-[14px]`}
              >
                {saringBelum ? "Tampilkan semua" : "Lihat akunnya"}
              </button>
            </div>
          ) : (
            <span className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#17365D]">
              <Check className="size-5 text-[#26966F]" /> Semua akun sudah ada nomor
            </span>
          )}
        </KartuPenjelasan>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Pemilih wilayah kerja                                              */
/* ------------------------------------------------------------------ */

function PemilihWilayah({ value, onChange, kota, byCode }: { value: string[]; onChange: (v: string[]) => void; kota: Area[]; byCode: Map<string, Area> }) {
  const [q, setQ] = useState("");
  const penuh = value.length >= MAKS_WILAYAH;
  const cari = q.trim().toLowerCase();

  const daftar = useMemo(() => {
    if (cari) {
      return kota
        .filter((k) => k.name.toLowerCase().includes(cari) || (byCode.get(k.parentCode ?? "")?.name.toLowerCase().includes(cari) ?? false))
        .slice(0, 40);
    }
    // tanpa kata kunci: kab/kota lain di provinsi yang sama
    const provDipilih = new Set(value.map((c) => c.slice(0, 2)));
    return kota.filter((k) => provDipilih.has(k.code.slice(0, 2)) && !value.includes(k.code));
  }, [cari, kota, byCode, value]);

  const toggle = (code: string) => onChange(value.includes(code) ? value.filter((c) => c !== code) : [...value, code]);

  return (
    <div className="space-y-3">
      {value.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {value.map((c) => {
            const a = byCode.get(c);
            return (
              <span key={c} className="inline-flex h-10 items-center gap-2 rounded-full border border-[#D6E6F5] bg-[#EAF3FA] pl-1.5 pr-1 text-[14px] font-semibold text-[#17365D]">
                <Lambang kode={c} nama={a?.name ?? c} size={28} />
                {a ? namaPendek(a.name) : c}
                <button
                  type="button"
                  onClick={() => toggle(c)}
                  aria-label={`Hapus ${a ? namaPendek(a.name) : c}`}
                  className="grid size-8 place-items-center rounded-full text-[#64748B] transition hover:bg-white hover:text-[#DC3F3F]"
                >
                  <X className="size-4" />
                </button>
              </span>
            );
          })}
        </div>
      ) : (
        <p className="flex items-center gap-2 rounded-xl border border-[#E99A27]/50 bg-[#E99A27]/12 px-3 py-2.5 text-[14px] font-semibold text-[#17365D]">
          <TriangleAlert className="size-4 shrink-0 text-[#E99A27]" aria-hidden /> Belum ada wilayah, pilih paling sedikit satu
        </p>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#64748B]" />
        <input
          className={`${inputCls} pl-9`}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari kab/kota untuk ditambah…"
          aria-label="Cari kab/kota"
        />
      </div>

      {daftar.length > 0 ? (
        <div className="max-h-72 overflow-y-auto overscroll-contain rounded-xl border border-[#E2E8F0] p-1">
          {!cari && <p className="px-2.5 pb-1 pt-2 text-[13px] font-semibold text-[#64748B]">Di provinsi yang sama</p>}
          {daftar.map((k) => {
            const on = value.includes(k.code);
            const mati = !on && penuh;
            return (
              <button
                key={k.code}
                type="button"
                disabled={mati}
                onClick={() => toggle(k.code)}
                aria-pressed={on}
                className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left transition hover:bg-[#F7F9FC] disabled:opacity-40"
              >
                <Lambang kode={k.code} nama={k.name} size={28} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] text-[#17365D]">{namaRapi(k.name)}</span>
                  <span className="block truncate text-[13px] text-[#64748B]">{namaRapi(byCode.get(k.parentCode ?? "")?.name ?? "")}</span>
                </span>
                <span className={`grid size-6 shrink-0 place-items-center rounded-md border ${on ? "border-[#2563A6] bg-[#2563A6] text-white" : "border-[#CBD5E1] bg-white"}`}>
                  {on && <Check className="size-4" />}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        cari && <p className="px-1 text-[14px] text-[#64748B]">Tidak ada kab/kota yang cocok</p>
      )}

      <p className="text-[13px] text-[#64748B]">
        {value.length} dari maks. {MAKS_WILAYAH} wilayah
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Panel ubah akun                                                    */
/* ------------------------------------------------------------------ */

function AkunForm({ akun, kota, byCode, onClose, onSaved }: { akun: AkunRow; kota: Area[]; byCode: Map<string, Area>; onClose: () => void; onSaved: () => void }) {
  const [wa, setWa] = useState(akun.waNumber ?? "");
  const [wil, setWil] = useState<string[]>(akun.wilayah);
  const { busy, err, run } = useBusy();
  const dirty = wa.trim() !== (akun.waNumber ?? "") || wil.slice().sort().join() !== akun.wilayah.slice().sort().join();

  const save = () =>
    run(async () => {
      const e = await sendJson(`/api/admin/akun/${akun.id}`, "PATCH", { waNumber: wa.trim() || null, wilayah: wil });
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
          <IkonPeran role={akun.role} size={44} />
          <div className="min-w-0">
            <SheetTitle>{akun.name}</SheetTitle>
            <p className="mt-1 flex min-w-0 items-center gap-2 text-[14px] text-[#64748B]">
              <LencanaPeran role={akun.role} className="h-6 text-[12px]" />
              <span className="truncate">{akun.institution}</span>
            </p>
          </div>
        </div>
      </SheetHeader>

      <SheetBody className="space-y-6">
        <div>
          <Label htmlFor="akun-wa">Nomor WhatsApp</Label>
          <div className="relative">
            <MessageCircle className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#26966F]" />
            <input id="akun-wa" className={`${inputCls} pl-9`} inputMode="tel" placeholder="0812 3456 7890" value={wa} onChange={(e) => setWa(e.target.value)} />
          </div>
          <p className="mt-1.5 text-[13px] text-[#64748B]">Pesan tugas dikirim ke nomor ini, boleh diawali 08 atau 62</p>
        </div>

        <div>
          <Label>Wilayah kerja</Label>
          <p className="-mt-1 mb-3 text-[13px] text-[#64748B]">Lembar dan tugas dari daerah ini masuk ke petugas ini</p>
          <PemilihWilayah value={wil} onChange={setWil} kota={kota} byCode={byCode} />
        </div>

        {err && <Galat>{err}</Galat>}
      </SheetBody>

      <SheetFooter>
        <button type="button" onClick={onClose} className={btnGhost}>
          Batal
        </button>
        <button type="button" disabled={!dirty || busy || wil.length === 0} onClick={() => void save()} className={btnPrimary}>
          {busy ? "Menyimpan…" : "Simpan"}
        </button>
      </SheetFooter>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Tab                                                                */
/* ------------------------------------------------------------------ */

type Saringan = { peran: "" | "pemda" | "relawan"; wa: "" | "ada" | "belum" };
const AWAL: Saringan = { peran: "", wa: "" };

export default function AkunTab({ data, onChanged }: { data: AdminSettings; onChanged: () => void }) {
  const [s, setS] = useState<Saringan>(AWAL);
  const [query, setQuery] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [form, setForm] = useState<{ akun: AkunRow | null; key: number }>({ akun: null, key: 0 });

  const byCode = useMemo(() => new Map(data.areas.map((a) => [a.code, a])), [data.areas]);
  const kota = useMemo(() => data.areas.filter((a) => a.level === "city").sort((a, b) => namaRapi(a.name).localeCompare(namaRapi(b.name), "id")), [data.areas]);
  const lapangan = useMemo(() => data.akun.filter((a) => a.role === "pemda" || a.role === "relawan"), [data.akun]);
  const lain = data.akun.filter((a) => a.role !== "pemda" && a.role !== "relawan");

  const rows = lapangan.filter((a) => (!s.peran || a.role === s.peran) && (!s.wa || (s.wa === "ada") === !!a.waNumber));
  const tanpaWa = lapangan.filter((a) => !a.waNumber).length;
  const dilayani = new Set(lapangan.flatMap((a) => a.wilayah)).size;
  const adaSaringan = query.trim() !== "" || !!s.peran || !!s.wa;

  const hitungPeran = (p: string) => lapangan.filter((a) => (!p || a.role === p) && (!s.wa || (s.wa === "ada") === !!a.waNumber)).length;
  const hitungWa = (w: string) => lapangan.filter((a) => (!s.peran || a.role === s.peran) && (!w || (w === "ada") === !!a.waNumber)).length;

  const peranOptions: ComboboxOption[] = [
    { value: "", label: "Semua peran", short: "Peran", icon: <Users className="size-4 text-[#64748B]" />, trailing: hitungPeran("") },
    ...(["pemda", "relawan"] as const).map((r) => {
      const v = visualPeranAdmin(r);
      return { value: r, label: v.label, icon: <v.icon className="size-4" style={{ color: v.ikon }} />, trailing: hitungPeran(r) };
    }),
  ];
  const waOptions: ComboboxOption[] = [
    { value: "", label: "Semua WhatsApp", short: "WhatsApp", icon: <MessageCircle className="size-4 text-[#64748B]" />, trailing: hitungWa("") },
    { value: "ada", label: "Sudah ada", icon: <MessageCircle className="size-4 text-[#26966F]" />, trailing: hitungWa("ada") },
    { value: "belum", label: "Belum ada", icon: <TriangleAlert className="size-4 text-[#E99A27]" />, trailing: hitungWa("belum") },
  ];

  const buka = (akun: AkunRow) => {
    setForm((f) => ({ akun, key: f.key + 1 }));
    setSheetOpen(true);
  };

  const columns: DataTableColumn<AkunRow>[] = [
    {
      key: "name",
      header: "Akun",
      primary: true,
      width: "minmax(0,1.4fr)",
      cell: (a) => (
        <span className="flex min-w-0 items-center gap-3">
          <IkonPeran role={a.role} />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate">{a.name}</span>
            <span className="mt-0.5 truncate text-[13px] font-normal text-[#64748B]">{a.institution}</span>
          </span>
        </span>
      ),
    },
    {
      key: "role",
      header: "Peran",
      width: "120px",
      cell: (a) => <LencanaPeran role={a.role} />,
    },
    {
      key: "wilayah",
      header: "Wilayah kerja",
      width: "minmax(0,2fr)",
      fullWidthOnMobile: true,
      accessor: (a) => a.wilayah.length,
      cell: (a) => (
        <span className="flex flex-wrap items-center gap-1.5">
          {a.wilayah.slice(0, 3).map((c) => {
            const ar = byCode.get(c);
            return (
              <span key={c} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#F7F9FC] pl-1 pr-2.5 text-[13px] font-medium text-[#334155]">
                <Lambang kode={c} nama={ar?.name ?? c} size={24} />
                {ar ? namaPendek(ar.name) : c}
              </span>
            );
          })}
          {a.wilayah.length > 3 && <span className="text-[13px] font-semibold text-[#64748B]">+{a.wilayah.length - 3}</span>}
          {a.wilayah.length === 0 && <span className="text-[13px] text-[#64748B]">Belum ada</span>}
        </span>
      ),
    },
    {
      key: "waNumber",
      header: "WhatsApp",
      width: "176px",
      cell: (a) =>
        a.waNumber ? (
          <span className="inline-flex items-center gap-1.5 tabular-nums text-[#17365D]">
            <MessageCircle className="size-4 text-[#26966F]" />
            {rapiWa(a.waNumber)}
          </span>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              buka(a);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#E99A27]/50 bg-[#E99A27]/12 px-3 text-[13px] font-semibold text-[#17365D] transition-colors hover:bg-[#E99A27]/20"
          >
            <Plus className="size-3.5 text-[#E99A27]" /> Tambah nomor
          </button>
        ),
    },
    {
      key: "ubah",
      header: "Ubah",
      width: "72px",
      align: "center",
      sortable: false,
      hideOnMobile: true,
      cell: (a) => (
        <button type="button" onClick={() => buka(a)} aria-label={`Ubah ${a.name}`} className={iconBtn}>
          <Pencil className="size-4" />
        </button>
      ),
    },
  ];

  const saringan = (
    <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
      <Combobox
        className="sm:w-44"
        searchable={false}
        aria-label="Saring peran"
        options={peranOptions}
        value={s.peran}
        onValueChange={(v) => setS((x) => ({ ...x, peran: v as Saringan["peran"] }))}
        highlighted={!!s.peran}
      />
      <Combobox
        className="sm:w-48"
        searchable={false}
        aria-label="Saring WhatsApp"
        options={waOptions}
        value={s.wa}
        onValueChange={(v) => setS((x) => ({ ...x, wa: v as Saringan["wa"] }))}
        highlighted={!!s.wa}
      />
      {adaSaringan && (
        <button
          type="button"
          onClick={() => {
            setS(AWAL);
            setQuery("");
          }}
          className="col-span-2 inline-flex h-11 items-center justify-center gap-1.5 justify-self-start rounded-xl px-3 text-[14px] font-semibold text-[#2563A6] transition hover:bg-[#EAF3FA]"
        >
          <X className="size-4" /> Hapus saringan
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <Penjelasan
        dilayani={dilayani}
        totalKota={kota.length}
        tanpaWa={tanpaWa}
        totalAkun={lapangan.length}
        saringBelum={s.wa === "belum"}
        onLihatBelum={() => setS((x) => ({ ...x, wa: x.wa === "belum" ? "" : "belum" }))}
      />

      <DataTable
        rows={rows}
        columns={columns}
        unitLabel="akun"
        searchPlaceholder="Cari nama atau wilayah…"
        searchText={(a) => `${a.name} ${a.institution} ${a.wilayah.map((c) => byCode.get(c)?.name ?? "").join(" ")}`}
        query={query}
        onQueryChange={setQuery}
        filters={saringan}
        resetKey={`${s.peran}|${s.wa}`}
        onRowClick={buka}
        ariaLabel="Akun Pemda dan Relawan"
        emptyState={<TidakDitemukan judul="Tidak ada akun" />}
      />

      {lain.length > 0 && (
        <section>
          <h3 className="mb-2 text-[14px] font-semibold text-[#64748B]">Akun yang tidak perlu diatur</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {lain.map((a) => (
              <div key={a.id} className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3">
                {a.role === "esdm" || a.role === "admin" ? <Maskot nama={a.role} tinggi={64} /> : <IkonPeran role={a.role} size={40} />}
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold text-[#17365D]">{a.name}</p>
                  <p className="text-[14px] text-[#64748B]">{a.role === "esdm" ? "Otomatis melihat semua daerah" : "Tidak menangani lembar dan tugas"}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        {form.akun && <AkunForm key={form.key} akun={form.akun} kota={kota} byCode={byCode} onClose={() => setSheetOpen(false)} onSaved={onChanged} />}
      </Sheet>
    </div>
  );
}
