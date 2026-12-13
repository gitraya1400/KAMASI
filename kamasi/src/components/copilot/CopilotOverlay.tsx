"use client";

import { Fragment, useEffect, useState, type CSSProperties } from "react";
import {
  ArrowDown,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileText,
  Inbox,
  Landmark,
  Loader2,
  Mountain,
  Pause,
  Play,
  Siren,
  X,
} from "lucide-react";
import type { OpsRole } from "@/components/auth/AuthContext";
import { Maskot } from "@/components/ui/Maskot";
import { ROLE_VISUAL } from "@/components/ui/roles";
import { useCopilot } from "@/components/copilot/CopilotContext";
import {
  BAB_DEMO,
  KALIMAT_PENUTUP,
  KOLOM_PENUTUP,
  MASALAH_DEMO,
  babDariLangkah,
  type ButirSorotan,
  type FaseInterlude,
  type VisualKalimat,
} from "@/lib/copilot/interlude";
import type { CopilotTourStep } from "@/lib/copilot/types";

/* Warna peran mengikuti DESIGN.md (ESDM navy, Pemda biru, Relawan teal, Admin netral) */
const WARNA_PERAN: Record<OpsRole, string> = {
  esdm: "#17365D",
  pemda: "#2563A6",
  relawan: "#168C8C",
  admin: "#64748B",
};

const GELAP = "rgba(11, 22, 40, 0.68)";

interface Kotak {
  top: number;
  left: number;
  width: number;
  height: number;
}

function useUkuranLayar() {
  const [ukuran, setUkuran] = useState({ w: 1280, h: 800 });
  useEffect(() => {
    const ukur = () => setUkuran({ w: window.innerWidth, h: window.innerHeight });
    const t = setTimeout(ukur, 0);
    window.addEventListener("resize", ukur);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", ukur);
    };
  }, []);
  return ukuran;
}

