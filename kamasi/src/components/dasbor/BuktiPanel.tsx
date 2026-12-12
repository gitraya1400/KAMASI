"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, BookCheck, ChevronDown, FileText, Loader2, ListChecks, MessageCircle, Mountain } from "lucide-react";
import { Chip, KpiTile } from "@/components/ui/bits";
import type { BuktiAturanB } from "@/lib/eval/bukti";
import type { HasilAturan } from "@/lib/eval/aturanB";
import UjiMundurPanel, { type UjiMundurView } from "@/components/dasbor/UjiMundurPanel";

const OK = "#15803D";
const WARN = "#B45309";
const BAD = "#B91C1C";

const SUMBER_LABEL: Record<string, string> = {
  VAR: "Laporan gunung api",
  GERAKAN_TANAH: "Gerakan tanah",
  GEMPA: "Kajian gempa",
  LEMBAR: "Lembar simulasi",
};

const ATURAN_IKON: Record<HasilAturan["kode"], typeof FileText> = {
  pemicu: FileText,
  angka: ListChecks,
  kewajiban: ListChecks,
  kartu: MessageCircle,
  lima_unsur: BookCheck,
  gunungapi: Mountain,
  tanpa_dasar: FileText,
};

function warna(lulus: number, total: number): string {
  if (total === 0) return "#71717A";
  if (lulus === total) return OK;
  return lulus / total >= 0.9 ? WARN : BAD;
}

