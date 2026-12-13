"use client";

import { useEffect, useState } from "react";
import {
  BellRing,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  FileText,
  Info,
  ListChecks,
  Loader2,
  MapPin,
  PhoneOff,
  Printer,
  Scale,
  Siren,
  TriangleAlert,
  UserRound,
  X,
} from "lucide-react";
import type { QueueItem } from "@/lib/ops/queue";
import type { ScoreParams } from "@/lib/siagaops/score";
import { STATUS_COLOR } from "@/lib/siagaops/status";
import { KRB_ZONES } from "@/lib/siagaops/matrix";
import { formatRadius } from "@/lib/siagaops/extractor";
import { BrandIcon, Chip, HAZARD_BRAND_ICON, LateBar, SimChip, SourceChip, StageStepper, TierBadge, type BrandIconName } from "@/components/ui/bits";
import { HAZARD_VISUAL, TIER_VISUAL, fmtDateTime, fmtDur, fmtNum, fmtTime, minutesBetween } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import { Lambang } from "@/components/admin/Lambang";
import VolcanoCctvPanel from "@/components/peta/VolcanoCctvPanel";
import type { LembarDetail } from "@/components/peta/types";

type Aksi = "terima" | "tindak" | "selesai" | "kendala";

function Fold({
  title,
  subtitle,
  icon: Icon,
  children,
  defaultOpen = false,
  accent,
}: {
  title: string;
  subtitle?: string;
  icon: typeof FileText;
  children: React.ReactNode;
  defaultOpen?: boolean;
  accent?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition hover:bg-[#F7F9FC]"
      >
        <div className="flex min-w-0 items-center gap-2">
          <Icon className="h-4 w-4 shrink-0" style={{ color: accent ?? "#17365D" }} />
          <div className="min-w-0">
            <div className="truncate text-xs font-bold" style={{ color: accent ?? "#17365D" }}>
              {title}
            </div>
            {subtitle && <div className="truncate text-[11px] text-[#64748B]">{subtitle}</div>}
          </div>
        </div>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[#64748B] transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="border-t border-[#E2E8F0] bg-[#FAFBFD] px-3.5 py-3">{children}</div>}
    </div>
  );
}

function ElementRow({
  n,
  icon: Icon,
  brandIcon,
  label,
  children,
}: {
  n: number;
  icon?: typeof FileText;
  brandIcon?: BrandIconName;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <div
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
          brandIcon ? "border border-[#E2E8F0] bg-[#F7F9FC]" : "bg-[#EAF3FA] text-[#17365D]"
        }`}
        title={label}
      >
        {brandIcon ? <BrandIcon name={brandIcon} size={20} /> : Icon ? <Icon className="h-3.5 w-3.5" /> : null}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
          {n}. {label}
        </div>
        <div className="mt-1">{children}</div>
      </div>
    </div>
  );
}

export default function LembarDrawer({
  item,
  detail,
  canAct,
  params,
  onClose,
  onChanged,
  onRingkasan,
}: {
  item: QueueItem;
  detail: LembarDetail | null;
  canAct: boolean;
  params: ScoreParams;
  onClose: () => void;
  onChanged: () => void;
  onRingkasan: () => void;
}) {
  const [form, setForm] = useState<Aksi | null>(null);
  const [catatan, setCatatan] = useState("");
  const [pj, setPj] = useState(item.dispatch?.penanggungJawab ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const d = item.dispatch;
  const tv = TIER_VISUAL[item.tier];
  const hz = HAZARD_VISUAL[item.hazard] ?? HAZARD_VISUAL.VOLCANO;
  const l = detail?.lembar;
  const statusColor = l?.status ? STATUS_COLOR[l.status] : hz.color;
  const done = item.stage === "T2" || item.stage === "T3";

  const send = async (aksi: Aksi) => {
    if (!d) return;
    setBusy(true);
    setError(null);
    try {
      const body =
        aksi === "terima"
          ? { aksi, paham: true }
          : aksi === "tindak"
            ? { aksi, catatan, penanggungJawab: pj }
            : { aksi, catatan };
      const r = await fetch(`/api/konfirmasi/${d.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) {
        setError(j.error || "Gagal menyimpan.");
        return;
      }
      setForm(null);
      setCatatan("");
      onChanged();
    } catch {
      setError("Server tidak dapat dihubungi.");
    } finally {
      setBusy(false);
    }
  };

  const primary: { aksi: Aksi; label: string; hint: string } | null = !d
    ? null
    : item.stage === "T0"
      ? {
          aksi: "terima",
          label: "Konfirmasi Diterima",
          hint: "Konfirmasi bahwa rekomendasi ini sudah diterima & dipahami oleh Pemda.",
        }
      : item.stage === "T1"
        ? {
            aksi: "tindak",
            label: "Catat Tindak Lanjut Awal",
            hint: "Isi penanggung jawab dan tindakan awal yang dijalankan di wilayah ini.",
          }
        : item.stage === "T2"
          ? {
              aksi: "selesai",
              label: "Tandai Penanganan Selesai",
              hint: "Catat ringkasan hasil akhir apabila tindak lanjut telah tuntas.",
            }
          : null;

  const stageTimes = d ? [d.t0, d.t1, d.t2, d.t3] : [null, null, null, null];
  const krbPop = item.exposure.parts;
  const popSum = krbPop.reduce((s, p) => s + p.penduduk, 0);
  const zoneColor: Record<string, string> = { "KRB III": "#DC2626", "KRB II": "#E99A27", "KRB I": "#CA8A04" };
  const thrT = params.thresholds.tinggi * 100;
  const thrS = params.thresholds.sedang * 100;

  return (
    <aside
      data-tour="active-drawer"
      className="fixed inset-y-0 right-0 z-[60] flex w-full max-w-[500px] flex-col border-l border-[#E2E8F0] bg-[#F7F9FC] shadow-2xl no-print"
    >
      {/* Header Drawer */}
      <div className="border-b border-[#E2E8F0] bg-white px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <TierBadge tier={item.tier} size="md" />
              <Chip color="#fff" soft={statusColor} icon={hz.icon}>
                {l?.status ?? hz.label}
              </Chip>
              {l?.isSimulation && <SimChip />}
            </div>
            <h2 className="mt-2 truncate text-xl font-bold tracking-tight text-[#17365D]">{item.kecName}</h2>
            <div className="mt-1 flex items-center gap-2">
              <Lambang kode={item.kabCode} nama={item.kabName} size={22} />
              <p className="truncate text-sm font-medium text-[#64748B]">{shortKabName(item.kabName)}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#E2E8F0] bg-white p-2 text-[#64748B] transition hover:bg-[#F7F9FC] hover:text-[#17365D]"
            aria-label="Tutup panel detail"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Isi Scrollable */}
      <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
        {/* Bagian 1: Progres & Aksi */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Progres Tindak Lanjut
            </h3>
            {item.overdue && (
              <span className="rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-bold text-[#B91C1C]">
                Lewat batas waktu
              </span>
            )}
          </div>

          <div className="flex justify-center py-1">
            <StageStepper stage={item.stage} overdue={item.overdue} showLabels sub={stageTimes.map((t) => fmtTime(t))} />
          </div>

          <div className="mt-3 rounded-lg bg-[#F7F9FC] px-3 py-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-medium text-[#475569]">
                <Clock className="h-3.5 w-3.5 text-[#64748B]" />
                {done ? "Waktu respons hingga tindak lanjut" : "Batas waktu respons"}
              </span>
              <span
                className="font-bold tabular-nums"
                style={{ color: done ? "#0F8A5F" : item.overdue ? "#DC2626" : "#17365D" }}
              >
                {done ? `Ditindaklanjuti dalam ${fmtDur(minutesBetween(d?.t0, d?.t2))}` : `${fmtDur(item.minutesSinceT0)} / ${fmtDur(item.tauMenit)}`}
              </span>
            </div>
            <LateBar L={item.L} done={done} className="h-2" />
          </div>

          {/* Penanda kondisi */}
          {(!d || d.pengingatAt || d.escalatedAt || item.v) && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {!d && <Chip icon={PhoneOff}>Belum ada kontak terdaftar</Chip>}
              {d?.pengingatAt && !done && (
                <Chip icon={BellRing} color="#92400E" soft="#FEF3C7">
                  Pengingat {fmtTime(d.pengingatAt)} WIB
                </Chip>
              )}
              {d?.escalatedAt && (
                <Chip icon={Siren} color="#fff" soft="#DC2626">
                  Eskalasi {d.eskalasiKe ? `→ ${d.eskalasiKe.replace(/\s*\(eskalasi\)/i, "")}` : ""}
                </Chip>
              )}
              {item.v && (
                <Chip icon={Eye} color="#1E40AF" soft="#DBEAFE">
                  Laporan terverifikasi {item.vCount > 1 ? `×${item.vCount}` : ""}
                </Chip>
              )}
            </div>
          )}

          {d?.kendala && (
            <div className="mt-3 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <span className="font-bold">Kendala dilaporkan: </span>
                {d.kendala}
              </div>
            </div>
          )}

          {(d?.t2Note || d?.t3Note) && (
            <div className="mt-3 space-y-1.5 rounded-lg border border-[#E2E8F0] bg-[#FAFBFD] px-3 py-2.5 text-xs text-[#334155]">
              {d.t2Note && (
                <p>
                  <span className="font-bold text-[#17365D]">Tindak lanjut awal: </span>
                  {d.t2Note}
                </p>
              )}
              {d.t3Note && (
                <p>
                  <span className="font-bold text-[#0F8A5F]">Penanganan selesai: </span>
                  {d.t3Note}
                </p>
              )}
            </div>
          )}

          {d && (
            <div className="mt-3 flex items-center gap-2 border-t border-[#F1F5F9] pt-3 text-xs">
              <UserRound className="h-4 w-4 shrink-0 text-[#64748B]" />
              <span className="font-semibold text-[#17365D]">{d.penanggungJawab || d.kontakJabatan}</span>
              <span className="truncate text-[#64748B]">({d.kontakInstansi.replace(/\s*\[SIMULASI\]/, "")})</span>
            </div>
          )}

          {/* Area Aksi Berbasis Peran */}
          {canAct ? (
            d && item.stage !== "T3" ? (
              <div className="mt-3.5 rounded-xl border border-[#CBE0F5] bg-[#F2F8FD] p-3">
                {primary && <p className="mb-2.5 text-xs font-medium text-[#17365D]">{primary.hint}</p>}

                {form === "tindak" && (
                  <input
                    value={pj}
                    onChange={(e) => setPj(e.target.value)}
                    placeholder="Nama / jabatan penanggung jawab"
                    className="mb-2 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#2563A6]"
                  />
                )}
                {(form === "tindak" || form === "selesai" || form === "kendala") && (
                  <textarea
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    rows={2}
                    placeholder={
                      form === "kendala"
                        ? "Jelaskan kendala di lapangan..."
                        : form === "tindak"
                          ? "Tindakan pertama yang dilakukan..."
                          : "Ringkasan hasil akhir..."
                    }
                    className="mb-2 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#2563A6]"
                  />
                )}
                {error && <div className="mb-2 rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700">{error}</div>}

                <div className="flex flex-wrap gap-2">
                  {primary && (
                    <button
                      type="button"
                      disabled={
                        busy ||
                        ((form === "tindak" || form === "selesai") && catatan.trim().length < 3) ||
                        (form === "tindak" && pj.trim().length < 2)
                      }
                      onClick={() => {
                        if (primary.aksi === "terima") void send("terima");
                        else if (form === primary.aksi) void send(primary.aksi);
                        else setForm(primary.aksi);
                      }}
                      className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#0F8A5F] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#0B6E4B] disabled:opacity-50"
                    >
                      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                      {form === primary.aksi ? "Simpan" : primary.label}
                    </button>
                  )}
                  {!done && (
                    <button
                      type="button"
                      disabled={busy || (form === "kendala" && catatan.trim().length < 3)}
                      onClick={() => (form === "kendala" ? void send("kendala") : setForm("kendala"))}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-2.5 text-xs font-bold text-amber-800 transition hover:bg-amber-50 disabled:opacity-50"
                    >
                      <TriangleAlert className="h-3.5 w-3.5" />
                      {form === "kendala" ? "Kirim kendala" : "Kendala"}
                    </button>
                  )}
                  {form && (
                    <button
                      type="button"
                      onClick={() => {
                        setForm(null);
                        setError(null);
                      }}
                      className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#64748B] hover:text-[#17365D]"
                    >
                      Batal
                    </button>
                  )}
                </div>
              </div>
            ) : item.stage === "T3" ? (
              <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#E8F6EF] px-3 py-2 text-xs font-semibold text-[#0F8A5F]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Seluruh tahapan (terbit, diterima, ditindaklanjuti, hingga selesai) telah tuntas.</span>
              </div>
            ) : null
          ) : (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#475569]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563A6]" />
              <span>Mode pemantauan ESDM - konfirmasi penerimaan hingga penanganan selesai dilakukan oleh Pemda wilayah terkait.</span>
            </div>
          )}
        </section>

        {/* Bagian 2: Kartu Rekomendasi (5 Unsur Resmi) */}
        {!detail ? (
          <div className="flex h-32 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#94A3B8]">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          <section className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="border-b border-[#F1F5F9] pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Rekomendasi Resmi (5 Unsur)
              </h3>
            </div>

            <ElementRow n={1} brandIcon={HAZARD_BRAND_ICON[item.hazard] ?? "gunungApi"} label="Bahaya">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-[#0F172A]">
                  {l!.volcanoName ? `G. ${l!.volcanoName}` : hz.label}
                </span>
                <Chip color="#fff" soft={statusColor}>
                  {l!.status ?? l!.statusLabel}
                </Chip>
              </div>
            </ElementRow>

            <ElementRow n={2} icon={ListChecks} label="Panduan Tindakan">
              <div className="space-y-2.5">
                {l!.radiusKm !== null && (
                  <div className="inline-flex items-baseline gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-rose-800">
                    <span className="text-xl font-extrabold tabular-nums">{formatRadius(l!.radiusKm)}</span>
                    <span className="text-[11px] font-bold uppercase tracking-wide">radius larangan resmi</span>
                  </div>
                )}

                {detail.matrix && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {KRB_ZONES.map((z) => {
                      const has = krbPop.some((p) => p.zona === z);
                      return (
                        <div
                          key={z}
                          className="rounded-lg border p-2"
                          style={{
                            borderColor: has ? zoneColor[z] : "#E2E8F0",
                            backgroundColor: has ? zoneColor[z] + "12" : "#F8FAFC",
                            opacity: has ? 1 : 0.6,
                          }}
                        >
                          <div className="text-[11px] font-extrabold" style={{ color: has ? zoneColor[z] : "#64748B" }}>
                            {z}
                          </div>
                          <div className="mt-0.5 text-[11px] font-medium leading-snug text-[#334155]">
                            {detail.matrix!.row[z]}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <Fold
                  title="Rekomendasi resmi PVMBG (A)"
                  subtitle="Teks asli dari MAGMA, tidak diubah"
                  icon={FileText}
                  defaultOpen={false}
                  accent="#9A3B0E"
                >
                  <p className="whitespace-pre-line text-xs leading-relaxed text-[#334155]">{l!.officialText}</p>
                  {detail.matrix && (
                    <p className="mt-2 text-[11px] text-[#64748B]">Acuan matriks: {detail.matrix.source}</p>
                  )}
                </Fold>

                {l?.hazardType === "VOLCANO" && l.volcanoCode && (
                  <Fold
                    title="Pantauan CCTV & Visual Gunung Api"
                    subtitle="Feed visual resmi MAGMA Indonesia, PVMBG"
                    icon={Camera}
                    defaultOpen={false}
                    accent="#17365D"
                  >
                    <VolcanoCctvPanel volcanoCode={l.volcanoCode} compact />
                  </Fold>
                )}

                {detail.usulanB.length > 0 && (
                  <Fold
                    title={`Daftar periksa operasional (${detail.usulanB.length} butir)`}
                    subtitle="Usulan tim, bukan rekomendasi PVMBG"
                    icon={ListChecks}
                    accent="#6B21A8"
                  >
                    <div className="mb-2.5">
                      <Chip color="#6B21A8" soft="#F3E8FF">
                        Usulan tim, bukan rekomendasi PVMBG
                      </Chip>
                    </div>
                    <ul className="space-y-2">
                      {detail.usulanB.map((b) => (
                        <li key={b.id} className="flex gap-2 text-xs leading-relaxed">
                          <span className="mt-1 h-3 w-3 shrink-0 rounded border-2 border-[#A855F7]" />
                          <span className="text-[#334155]" title={`Dipicu oleh: "${b.sourceClause}"`}>
                            {b.suggestedAction}
                            {b.dasar === "matriks_permen" && (
                              <span className="ml-1.5 inline-block rounded bg-[#FFEDD5] px-1.5 text-[10px] font-bold text-[#9A3B0E]">
                                matriks
                              </span>
                            )}
                            {b.dasar === "aturan_gunungapi" && (
                              <span className="ml-1.5 inline-block rounded bg-[#E0E7FF] px-1.5 text-[10px] font-bold text-[#3730A3]">
                                aturan gunung api
                              </span>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Fold>
                )}
              </div>
            </ElementRow>

            <ElementRow n={3} icon={MapPin} label="Lokasi & Perkiraan Paparan">
              <div className="text-sm font-semibold text-[#0F172A]">
                {item.kecName}, {shortKabName(item.kabName)}
              </div>
              {popSum > 0 && (
                <div className="mt-2">
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-[#F1F5F9]">
                    {krbPop.map((p) => (
                      <div
                        key={p.zona}
                        style={{
                          width: `${(p.penduduk / popSum) * 100}%`,
                          backgroundColor: zoneColor[p.zona] ?? "#94A3B8",
                        }}
                        title={`${p.zona}: ${fmtNum(p.penduduk)} jiwa`}
                      />
                    ))}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-[#475569]">
                    {krbPop.map((p) => (
                      <span key={p.zona} className="font-medium">
                        <span style={{ color: zoneColor[p.zona] ?? "#64748B" }}>●</span> {p.zona}: {fmtNum(p.penduduk)} jiwa
                      </span>
                    ))}
                    {item.isEstimate && <span className="text-[11px] font-semibold text-[#94A3B8]">(ESTIMASI)</span>}
                  </div>
                </div>
              )}
            </ElementRow>

            <ElementRow n={4} icon={Clock} label="Waktu Berlaku">
              <div className="text-xs font-semibold text-[#0F172A]">
                Sejak {fmtDateTime(l!.t0)} WIB
                <span className="font-normal text-[#64748B]">
                  {" "}
                  ({l!.berlakuSampai ? `s.d. ${fmtDateTime(l!.berlakuSampai)}` : "sampai ada pembaruan"})
                </span>
              </div>
            </ElementRow>

            <ElementRow n={5} icon={BookOpen} label="Sumber Resmi">
              <SourceChip number={l!.source.number} url={l!.source.url} />
            </ElementRow>
          </section>
        )}

        {/* Bagian 3: Transparansi Urutan Prioritas */}
        <Fold
          title={`Mengapa masuk Prioritas ${tv.label}?`}
          subtitle="Dasar perhitungan urutan perhatian (bukan risiko)"
          icon={Scale}
        >
          <div className="space-y-2.5 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {item.exposure.parts.length === 0 ? (
                <span className="text-[#64748B]">Di luar zona KRB gunung ini</span>
              ) : (
                item.exposure.parts.map((p) => (
                  <span key={p.zona} className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 font-semibold tabular-nums text-[#334155]">
                    {p.zona}: {fmtNum(p.penduduk)} × {String(p.s).replace(".", ",")}
                  </span>
                ))
              )}
            </div>
            <div className="font-bold tabular-nums text-[#17365D]">
              Paparan berbobot ≈ {fmtNum(item.exposure.x)} jiwa
            </div>
            <div className="relative h-2.5 rounded-full bg-gradient-to-r from-[#DBEAFE] via-[#FEF3C7] to-[#FEE2E2]">
              <div className="absolute top-0 h-2.5 w-0.5 bg-[#E99A27]" style={{ left: `${thrS}%` }} />
              <div className="absolute top-0 h-2.5 w-0.5 bg-[#DC2626]" style={{ left: `${thrT}%` }} />
              <div
                className="absolute -top-1 h-4.5 w-4.5 -translate-x-1/2 rounded-full border-2 border-white shadow"
                style={{ left: `${item.r * 100}%`, backgroundColor: tv.color }}
              />
            </div>
            <p className="text-[11px] leading-relaxed text-[#64748B]">
              Skor ini hanya mengurutkan perhatian tindak lanjut, bukan mengukur risiko kuantitatif. Nilai zona dan jangkar
              adalah konvensi tim
              {item.exposure.basis === "kelas_asumsi" ? "; kelas potensi zona belum tersedia (asumsi menengah)" : ""}.
            </p>
          </div>
        </Fold>
      </div>

      {/* Footer Cetak */}
      <div className="border-t border-[#E2E8F0] bg-white px-5 py-3">
        <button
          type="button"
          onClick={onRingkasan}
          disabled={!detail}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#17365D] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1E477A] disabled:opacity-40"
        >
          <Printer className="h-4 w-4" />
          Cetak Ringkasan 1 Halaman
        </button>
      </div>
    </aside>
  );
}
