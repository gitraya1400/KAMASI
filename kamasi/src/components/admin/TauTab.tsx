"use client";

import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight, Hourglass, Pencil, Plus, Trash2, Zap } from "lucide-react";
import { BrandIcon, HAZARD_BRAND_ICON } from "@/components/ui/bits";
import { HAZARD_VISUAL } from "@/components/ui/tokens";
import type { AdminSettings, Hazard, TauRow } from "@/lib/ops/admin";
import { REMINDER_AT } from "@/lib/ops/tau";
import { HAZARD_LIST, sendJson, useBusy } from "@/components/admin/shared";
import { Lambang } from "@/components/admin/Lambang";
import { Sheet, SheetBody, SheetFooter, SheetHeader, SheetTitle } from "@/components/admin/easyui/Sheet";
import { Combobox, type ComboboxOption } from "@/components/admin/easyui/Combobox";
import { ChipSimulasi, Galat, Label, Lencana, Segmented, btnGhost, btnOutline, btnPrimary, iconBtn, inputCls, namaPendek, namaRapi } from "@/components/admin/formAdmin";
import {
  IlustrasiBel,
  IlustrasiLembar,
  IlustrasiSirene,
  PemandanganGempa,
  PemandanganGerakanTanah,
  PemandanganGunungApi,
} from "@/components/admin/ilustrasi";

const PRESET = [15, 30, 60, 120, 360, 1440];

export function formatMenit(m: number): string {
  if (m % 1440 === 0) return `${m / 1440} hari`;
  if (m % 60 === 0) return `${m / 60} jam`;
  if (m > 60) return `${Math.floor(m / 60)} j ${m % 60} m`;
  return `${m} menit`;
}

type Arahan = "ESDM" | "Pemda";
type Draft = { hazard: Hazard; kabCode: string | null; tauMenit: number; atasArahan: Arahan };
type Ubah = { draft: Draft; jenis: "umum" | "khusus" | "baru"; key: number };
type Area = AdminSettings["areas"][number];

const sah = (m: number) => Number.isInteger(m) && m >= 5 && m <= 10080;

const ADEGAN: Record<Hazard, (p: { className?: string }) => ReactNode> = {
  VOLCANO: PemandanganGunungApi,
  GROUNDMOVE: PemandanganGerakanTanah,
  QUAKE: PemandanganGempa,
};

const GRADASI_ALUR = "bg-linear-to-r from-[#2563A6] via-[#F5B82E] to-[#DC3F3F]";

/* ------------------------------------------------------------------ */
/*  Slider alur eskalasi (satu slide per jenis bencana)                */
/* ------------------------------------------------------------------ */

function Langkah({ ilustrasi, children, title }: { ilustrasi: ReactNode; children: ReactNode; title?: string }) {
  return (
    <li className="relative z-10 flex items-center gap-4 sm:flex-col sm:gap-3 sm:text-center" title={title}>
      <span className="grid size-[72px] shrink-0 place-items-center rounded-2xl border border-[#E2E8F0] bg-white">{ilustrasi}</span>
      <span className="whitespace-nowrap text-[16px] font-semibold text-[#17365D]">{children}</span>
    </li>
  );
}