/** Posisi elemen-elemen target di layar, diukur ulang berkala karena halaman memuat data secara bertahap */
function useKotakTarget(kunci: string, gulirKeTarget: boolean): (Kotak | null)[] {
  const [kotak, setKotak] = useState<(Kotak | null)[]>([]);

  useEffect(() => {
    const daftar = kunci ? kunci.split("|") : [];
    let sudahGulir = !gulirKeTarget;

    const ukur = () => {
      const hasil = daftar.map((sel) => {
        const el = sel ? document.querySelector<HTMLElement>(sel) : null;
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return null;
        return { top: r.top, left: r.left, width: r.width, height: r.height };
      });

      if (!sudahGulir) {
        const pertama = daftar.map((sel) => (sel ? document.querySelector<HTMLElement>(sel) : null)).find(Boolean);
        if (pertama) {
          sudahGulir = true;
          const r = pertama.getBoundingClientRect();
          if (r.top < 110 || r.top > window.innerHeight - 180) {
            pertama.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }
      }

      setKotak((lama) => {
        const sama =
          lama.length === hasil.length &&
          lama.every((a, i) => {
            const b = hasil[i];
            if (!a || !b) return a === b;
            return (
              Math.abs(a.top - b.top) < 1 &&
              Math.abs(a.left - b.left) < 1 &&
              Math.abs(a.width - b.width) < 1 &&
              Math.abs(a.height - b.height) < 1
            );
          });
        return sama ? lama : hasil;
      });
    };

    const t = setTimeout(ukur, 0);
    const iv = setInterval(ukur, 400);
    window.addEventListener("resize", ukur);
    window.addEventListener("scroll", ukur, true);
    return () => {
      clearTimeout(t);
      clearInterval(iv);
      window.removeEventListener("resize", ukur);
      window.removeEventListener("scroll", ukur, true);
    };
  }, [kunci, gulirKeTarget]);

  return kotak;
}

/** Teks dengan **tebal** sederhana */
function TeksTebal({ teks }: { teks: string }) {
  const bagian = teks.split("**");
  return (
    <>
      {bagian.map((b, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-bold text-[#17365D]">
            {b}
          </strong>
        ) : (
          <Fragment key={i}>{b}</Fragment>
        )
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Banner atas: status demo, stepper peran, jeda, keluar               */
/* ------------------------------------------------------------------ */

function StepperPeran({ babAktif, semuaSelesai }: { babAktif: number; semuaSelesai: boolean }) {
  return (
    <ol className="flex items-center" aria-label="Urutan peran di demo">
      {BAB_DEMO.map((bab, i) => {
        const selesai = semuaSelesai || i < babAktif;
        const aktif = !semuaSelesai && i === babAktif;
        return (
          <li key={i} className="flex items-center">
            {i > 0 && (
              <span
                aria-hidden="true"
                className={`h-[2px] w-3 sm:w-6 lg:w-9 ${selesai || aktif ? "bg-[#93C5FD]" : "bg-white/25"}`}
              />
            )}
            <span className="flex items-center gap-1.5 px-1">
              <span
                className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                  selesai
                    ? "bg-[#93C5FD] text-[#17365D]"
                    : aktif
                      ? "bg-white text-[#17365D] ring-4 ring-white/25"
                      : "border border-white/40 text-white/70"
                }`}
              >
                {selesai ? <Check className="h-3 w-3 stroke-[3]" /> : i + 1}
              </span>
              <span
                className={`text-[11.5px] ${aktif ? "font-bold text-white" : "font-medium text-white/70"} ${
                  aktif ? "inline" : "hidden md:inline"
                }`}
              >
                {ROLE_VISUAL[bab.peran].label}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function BannerDemo({
  babAktif,
  penutup,
  berjalan,
  durasiMs,
  animKey,
}: {
  babAktif: number;
  penutup: boolean;
  berjalan: boolean;
  durasiMs: number | null;
  animKey: string;
}) {
  const { autoPlay, busy, toggleAutoPlay, stopTour } = useCopilot();

  return (
    <div className="fixed inset-x-0 top-0 z-[100] h-[44px] bg-[#17365D] text-white no-print">
      <div className="mx-auto flex h-full max-w-[1380px] items-center justify-between gap-2 px-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
            {autoPlay && !penutup && <span className="absolute inset-0 animate-ping rounded-full bg-[#F59E0B]/70" />}
            <span className="relative h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
          </span>
          <span className="truncate text-[12.5px] font-bold">Auto-Demo</span>
        </div>

        <StepperPeran babAktif={babAktif} semuaSelesai={penutup} />

        <div className="flex shrink-0 items-center gap-1.5">
          {!penutup && (
            <button
              type="button"
              onClick={toggleAutoPlay}
              title={autoPlay ? "Jeda auto-demo (Spasi)" : "Lanjutkan auto-demo (Spasi)"}
              className={`inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11.5px] font-bold transition ${
                autoPlay ? "bg-white/12 text-white hover:bg-white/20" : "bg-[#F59E0B] text-[#17365D] hover:bg-[#FBBF24]"
              }`}
            >
              {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{autoPlay ? "Jeda" : "Lanjutkan"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void stopTour()}
            disabled={busy}
            title="Keluar dan hapus cache demo"
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/25 px-2.5 text-[11.5px] font-bold text-white transition hover:border-[#DC3F3F] hover:bg-[#DC3F3F] disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </div>

      {/* Bilah waktu adegan: terisi sampai auto-demo lanjut sendiri */}
      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/10" aria-hidden="true">
        {berjalan && durasiMs !== null && (
          <div
            key={animKey}
            className="copilot-isi h-full bg-[#93C5FD]"
            style={{ animationDuration: `${durasiMs}ms` }}
          />
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bagian interlude                                                    */
/* ------------------------------------------------------------------ */

function LapisanGelap({ lubang }: { lubang: Kotak[] }) {
  const pad = 6;
  return (
    <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <mask id="copilot-lubang">
          <rect width="100%" height="100%" fill="white" />
          {lubang.map((k, i) => (
            <rect
              key={i}
              x={k.left - pad}
              y={k.top - pad}
              width={k.width + pad * 2}
              height={k.height + pad * 2}
              rx={12}
              fill="black"
            />
          ))}
        </mask>
      </defs>
      <rect width="100%" height="100%" fill={GELAP} mask="url(#copilot-lubang)" />
    </svg>
  );
}

function ChipMasalah({ aktif }: { aktif: number }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {MASALAH_DEMO.map((m, i) => {
        const selesai = i < aktif;
        const sekarang = i === aktif;
        return (
          <span
            key={m.label}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold ${
              selesai
                ? "bg-[#168C8C] text-white"
                : sekarang
                  ? "bg-[#2563A6] text-white ring-4 ring-[#2563A6]/30"
                  : "border border-white/45 text-white/85"
            }`}
          >
            {selesai && <Check className="h-3.5 w-3.5 stroke-[3]" />}
            {m.label}
          </span>
        );
      })}
    </div>
  );
}

function TombolLanjut({
  label = "Lanjut",
  berjalan,
  durasiMs,
  animKey,
  onClick,
}: {
  label?: string;
  berjalan: boolean;
  durasiMs: number | null;
  animKey: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative inline-flex h-11 min-w-[132px] items-center justify-center gap-2 overflow-hidden rounded-xl bg-[#17365D] px-6 text-[14px] font-bold text-white ring-2 ring-white/70 transition hover:bg-[#1E4575]"
    >
      {berjalan && durasiMs !== null && (
        <span
          key={animKey}
          aria-hidden="true"
          className="copilot-isi absolute inset-y-0 left-0 w-full bg-white/15"
          style={{ animationDuration: `${durasiMs}ms` }}
        />
      )}
      <span className="relative">{label}</span>
      <ArrowRight className="relative h-4 w-4" />
    </button>
  );
}

function MaskotBicara({
  peran,
  sisi,
  teks,
  diam,
  tinggi,
  onLanjut,
}: {
  peran: OpsRole;
  sisi: "kiri" | "kanan";
  teks?: string;
  diam?: boolean;
  tinggi: number;
  onLanjut?: () => void;
}) {
  const label = ROLE_VISUAL[peran].label;
  return (
    <div
      className={`absolute bottom-5 flex items-end gap-3 sm:bottom-6 ${
        sisi === "kiri" ? "left-3 flex-row sm:left-8" : "right-3 flex-row-reverse sm:right-8"
      }`}
    >
      <div className={`flex shrink-0 flex-col items-center ${diam ? "opacity-60" : "copilot-muncul"}`}>
        <span
          className={`mb-1.5 rounded-full px-3 py-1 text-[12px] font-bold ${
            diam ? "bg-white/80 text-[#64748B]" : "bg-white text-[#17365D]"
          }`}
        >
          {label}
        </span>
        <Maskot nama={peran} tinggi={tinggi} />
      </div>

      {!diam && teks && (
        <div
          key={teks}
          className="copilot-muncul relative w-[min(420px,calc(100vw-150px))] rounded-2xl bg-white px-5 pb-3 pt-4"
          style={{ marginBottom: Math.round(tinggi * 0.42) }}
        >
          <span
            aria-hidden="true"
            className={`absolute bottom-6 h-4 w-4 rotate-45 bg-white ${sisi === "kiri" ? "-left-1.5" : "-right-1.5"}`}
          />
          <p className="relative text-[14.5px] leading-relaxed text-[#1E293B] sm:text-[15.5px]">{teks}</p>
          <div className="relative mt-2 flex justify-end">
            <button
              type="button"
              onClick={onLanjut}
              aria-label="Lanjut"
              title="Lanjut (panah kanan)"
              className="grid h-8 w-8 place-items-center rounded-full bg-[#EAF3FA] text-[#17365D] transition hover:bg-[#D6E8F7]"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

type SisiLabel = "kiri" | "kanan" | "atas" | "bawah" | "dalam";

/** Label bernomor di samping elemen yang disorot, digeser bila bertumpuk */
function LabelSorotan({
  butir,
  kotak,
  lebarLayar,
  tinggiLayar,
}: {
  butir: ButirSorotan[];
  kotak: (Kotak | null)[];
  lebarLayar: number;
  tinggiLayar: number;
}) {
  const LEBAR_LABEL = 300;
  const terpakai: { sisi: SisiLabel; top: number }[] = [];

  return (
    <>
      {butir.map((b, i) => {
        const k = kotak[i];
        if (!k) return null;
        const pad = 6;

        // Bila elemen berada di dalam elemen sorotan lain (misalnya tombol di dalam panel), label diletakkan di luar wadahnya
        const wadah = kotak.filter(
          (o): o is Kotak =>
            !!o &&
            o !== k &&
            o.left <= k.left + 1 &&
            o.top <= k.top + 1 &&
            o.left + o.width >= k.left + k.width - 1 &&
            o.top + o.height >= k.top + k.height - 1
        );
        const batasKiri = Math.min(k.left, ...wadah.map((o) => o.left));
        const batasKanan = Math.max(k.left + k.width, ...wadah.map((o) => o.left + o.width));

        const muat: Record<Exclude<SisiLabel, "dalam">, boolean> = {
          kiri: batasKiri - pad >= LEBAR_LABEL + 28,
          kanan: lebarLayar - (batasKanan + pad) >= LEBAR_LABEL + 28,
          atas: k.top - pad - 44 >= 104,
          bawah: k.top + k.height + pad + 44 <= tinggiLayar - 84,
        };
        let sisi: SisiLabel = "dalam";
        if (b.sisi && muat[b.sisi]) sisi = b.sisi;
        else if (muat.kiri) sisi = "kiri";
        else if (muat.kanan) sisi = "kanan";
        else if (muat.atas) sisi = "atas";
        else if (muat.bawah) sisi = "bawah";

        let top =
          sisi === "dalam"
            ? k.top + 10
            : sisi === "atas"
              ? k.top - pad - 42
              : sisi === "bawah"
                ? k.top + k.height + pad + 10
                : k.top + Math.min(k.height / 2, 30) - 17;
        for (const u of terpakai) {
          if (u.sisi === sisi && Math.abs(u.top - top) < 44) top = sisi === "atas" ? u.top - 46 : u.top + 46;
        }
        terpakai.push({ sisi, top });
        const kiriDatar = Math.min(Math.max(8, k.left), lebarLayar - LEBAR_LABEL - 8);

        const nomor = (
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#2563A6] text-[12px] font-bold text-white ring-2 ring-white">
            {i + 1}
          </span>
        );
        const pil = (
          <span className="rounded-full bg-white px-3.5 py-1.5 text-[13px] font-semibold leading-snug text-[#17365D]">
            {b.label}
          </span>
        );

        const style: CSSProperties =
          sisi === "kiri"
            ? { top, right: lebarLayar - (batasKiri - pad) + 12, maxWidth: LEBAR_LABEL }
            : sisi === "kanan"
              ? { top, left: batasKanan + pad + 12, maxWidth: LEBAR_LABEL }
              : sisi === "atas" || sisi === "bawah"
                ? { top, left: kiriDatar, maxWidth: LEBAR_LABEL + 60 }
                : { top, left: Math.max(8, k.left + 10), maxWidth: Math.min(LEBAR_LABEL, Math.max(180, k.width - 20)) };

        return (
          <Fragment key={b.label}>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute rounded-xl border-2 border-white ring-4 ring-[#93C5FD]/45"
              style={{ top: k.top - pad, left: k.left - pad, width: k.width + pad * 2, height: k.height + pad * 2 }}
            />
            <div
              className="copilot-muncul absolute flex items-center gap-1.5"
              style={{ ...style, animationDelay: `${i * 260}ms` }}
            >
              {sisi === "kiri" ? (
                <>
                  {pil}
                  {nomor}
                </>
              ) : (
                <>
                  {nomor}
                  {pil}
                </>
              )}
            </div>
          </Fragment>
        );
      })}
    </>
  );
}

function TahapIkon({ ikon: Ikon, label, kode }: { ikon: typeof FileText; label: string; kode: string }) {
  return (
    <div className="flex w-[78px] flex-col items-center text-center sm:w-[96px]">
      <span className="grid h-10 w-10 place-items-center rounded-full bg-[#17365D] text-white">
        <Ikon className="h-[18px] w-[18px]" />
      </span>
      <span className="mt-1.5 text-[11px] font-bold text-[#2563A6]">{kode}</span>
      <span className="text-[12px] font-semibold leading-tight text-[#17365D]">{label}</span>
    </div>
  );
}

function VisualKartu({ visual }: { visual: VisualKalimat }) {
  const { completedStepIds, auditCount } = useCopilot();

  if (visual === "alur-waktu") {
    const tahap = [
      { ikon: FileText, label: "Terbit", kode: "T0" },
      { ikon: Inbox, label: "Diterima", kode: "T1" },
      { ikon: ClipboardCheck, label: "Ditindaklanjuti", kode: "T2" },
      { ikon: CheckCircle2, label: "Selesai", kode: "T3" },
    ];
    return (
      <div className="flex items-start justify-center">
        {tahap.map((t, i) => (
          <Fragment key={t.kode}>
            {i > 0 && <span aria-hidden="true" className="mt-5 h-[2px] w-4 bg-[#93C5FD] sm:w-8" />}
            <TahapIkon {...t} />
          </Fragment>
        ))}
      </div>
    );
  }

  if (visual === "eskalasi") {
    return (
      <div className="px-2 pb-1 pt-2">
        <div className="relative h-2.5 rounded-full bg-gradient-to-r from-[#93C5FD] via-[#E99A27] to-[#DC3F3F]">
          <span className="absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-[3px] border-white bg-[#17365D]" />
          <span className="absolute left-1/2 top-1/2 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-white bg-[#E99A27] text-white">
            <Bell className="h-3.5 w-3.5" />
          </span>
          <span className="absolute right-0 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full border-[3px] border-white bg-[#DC3F3F] text-white">
            <Siren className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="mt-4 grid grid-cols-3 text-[12px] font-semibold text-[#17365D]">
          <span>Lembar terkirim</span>
          <span className="text-center">Pengingat di setengah batas</span>
          <span className="text-right">Naik ke atasan</span>
        </div>
      </div>
    );
  }

  if (visual === "dua-jalur") {
    const jalur = [
      { ikon: Mountain, judul: "Teknis", peran: "esdm" as OpsRole },
      { ikon: Landmark, judul: "Kebutuhan", peran: "pemda" as OpsRole },
    ];
    return (
      <div className="flex items-center justify-center gap-3 sm:gap-5">
        <div className="flex flex-col items-center">
          <Maskot nama="relawan" tinggi={54} />
          <span className="mt-1 text-[12px] font-bold text-[#17365D]">Laporan relawan</span>
        </div>
        <ArrowRight className="h-5 w-5 shrink-0 text-[#93C5FD]" />
        <div className="flex flex-col gap-2">
          {jalur.map((j) => (
            <div
              key={j.judul}
              className="flex items-center gap-2.5 rounded-xl border bg-white px-3 py-2"
              style={{ borderColor: WARNA_PERAN[j.peran] + "40" }}
            >
              <span
                className="grid h-8 w-8 place-items-center rounded-lg text-white"
                style={{ backgroundColor: WARNA_PERAN[j.peran] }}
              >
                <j.ikon className="h-4 w-4" />
              </span>
              <span className="leading-tight">
                <span className="block text-[13px] font-bold text-[#17365D]">{j.judul}</span>
                <span className="block text-[11.5px] text-[#64748B]">oleh {ROLE_VISUAL[j.peran].label}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (visual === "rekam-tahap") {
    const tahap = [
      { label: "Lembar terbit", selesai: completedStepIds.includes("step-1-esdm-alert") },
      { label: "Diterima", selesai: completedStepIds.includes("step-3-pemda-konfirmasi") },
      { label: "Ditindaklanjuti", selesai: completedStepIds.includes("step-3-pemda-konfirmasi") },
      { label: "Laporan masuk", selesai: completedStepIds.includes("step-7-relawan-lapor") },
      { label: "Terverifikasi", selesai: completedStepIds.includes("step-8-esdm-verifikasi") },
    ];
    return (
      <div className="flex flex-wrap items-center justify-center gap-y-2">
        {tahap.map((t, i) => (
          <Fragment key={t.label}>
            {i > 0 && (
              <span aria-hidden="true" className={`h-[2px] w-3 sm:w-5 ${t.selesai ? "bg-[#168C8C]" : "bg-[#CBD5E1]"}`} />
            )}
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold ${
                t.selesai
                  ? "bg-[#168C8C] text-white"
                  : "border border-dashed border-[#94A3B8] bg-white text-[#64748B]"
              }`}
            >
              {t.selesai ? <Check className="h-3 w-3 stroke-[3]" /> : <Clock3 className="h-3 w-3" />}
              {t.label}
            </span>
          </Fragment>
        ))}
      </div>
    );
  }

  // jejak-audit
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-3">
      <div className="text-[30px] font-bold leading-none tabular-nums text-[#17365D]">{auditCount}</div>
      <div className="mt-1 text-[12.5px] font-medium text-[#64748B]">aksi tercatat di demo ini</div>
    </div>
  );
}

function AdeganInterlude({
  babIdx,
  faseIdx,
  fase,
  berjalan,
  animKey,
}: {
  babIdx: number;
  faseIdx: number;
  fase: FaseInterlude;
  berjalan: boolean;
  animKey: string;
}) {
  const { durasiMs, lanjutkan } = useCopilot();
  const { w, h } = useUkuranLayar();
  const bab = BAB_DEMO[babIdx];

  const selectors = fase.jenis === "sorotan" ? fase.butir.map((b) => b.selector).join("|") : "";
  const kotak = useKotakTarget(selectors, fase.jenis === "sorotan");
  const lubang = fase.jenis === "sorotan" ? kotak.filter((k): k is Kotak => k !== null) : [];
  const tinggiMaskot = w < 640 ? 112 : 172;

  return (
    <div
      key={`bab-${babIdx}`}
      className="copilot-pudar fixed inset-0 z-[96] no-print"
      role="dialog"
      aria-modal="true"
      aria-label={`Pengantar peran ${ROLE_VISUAL[bab.peran].label}`}
    >
      <LapisanGelap lubang={lubang} />

      {fase.jenis === "sorotan" && <LabelSorotan butir={fase.butir} kotak={kotak} lebarLayar={w} tinggiLayar={h} />}

      {/* Tombol Lanjut tahap Sorotan di bawah tengah agar tidak menimpa label di bagian atas */}
      {fase.jenis === "sorotan" && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2">
          <TombolLanjut berjalan={berjalan} durasiMs={durasiMs} animKey={animKey} onClick={() => void lanjutkan()} />
        </div>
      )}

      {(fase.jenis === "sorotan" || fase.jenis === "kalimat") && (
        <div className="pointer-events-none absolute inset-x-0 top-[58px] flex flex-col items-center gap-4 px-4">
          <div className="pointer-events-auto">
            <ChipMasalah aktif={bab.masalah} />
          </div>

          {fase.jenis === "kalimat" && (
            <div key={`kalimat-${faseIdx}`} className="copilot-muncul pointer-events-auto flex w-full max-w-[660px] flex-col items-center gap-5">
              <div className="w-full rounded-2xl bg-white px-5 py-5 sm:px-7">
                <p className="text-center text-[15px] leading-relaxed text-[#334155] sm:text-[16.5px]">
                  <TeksTebal teks={fase.teks} />
                </p>
                <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-4">
                  <VisualKartu visual={fase.visual} />
                </div>
              </div>
              <TombolLanjut berjalan={berjalan} durasiMs={durasiMs} animKey={animKey} onClick={() => void lanjutkan()} />
            </div>
          )}
        </div>
      )}

      {fase.jenis === "bicara" && (
        <>
          {fase.pendamping && (
            <MaskotBicara
              peran={fase.pendamping}
              sisi={fase.sisi === "kiri" ? "kanan" : "kiri"}
              diam
              tinggi={tinggiMaskot}
            />
          )}
          <MaskotBicara
            key={`${babIdx}-${faseIdx}`}
            peran={fase.peran}
            sisi={fase.sisi}
            teks={fase.teks}
            tinggi={tinggiMaskot}
            onLanjut={() => void lanjutkan()}
          />
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Langkah aksi: petunjuk biru di dekat elemen target                  */
/* ------------------------------------------------------------------ */

function AdeganLangkah({ step, selesai }: { step: CopilotTourStep; selesai: boolean }) {
  const { actionBusy, busy, lanjutkan } = useCopilot();
  const { w, h } = useUkuranLayar();
  const [kotakDrawer, kotakTarget] = useKotakTarget(`[data-tour="active-drawer"]|${step.targetSelector ?? ""}`, true);
  const k = (selesai ? kotakDrawer : null) ?? kotakTarget ?? null;

  const LEBAR = 300;
  const TINGGI = 128;
  const pad = 6;
  let pos: CSSProperties | null = null;
  let panah: "kiri" | "kanan" | "atas" | "bawah" | null = null;

  if (k) {
    const tengahY = Math.min(Math.max(k.top + Math.min(k.height / 2, 60) - TINGGI / 2, 56), h - TINGGI - 12);
    if (k.left - pad >= LEBAR + 24) {
      pos = { top: tengahY, left: k.left - pad - LEBAR - 16 };
      panah = "kanan";
    } else if (w - (k.left + k.width + pad) >= LEBAR + 24) {
      pos = { top: tengahY, left: k.left + k.width + pad + 16 };
      panah = "kiri";
    } else if (h - (k.top + k.height + pad) >= TINGGI + 24) {
      pos = { top: k.top + k.height + pad + 14, left: Math.min(Math.max(12, k.left), w - LEBAR - 12) };
      panah = "atas";
    } else if (k.top - pad >= TINGGI + 70) {
      pos = { top: k.top - pad - TINGGI - 14, left: Math.min(Math.max(12, k.left), w - LEBAR - 12) };
      panah = "bawah";
    } else {
      pos = { top: Math.max(56, k.top + 12), left: Math.min(Math.max(12, k.left + 12), w - LEBAR - 12) };
    }
  }

  const warna = selesai ? "#168C8C" : "#2563A6";
  const kartu = (
    <div
      key={`${step.id}-${selesai ? "1" : "0"}`}
      className="copilot-muncul relative rounded-xl px-3.5 py-3 text-white"
      style={{ backgroundColor: warna, width: LEBAR, maxWidth: "calc(100vw - 24px)" }}
    >
      {panah && (
        <span
          aria-hidden="true"
          className={`absolute h-3 w-3 rotate-45 ${
            panah === "kanan"
              ? "-right-1.5 top-8"
              : panah === "kiri"
                ? "-left-1.5 top-8"
                : panah === "atas"
                  ? "-top-1.5 left-8"
                  : "-bottom-1.5 left-8"
          }`}
          style={{ backgroundColor: warna }}
        />
      )}
      <div className="relative space-y-2">
        {selesai ? (
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="text-[13px] font-semibold leading-snug">{step.actionDoneLabel}</span>
          </div>
        ) : (
          step.petunjuk.map((p, i) => (
            <div key={p} className="flex items-start gap-2">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white text-[11px] font-bold text-[#2563A6]">
                {i + 1}
              </span>
              <span className="text-[13px] font-semibold leading-snug">{p}</span>
            </div>
          ))
        )}
      </div>
      <div className="relative mt-2.5 flex items-center justify-between gap-2 border-t border-white/20 pt-2">
        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-white/85">
          {actionBusy || busy ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
          {actionBusy ? "Menjalankan" : selesai ? "Berhasil" : ROLE_VISUAL[step.role].label}
        </span>
        <button
          type="button"
          onClick={() => void lanjutkan()}
          disabled={actionBusy || busy}
          aria-label="Lanjut"
          title="Lanjut (panah kanan)"
          className="grid h-7 w-7 place-items-center rounded-full bg-white/20 text-white transition hover:bg-white/30 disabled:opacity-50"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-[97] no-print">
      {k && (
        <div
          aria-hidden="true"
          className={`absolute rounded-xl border-2 ${selesai ? "border-[#168C8C]" : "copilot-denyut border-[#2563A6]"}`}
          style={{ top: k.top - pad, left: k.left - pad, width: k.width + pad * 2, height: k.height + pad * 2 }}
        />
      )}
      <div
        className="pointer-events-auto absolute"
        style={pos ?? { bottom: 20, left: "50%", transform: "translateX(-50%)" }}
      >
        {kartu}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Penutup: Pemetaan Masalah & Solusi                                  */
/* ------------------------------------------------------------------ */

function AdeganPenutup() {
  const { auditCount, completedStepIds, stopTour, busy } = useCopilot();
  const { w } = useUkuranLayar();

  const tahap = [
    { label: "Lembar terbit", selesai: completedStepIds.includes("step-1-esdm-alert") },
    { label: "Diterima Pemda", selesai: completedStepIds.includes("step-3-pemda-konfirmasi") },
    { label: "Relawan bertugas", selesai: completedStepIds.includes("step-6-relawan-aksi") },
    { label: "Laporan terverifikasi", selesai: completedStepIds.includes("step-8-esdm-verifikasi") },
  ];

  const tombolSelesai = (
    <button
      type="button"
      onClick={() => void stopTour()}
      disabled={busy}
      className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#17365D] px-5 text-[13.5px] font-bold text-white transition hover:bg-[#1E4575] disabled:opacity-60"
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
      Selesai dan kembali
    </button>
  );

  return (
    <div className="copilot-pudar fixed inset-0 z-[96] no-print" role="dialog" aria-modal="true" aria-label="Pemetaan Masalah dan Solusi">
      <div className="absolute inset-0" style={{ backgroundColor: GELAP }} />

      <div className="absolute inset-x-0 bottom-0 top-[56px] overflow-y-auto px-3 pb-6 pt-2 sm:px-6">
        <div className="copilot-muncul mx-auto w-full max-w-[1120px] rounded-2xl bg-white p-4 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#EAF3FA] text-[#17365D]">
              <ClipboardCheck className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[12px] font-semibold text-[#64748B]">Kesimpulan</div>
              <h2 className="text-[20px] font-bold leading-tight text-[#17365D] sm:text-[22px]">Pemetaan Masalah &amp; Solusi</h2>
            </div>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_1fr_1fr_270px]">
            {KOLOM_PENUTUP.map((kol, i) => (
              <div key={kol.judul} className="flex flex-col">
                <div
                  className="flex h-11 items-center bg-[#17365D] pl-4 pr-6 text-[13.5px] font-bold text-white"
                  style={{ clipPath: "polygon(0 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 0 100%)" }}
                >
                  {kol.judul}
                </div>
                <div className="mt-3 flex items-start gap-2">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#2563A6] text-[12px] font-bold text-white">
                    {i + 1}
                  </span>
                  <span className="text-[13.5px] font-semibold leading-snug text-[#17365D] underline decoration-[#93C5FD] decoration-2 underline-offset-4">
                    {kol.masalah}
                  </span>
                </div>
                <ArrowDown className="my-2 ml-1 h-4 w-4 text-[#94A3B8]" />
                <p className="flex-1 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-3 text-[13px] leading-relaxed text-[#334155]">
                  <TeksTebal teks={kol.solusi} />
                </p>
                <div className="mt-3 text-[11.5px] font-semibold text-[#64748B]">Dipakai oleh</div>
                <div className="mt-1 flex flex-wrap items-end gap-3">
                  {kol.peran.map((p) => (
                    <span key={p} className="flex items-end gap-1.5">
                      <Maskot nama={p} tinggi={34} />
                      <span className="pb-0.5 text-[12px] font-bold" style={{ color: WARNA_PERAN[p] }}>
                        {ROLE_VISUAL[p].label}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            ))}

            <div className="flex flex-col rounded-2xl bg-[#17365D] p-4 text-white">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-white/75">Hasil demo</span>
                <span className="rounded-full border border-white/30 px-2 py-0.5 text-[10.5px] font-bold">SIMULASI</span>
              </div>
              <div className="mt-2 text-[19px] font-bold leading-tight">Satu kejadian, empat peran</div>
              <div className="mt-3 rounded-xl bg-white/10 px-3 py-2">
                <div className="text-[26px] font-bold leading-none tabular-nums">{auditCount}</div>
                <div className="mt-1 text-[11px] text-white/75">aksi tercatat</div>
              </div>
              <ul className="mt-3 space-y-1.5">
                {tahap.map((t) => (
                  <li key={t.label} className="flex items-center gap-2 text-[12.5px] font-medium">
                    <span
                      className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${
                        t.selesai ? "bg-[#93C5FD] text-[#17365D]" : "border border-white/40 text-white/60"
                      }`}
                    >
                      {t.selesai ? <Check className="h-3 w-3 stroke-[3]" /> : <Clock3 className="h-3 w-3" />}
                    </span>
                    {t.label}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Maskot penutup di bawah kartu (ikut digulir) agar tidak menimpa isi kartu di layar pendek */}
        <div className="mx-auto mt-3 flex w-full max-w-[1120px] items-end gap-3">
          <div className="copilot-muncul flex shrink-0 flex-col items-center">
            <span className="mb-1.5 rounded-full bg-white px-3 py-1 text-[12px] font-bold text-[#17365D]">
              {ROLE_VISUAL.esdm.label}
            </span>
            <Maskot nama="esdm" tinggi={w < 640 ? 100 : 136} />
          </div>
          <div
            className="copilot-muncul relative w-[min(420px,calc(100vw-150px))] rounded-2xl bg-white px-5 pb-3.5 pt-4"
            style={{ marginBottom: w < 640 ? 34 : 46 }}
          >
            <span aria-hidden="true" className="absolute -left-1.5 bottom-6 h-4 w-4 rotate-45 bg-white" />
            <p className="relative text-[14.5px] leading-relaxed text-[#1E293B] sm:text-[15.5px]">{KALIMAT_PENUTUP}</p>
            <div className="relative mt-3 flex justify-end">{tombolSelesai}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

export default function CopilotOverlay() {
  const { active, adegan, adeganKey, stepIndex, currentStep, completedStepIds, autoPlay, busy, actionBusy, durasiMs, lanjutkan, toggleAutoPlay } =
    useCopilot();

  // Pintasan untuk presenter: panah kanan = lanjut, spasi = jeda/lanjutkan
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        void lanjutkan();
      } else if (e.key === " ") {
        e.preventDefault();
        toggleAutoPlay();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, lanjutkan, toggleAutoPlay]);

  if (!active) return null;

  const penutup = adegan.jenis === "penutup";
  const babIdx = adegan.jenis === "interlude" ? adegan.bab : babDariLangkah(stepIndex);
  const fase = adegan.jenis === "interlude" ? BAB_DEMO[adegan.bab]?.fase[adegan.fase] : undefined;
  const berjalan = autoPlay && !busy && !actionBusy && durasiMs !== null;
  const animKey = `${adeganKey}-${berjalan ? "jalan" : "henti"}`;
  const langkahSelesai = completedStepIds.includes(currentStep.id);

  return (
    <>
      {/* Pengganjal setinggi banner agar banner tidak menutupi Navbar dan konten */}
      <div className="h-[44px] shrink-0 no-print" aria-hidden="true" />

      <BannerDemo babAktif={babIdx} penutup={penutup} berjalan={berjalan} durasiMs={durasiMs} animKey={animKey} />

      {adegan.jenis === "interlude" && fase && (
        <AdeganInterlude babIdx={adegan.bab} faseIdx={adegan.fase} fase={fase} berjalan={berjalan} animKey={animKey} />
      )}

      {adegan.jenis === "langkah" && <AdeganLangkah step={currentStep} selesai={langkahSelesai} />}

      {penutup && <AdeganPenutup />}
    </>
  );
}