function AturanCard({ a }: { a: HasilAturan }) {
  const [open, setOpen] = useState(false);
  const c = warna(a.lulus, a.total);
  const pct = a.total ? Math.round((a.lulus / a.total) * 100) : 0;
  const Icon = ATURAN_IKON[a.kode];
  return (
    <div className="rounded-2xl border border-[#E6E4DF] bg-white p-3">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: c + "1A", color: c }}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold leading-snug text-[#27272A]">{a.judul}</div>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold tabular-nums" style={{ color: c }}>
              {a.lulus}/{a.total}
            </span>
            <span className="text-xs font-semibold text-[#71717A]">{a.satuan}</span>
          </div>
        </div>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#F4F4F5]">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: c }} />
      </div>
      {a.pelanggaran.length > 0 && (
        <>
          <button type="button" onClick={() => setOpen((v) => !v)} className="mt-2 flex items-center gap-1 text-xs font-bold" style={{ color: c }}>
            <ChevronDown className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} />
            {a.total - a.lulus} tidak lulus
          </button>
          {open && (
            <ul className="mt-1.5 space-y-1.5">
              {a.pelanggaran.map((p, i) => (
                <li key={i} className="rounded-lg bg-[#FEF2F2] px-2 py-1.5 text-xs text-[#7F1D1D]">
                  <div className="font-bold">{p.nama}</div>
                  <div>{p.alasan}</div>
                  {p.butir && <div className="mt-0.5 italic text-[#991B1B]">“{p.butir}”</div>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

export default function BuktiPanel() {
  const [data, setData] = useState<{ aturanB: BuktiAturanB; ujiMundur: UjiMundurView | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/evaluasi", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!alive) return;
        if (r.ok) setData(j);
        else setError(j.error || "Gagal memuat.");
      })
      .catch(() => alive && setError("Server tidak dapat dihubungi."));
    return () => {
      alive = false;
    };
  }, []);

  if (!data) {
    return (
      <div className="flex h-[40vh] flex-col items-center justify-center gap-3 text-[#71717A]">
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

  const b = data.aturanB;
  const aturanLulus = b.aturan.filter((a) => a.total > 0 && a.lulus === a.total).length;
  const aturanAda = b.aturan.filter((a) => a.total > 0).length;
  const maxKat = Math.max(1, ...b.cakupan.perKategori.map((k) => k.jumlah));

  return (
    <div className="space-y-5">
      {data.ujiMundur && <UjiMundurPanel data={data.ujiMundur} />}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-extrabold text-[#141417]">Usulan tim mengikuti teks resmi</h2>
          <Chip color="#1E40AF" soft="#DBEAFE" title="Pemeriksaan aturan otomatis atas semua teks resmi MAGMA yang tersimpan">
            Diperiksa otomatis
          </Chip>
        </div>

        <div className="flex flex-wrap gap-2">
          <KpiTile value={b.teks} label="teks resmi diperiksa" color="#141417" icon={FileText} />
          <KpiTile value={b.butir} label="butir usulan tim" color="#141417" icon={ListChecks} />
          <KpiTile value={`${aturanLulus}/${aturanAda}`} label="aturan lulus penuh" color={warna(aturanLulus, aturanAda)} icon={BookCheck} />
          <KpiTile
            value={`${b.cakupan.radiusTerbaca}/${b.cakupan.gunungApiWaspadaKeAtas}`}
            label="radius larangan terbaca"
            color={warna(b.cakupan.radiusTerbaca, b.cakupan.gunungApiWaspadaKeAtas)}
            icon={Mountain}
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {b.perSumber
            .filter((s) => s.jumlah > 0)
            .map((s) => (
              <Chip key={s.sumber}>
                {SUMBER_LABEL[s.sumber]} · {s.jumlah}
              </Chip>
            ))}
        </div>

        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {b.aturan.map((a) => (
            <AturanCard key={a.kode} a={a} />
          ))}
          <div className="rounded-2xl border border-[#E6E4DF] bg-white p-3">
            <div className="flex items-center gap-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: (b.pesanTersimpan.bocor.length ? BAD : OK) + "1A", color: b.pesanTersimpan.bocor.length ? BAD : OK }}
              >
                <MessageCircle className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#27272A]">Pesan WA tersimpan bebas usulan</div>
                {b.pesanTersimpan.total > 0 ? (
                  <div className="text-2xl font-extrabold tabular-nums" style={{ color: b.pesanTersimpan.bocor.length ? BAD : OK }}>
                    {b.pesanTersimpan.bersih}/{b.pesanTersimpan.total}
                  </div>
                ) : (
                  <div className="text-sm font-semibold text-[#71717A]">Belum ada pesan</div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-2 lg:grid-cols-[2fr_1fr]">
          <div className="rounded-2xl border border-[#E6E4DF] bg-white p-3">
            <div className="mb-2 text-sm font-bold text-[#27272A]">Butir usulan per jenis tindakan</div>
            <div className="space-y-1.5">
              {b.cakupan.perKategori.map((k) => (
                <div key={k.kategori} className="flex items-center gap-2 text-xs">
                  <span className="w-48 shrink-0 truncate font-semibold text-[#52525B]">{k.kategori}</span>
                  <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#F4F4F5]">
                    <div className="h-full rounded-full bg-[#334155]" style={{ width: `${(k.jumlah / maxKat) * 100}%` }} />
                  </div>
                  <span className="w-8 text-right font-bold tabular-nums text-[#27272A]">{k.jumlah}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-2 rounded-2xl border border-dashed border-[#D4D4D8] bg-[#FAFAF9] p-3 text-xs text-[#52525B]">
            {b.ujiEmas.hasil ? (
              <div className="rounded-xl bg-white p-2">
                <div className="font-bold text-[#27272A]">Set uji emas · {b.ujiEmas.hasil.n} klausa berlabel tim</div>
                <div className="mt-1 flex gap-4">
                  <span>
                    <b className="text-lg tabular-nums text-[#141417]">{Math.round((b.ujiEmas.hasil.kategoriKena / b.ujiEmas.hasil.n) * 100)}%</b> kategori kena
                  </span>
                  <span>
                    <b className="text-lg tabular-nums text-[#141417]">{Math.round((b.ujiEmas.hasil.radiusTepat / b.ujiEmas.hasil.n) * 100)}%</b> radius tepat
                  </span>
                </div>
              </div>
            ) : null}
            <div className="flex items-center gap-1.5 font-bold text-[#27272A]">
              <AlertTriangle className="h-4 w-4 text-[#B45309]" /> Belum diuji
            </div>
            {!b.ujiEmas.hasil && (
              <div>
                Akurasi ekstraksi pada set uji emas: {b.ujiEmas.kandidat} klausa siap dilabeli tim
              </div>
            )}
            <div>Penilaian 2–3 ahli PVMBG/BPBD atas butir usulan</div>
            {b.limaUnsurTanpaWilayah > 0 && (
              <div className="pt-1 text-[#71717A]">{b.limaUnsurTanpaWilayah} lembar di luar wilayah paparan tidak menjadi kartu</div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