function SlideBencana({ hazard, tau }: { hazard: Hazard; tau: number }) {
  const v = HAZARD_VISUAL[hazard];
  const Adegan = ADEGAN[hazard];
  const ingat = Math.round(tau * REMINDER_AT.lainnya);
  const ingatTinggi = Math.round(tau * REMINDER_AT.tinggi);

  return (
    <div className="grid gap-5 md:grid-cols-[260px_1fr] md:items-center md:gap-8">
      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        <Adegan className="block h-auto w-full" />
      </div>

      <div>
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-[#E2E8F0] bg-white">
            <BrandIcon name={HAZARD_BRAND_ICON[hazard] ?? "gunungApi"} size={28} />
          </span>
          <h3 className="text-[24px] font-bold text-[#17365D]">{v.label}</h3>
        </div>

        <ol className="relative mt-6 flex flex-col gap-4 sm:grid sm:grid-cols-3 sm:gap-2">
          {/* garis gradasi penghubung: tegak di ponsel, mendatar di layar lebar */}
          <span aria-hidden className="absolute bottom-9 left-[33px] top-9 w-1.5 rounded-full bg-linear-to-b from-[#2563A6] via-[#F5B82E] to-[#DC3F3F] sm:hidden" />
          <span aria-hidden className={`absolute left-[16.67%] right-[16.67%] top-[33px] hidden h-1.5 rounded-full sm:block ${GRADASI_ALUR}`} />
          <Langkah ilustrasi={<IlustrasiLembar size={46} />}>Lembar dikirim</Langkah>
          <Langkah ilustrasi={<IlustrasiBel size={46} />} title={`Tingkat Tinggi: pengingat setelah ${formatMenit(ingatTinggi)}`}>
            Pengingat <span className="font-bold tabular-nums text-[#17365D]">{formatMenit(ingat)}</span>
          </Langkah>
          <Langkah ilustrasi={<IlustrasiSirene size={46} />}>
            Naik ke atasan <span className="font-bold tabular-nums text-[#17365D]">{formatMenit(tau)}</span>
          </Langkah>
        </ol>
      </div>
    </div>
  );
}

const tombolPanah =
  "grid size-11 shrink-0 place-items-center rounded-full border border-[#E2E8F0] bg-white text-[#17365D] transition-colors hover:border-[#2563A6] hover:text-[#2563A6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563A6]/40";

function AlurEskalasi({
  pilih,
  onPilih,
  umum,
  adaSimulasi,
  onUbah,
}: {
  pilih: Hazard;
  onPilih: (h: Hazard) => void;
  umum: (h: Hazard) => TauRow | undefined;
  adaSimulasi: boolean;
  onUbah: () => void;
}) {
  const reduce = useReducedMotion();
  const [arah, setArah] = useState<1 | -1>(1);
  const idx = HAZARD_LIST.indexOf(pilih);
  const n = HAZARD_LIST.length;
  const v = HAZARD_VISUAL[pilih];

  const keIndeks = (i: number, a: 1 | -1) => {
    setArah(a);
    onPilih(HAZARD_LIST[(i + n) % n]);
  };
  const geser = (a: 1 | -1) => keIndeks(idx + a, a);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      geser(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      geser(-1);
    }
  };
  const onDragEnd = (_: unknown, info: PanInfo) => {
    const dorong = info.offset.x + info.velocity.x * 0.2;
    if (dorong < -80) geser(1);
    else if (dorong > 80) geser(-1);
  };
  const jarak = reduce ? 0 : 64;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Alur eskalasi per jenis bencana"
      className="rounded-xl border border-[#E2E8F0] bg-linear-to-br from-[#EAF3FA] via-[#F7F9FC] to-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[20px] font-semibold text-[#17365D]">Bila belum diteruskan, lembar naik otomatis ke atasan</h2>
        {adaSimulasi && <ChipSimulasi />}
      </div>

      <div className="relative mt-6 md:px-16">
        <button type="button" onClick={() => geser(-1)} aria-label="Jenis bencana sebelumnya" className={`${tombolPanah} absolute left-0 top-1/2 hidden -translate-y-1/2 md:grid`}>
          <ChevronLeft className="size-5" />
        </button>

        <div className="overflow-hidden" role="tabpanel" id="slide-bencana" aria-live="polite">
          <AnimatePresence mode="wait" initial={false} custom={arah}>
            <motion.div
              key={pilih}
              custom={arah}
              variants={{
                masuk: (a: number) => ({ x: a * jarak, opacity: 0 }),
                tampil: { x: 0, opacity: 1 },
                keluar: (a: number) => ({ x: a * -jarak, opacity: 0 }),
              }}
              initial="masuk"
              animate="tampil"
              exit="keluar"
              transition={{ duration: reduce ? 0 : 0.22, ease: "easeOut" }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.25}
              onDragEnd={onDragEnd}
              className="cursor-grab select-none active:cursor-grabbing"
            >
              <SlideBencana hazard={pilih} tau={umum(pilih)?.tauMenit ?? 60} />
            </motion.div>
          </AnimatePresence>
        </div>

        <button type="button" onClick={() => geser(1)} aria-label="Jenis bencana berikutnya" className={`${tombolPanah} absolute right-0 top-1/2 hidden -translate-y-1/2 md:grid`}>
          <ChevronRight className="size-5" />
        </button>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
        <div className="flex w-full items-center justify-center gap-2 sm:w-auto sm:justify-start">
          <button type="button" onClick={() => geser(-1)} aria-label="Jenis bencana sebelumnya" className={`${tombolPanah} md:hidden`}>
            <ChevronLeft className="size-5" />
          </button>
          <div role="tablist" aria-label="Jenis bencana" onKeyDown={onKey} className="flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white p-1">
            {HAZARD_LIST.map((h, i) => {
              const hv = HAZARD_VISUAL[h];
              const Mini = ADEGAN[h];
              const on = h === pilih;
              return (
                <button
                  key={h}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-controls="slide-bencana"
                  aria-label={hv.label}
                  tabIndex={on ? 0 : -1}
                  onClick={() => i !== idx && keIndeks(i, i > idx ? 1 : -1)}
                  className={`group inline-flex h-11 items-center gap-2.5 rounded-lg p-1 text-[14px] font-semibold transition-colors sm:pr-3.5 ${
                    on ? "bg-[#17365D] text-white" : "text-[#334155] hover:bg-[#EAF3FA] hover:text-[#17365D]"
                  }`}
                >
                  <span
                    aria-hidden
                    className={`block h-9 w-13.5 shrink-0 overflow-hidden rounded-md transition ${
                      on ? "ring-2 ring-white/80" : "opacity-70 ring-1 ring-[#E2E8F0] saturate-50 group-hover:opacity-100 group-hover:saturate-100"
                    }`}
                  >
                    <Mini className="block h-full w-full" />
                  </span>
                  <span className="hidden sm:inline">{hv.label}</span>
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => geser(1)} aria-label="Jenis bencana berikutnya" className={`${tombolPanah} md:hidden`}>
            <ChevronRight className="size-5" />
          </button>
        </div>

        <button type="button" onClick={onUbah} className={`${btnPrimary} w-full sm:w-auto`}>
          <Pencil className="size-4" /> Ubah batas waktu {v.label.toLowerCase()}
        </button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Garis waktu (pratinjau di panel ubah)                              */
/* ------------------------------------------------------------------ */

function GarisWaktu({ tau }: { tau: number }) {
  const ingat = Math.round(tau * REMINDER_AT.lainnya);
  const titik = (left: string, ilustrasi: ReactNode, label: ReactNode) => (
    <div className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left }}>
      <span className="grid size-11 place-items-center rounded-full border border-[#E2E8F0] bg-white">{ilustrasi}</span>
      <span className="mt-1.5 whitespace-nowrap text-[14px] font-semibold tabular-nums text-[#17365D]">{label}</span>
    </div>
  );
  return (
    <div className="px-8">
      <div className="relative h-[76px]">
        <div className={`absolute inset-x-0 top-[19px] h-1.5 rounded-full ${GRADASI_ALUR}`} />
        {titik("0%", <IlustrasiLembar size={28} />, "0")}
        {titik(`${REMINDER_AT.lainnya * 100}%`, <IlustrasiBel size={28} getar={false} />, formatMenit(ingat))}
        {titik("100%", <IlustrasiSirene size={28} />, formatMenit(tau))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Panel ubah                                                         */
/* ------------------------------------------------------------------ */

function TauForm({
  ubah,
  kotaBebasUntuk,
  byCode,
  onClose,
  onSaved,
}: {
  ubah: Ubah;
  kotaBebasUntuk: (h: Hazard) => Area[];
  byCode: Map<string, Area>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [d, setD] = useState(ubah.draft);
  const { busy, err, run } = useBusy();
  const v = HAZARD_VISUAL[d.hazard];
  const kotaBebas = kotaBebasUntuk(d.hazard);

  const kotaOptions = useMemo<ComboboxOption[]>(
    () =>
      kotaBebas.map((a) => ({
        value: a.code,
        label: namaRapi(a.name),
        description: namaRapi(byCode.get(a.parentCode ?? "")?.name ?? ""),
        icon: <Lambang kode={a.code} nama={a.name} size={24} />,
      })),
    [kotaBebas, byCode]
  );

  const wilayahNama = d.kabCode ? namaPendek(byCode.get(d.kabCode)?.name ?? d.kabCode) : null;
  const valid = sah(d.tauMenit) && (ubah.jenis === "umum" || !!d.kabCode);
  const judul = ubah.jenis === "umum" ? `${v.label} di semua daerah` : ubah.jenis === "khusus" ? `${v.label} di ${wilayahNama}` : "Pengecualian daerah baru";

  const save = () =>
    run(async () => {
      const e = await sendJson("/api/admin/tau", "PUT", d);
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
          {ubah.jenis === "khusus" && d.kabCode ? (
            <Lambang kode={d.kabCode} nama={wilayahNama ?? ""} size={44} />
          ) : (
            <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-[#E2E8F0] bg-[#F7F9FC]">
              <BrandIcon name={HAZARD_BRAND_ICON[d.hazard] ?? "gunungApi"} size={28} />
            </span>
          )}
          <div className="min-w-0">
            <SheetTitle>{judul}</SheetTitle>
          </div>
        </div>
      </SheetHeader>

      <SheetBody className="space-y-6">
        {ubah.jenis === "baru" && (
          <>
            <div>
              <Label>Jenis bencana</Label>
              <Segmented<Hazard>
                ariaLabel="Jenis bencana"
                options={HAZARD_LIST.map((h) => {
                  const hv = HAZARD_VISUAL[h];
                  return {
                    value: h,
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <BrandIcon name={HAZARD_BRAND_ICON[h] ?? "gunungApi"} size={18} /> {hv.label}
                      </span>
                    ),
                  };
                })}
                value={d.hazard}
                onChange={(h) => setD({ ...d, hazard: h, kabCode: null })}
              />
            </div>
            <div>
              <Label htmlFor="tau-wilayah">Daerah</Label>
              <Combobox
                id="tau-wilayah"
                options={kotaOptions}
                value={d.kabCode ?? ""}
                onValueChange={(c) => setD({ ...d, kabCode: c || null })}
                placeholder="Pilih kabupaten/kota"
                searchPlaceholder="Cari nama daerah…"
              />
            </div>
          </>
        )}

        <div>
          <Label>Batas waktu</Label>
          <Segmented ariaLabel="Pilihan batas waktu" cols={3} options={PRESET.map((m) => ({ value: m, label: formatMenit(m) }))} value={d.tauMenit} onChange={(m) => setD({ ...d, tauMenit: m })} />
          <div className="mt-3 flex items-center gap-3">
            <label htmlFor="tau-menit" className="text-[14px] text-[#64748B]">
              Atau tulis sendiri
            </label>
            <div className="relative w-36">
              <input
                id="tau-menit"
                type="number"
                min={5}
                max={10080}
                className={`${inputCls} pr-16 tabular-nums`}
                value={d.tauMenit}
                onChange={(e) => setD({ ...d, tauMenit: Number(e.target.value) })}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[14px] text-[#64748B]">menit</span>
            </div>
            {!sah(d.tauMenit) && <span className="text-[13px] font-semibold text-[#DC3F3F]">5–10080 menit</span>}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] pb-1 pt-4">
          <p className="mb-2 px-4 text-[13px] font-semibold text-[#64748B]">Pratinjau</p>
          {sah(d.tauMenit) ? <GarisWaktu tau={d.tauMenit} /> : <p className="px-4 pb-3 text-[14px] text-[#64748B]">Isi batas waktu yang sah</p>}
        </div>

        <div>
          <Label>Ditetapkan atas arahan</Label>
          <Segmented<Arahan>
            ariaLabel="Ditetapkan atas arahan"
            options={[
              { value: "ESDM", label: "ESDM" },
              { value: "Pemda", label: "Pemda" },
            ]}
            value={d.atasArahan}
            onChange={(a) => setD({ ...d, atasArahan: a })}
          />
        </div>

        {err && <Galat>{err}</Galat>}
      </SheetBody>

      <SheetFooter>
        <button type="button" onClick={onClose} className={btnGhost}>
          Batal
        </button>
        <button type="button" disabled={busy || !valid} onClick={() => void save()} className={btnPrimary}>
          {busy ? "Menyimpan…" : "Simpan"}
        </button>
      </SheetFooter>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Pengecualian daerah                                                */
/* ------------------------------------------------------------------ */

function BarisPengecualian({ r, umumMenit, byCode, onUbah, onChanged }: { r: TauRow; umumMenit: number | null; byCode: Map<string, Area>; onUbah: () => void; onChanged: () => void }) {
  const [yakin, setYakin] = useState(false);
  const [delErr, setDelErr] = useState<string | null>(null);
  const kab = r.kabCode!;
  const nama = namaPendek(byCode.get(kab)?.name ?? kab);
  const v = HAZARD_VISUAL[r.hazard];
  const selisih = umumMenit == null ? 0 : umumMenit - r.tauMenit;

  const hapus = async () => {
    const e = await sendJson(`/api/admin/tau?hazard=${r.hazard}&kab=${kab}`, "DELETE");
    setDelErr(e);
    setYakin(false);
    if (!e) onChanged();
  };

  return (
    <div className="border-b border-[#E2E8F0] last:border-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
        <div className="flex min-w-0 basis-full items-center gap-3 sm:basis-0 sm:flex-1">
          <Lambang kode={kab} nama={nama} size={40} />
          <span className="truncate text-[16px] font-bold text-[#17365D]">{nama}</span>
          <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F7F9FC] px-3 text-[14px] font-medium text-[#334155]">
            <BrandIcon name={HAZARD_BRAND_ICON[r.hazard] ?? "gunungApi"} size={18} /> {v.label}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {umumMenit != null && (
            <span className="inline-flex items-center gap-2 text-[15px] tabular-nums text-[#64748B]" title="Aturan umum">
              <span className="line-through">{formatMenit(umumMenit)}</span>
              <ArrowRight className="size-4" />
            </span>
          )}
          <span className="text-[22px] font-bold tabular-nums text-[#17365D]">{formatMenit(r.tauMenit)}</span>
          {selisih !== 0 && (
            <Lencana nada={selisih > 0 ? "info" : "waspada"} ikon={selisih > 0 ? Zap : Hourglass}>
              Lebih {selisih > 0 ? "cepat" : "lambat"}
            </Lencana>
          )}
        </div>
        <div className="ml-auto flex items-center gap-1">
          {yakin ? (
            <>
              <button type="button" onClick={() => setYakin(false)} className="h-10 rounded-xl px-3 text-[14px] font-semibold text-[#334155] hover:bg-[#F7F9FC]">
                Batal
              </button>
              <button type="button" onClick={() => void hapus()} className="h-10 rounded-xl bg-[#DC3F3F] px-3 text-[14px] font-semibold text-white hover:bg-[#C53030]">
                Hapus
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={onUbah} aria-label={`Ubah pengecualian ${nama}`} className={iconBtn}>
                <Pencil className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setYakin(true)}
                aria-label={`Hapus pengecualian ${nama}`}
                className="grid size-10 place-items-center rounded-xl text-[#64748B] transition hover:bg-[#DC3F3F]/10 hover:text-[#DC3F3F]"
              >
                <Trash2 className="size-4" />
              </button>
            </>
          )}
        </div>
      </div>
      {delErr && (
        <div className="px-5 pb-3">
          <Galat>{delErr}</Galat>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Tab                                                                */
/* ------------------------------------------------------------------ */

export default function TauTab({ data, onChanged }: { data: AdminSettings; onChanged: () => void }) {
  const [pilih, setPilih] = useState<Hazard>("VOLCANO");
  const [ubah, setUbah] = useState<Ubah | null>(null);
  const [open, setOpen] = useState(false);
  const byCode = useMemo(() => new Map(data.areas.map((a) => [a.code, a])), [data.areas]);
  const kota = useMemo(() => data.areas.filter((a) => a.level === "city").sort((a, b) => namaRapi(a.name).localeCompare(namaRapi(b.name), "id")), [data.areas]);

  const umum = (h: Hazard) => data.tau.find((t) => t.hazard === h && t.kabCode === null);
  const khusus = data.tau
    .filter((t) => t.kabCode !== null)
    .sort((a, b) => namaPendek(byCode.get(a.kabCode!)?.name ?? "").localeCompare(namaPendek(byCode.get(b.kabCode!)?.name ?? ""), "id"));
  const adaSimulasi = data.tau.some((t) => t.isSimulation);
  const kotaBebasUntuk = (h: Hazard) => kota.filter((k) => !data.tau.some((t) => t.hazard === h && t.kabCode === k.code));

  const bukaUbah = (jenis: Ubah["jenis"], draft: Draft) => {
    setUbah((u) => ({ jenis, draft, key: (u?.key ?? 0) + 1 }));
    setOpen(true);
  };
  const rowPilih = umum(pilih);

  return (
    <div className="space-y-5">
      <AlurEskalasi
        pilih={pilih}
        onPilih={setPilih}
        umum={umum}
        adaSimulasi={adaSimulasi}
        onUbah={() => bukaUbah("umum", { hazard: pilih, kabCode: null, tauMenit: rowPilih?.tauMenit ?? 60, atasArahan: (rowPilih?.atasArahan as Arahan) ?? "ESDM" })}
      />

      <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
          <div className="min-w-0">
            <h3 className="text-[17px] font-bold text-[#17365D]">Pengecualian daerah</h3>
            <p className="mt-0.5 text-[14px] text-[#64748B]">Kabupaten/kota dengan batas waktu sendiri, menggantikan aturan umum di atas</p>
          </div>
          <button type="button" onClick={() => bukaUbah("baru", { hazard: pilih, kabCode: null, tauMenit: 30, atasArahan: "Pemda" })} className={`${btnOutline} h-10 px-3 text-[14px]`}>
            <Plus className="size-4" /> Tambah
          </button>
        </div>
        {khusus.length === 0 ? (
          <p className="px-5 py-8 text-center text-[14px] text-[#64748B]">Belum ada, semua daerah memakai aturan umum di atas</p>
        ) : (
          khusus.map((r) => (
            <BarisPengecualian
              key={r.id}
              r={r}
              umumMenit={umum(r.hazard)?.tauMenit ?? null}
              byCode={byCode}
              onUbah={() => bukaUbah("khusus", { hazard: r.hazard, kabCode: r.kabCode, tauMenit: r.tauMenit, atasArahan: r.atasArahan as Arahan })}
              onChanged={onChanged}
            />
          ))
        )}
      </section>

      <Sheet open={open} onOpenChange={setOpen}>
        {ubah && <TauForm key={ubah.key} ubah={ubah} kotaBebasUntuk={kotaBebasUntuk} byCode={byCode} onClose={() => setOpen(false)} onSaved={onChanged} />}
      </Sheet>
    </div>
  );
}
