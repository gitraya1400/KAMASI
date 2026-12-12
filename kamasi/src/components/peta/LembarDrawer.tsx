"use client";

import { useState } from "react";
import {
  BellRing,
  BookOpen,
  ChevronDown,
  Clock,
  Eye,
  FileText,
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
import { Chip, LateBar, SimChip, SourceChip, StageStepper, TierBadge } from "@/components/ui/bits";
import { HAZARD_VISUAL, TIER_VISUAL, fmtDateTime, fmtDur, fmtNum, fmtTime, minutesBetween } from "@/components/ui/tokens";
import { shortKabName } from "@/components/ui/roles";
import type { LembarDetail } from "@/components/peta/types";

type Aksi = "terima" | "tindak" | "selesai" | "kendala";

function Fold({ title, icon: Icon, children, defaultOpen = false, accent }: {
  title: string;
  icon: typeof FileText;
  children: React.ReactNode;
  defaultOpen?: boolean;
  accent?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-[#ECEAE4] bg-white">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-2 px-3 py-2.5">
        <span className="flex items-center gap-2 text-sm font-bold" style={{ color: accent ?? "#27272A" }}>
          <Icon className="h-4 w-4" />
          {title}
        </span>
        <ChevronDown className={`h-4 w-4 text-[#71717A] transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="border-t border-[#F1EFEA] px-3 py-3">{children}</div>}
    </div>
  );
}

function ElementRow({ n, icon: Icon, label, children }: { n: number; icon: typeof FileText; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F4F4F5] text-[#3F3F46]" title={label}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="min-w-0 flex-1 pb-1">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
          {n}. {label}
        </div>
        <div className="mt-0.5">{children}</div>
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

  const d = item.dispatch;
  const tv = TIER_VISUAL[item.tier];
  const hz = HAZARD_VISUAL[item.hazard];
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

  const primary: { aksi: Aksi; label: string } | null = !d
    ? null
    : item.stage === "T0"
      ? { aksi: "terima", label: "Diterima & dipahami" }
      : item.stage === "T1"
        ? { aksi: "tindak", label: "Catat tindak lanjut" }
        : item.stage === "T2"
          ? { aksi: "selesai", label: "Tandai selesai" }
          : null;

  const stageTimes = d ? [d.t0, d.t1, d.t2, d.t3] : [item.dispatch?.t0 ?? null, null, null, null];
  const krbPop = item.exposure.parts;
  const popSum = krbPop.reduce((s, p) => s + p.penduduk, 0);
  const zoneColor: Record<string, string> = { "KRB III": "#DC2626", "KRB II": "#F59E0B", "KRB I": "#FACC15" };
  const thrT = params.thresholds.tinggi * 100;
  const thrS = params.thresholds.sedang * 100;

  return (
    <aside className="fixed inset-y-0 right-0 z-[60] flex w-full max-w-[520px] flex-col bg-[#FAF9F7] shadow-2xl no-print">
      {/* Kepala */}
      <div className="border-b border-[#E6E4DF] bg-white px-5 py-4" style={{ borderTop: `6px solid ${tv.color}` }}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <TierBadge tier={item.tier} size="lg" />
              <Chip color="#fff" soft={statusColor} icon={hz.icon}>
                {l?.status ?? hz.label}
              </Chip>
              {l?.isSimulation && <SimChip />}
            </div>
            <h2 className="mt-2 truncate text-2xl font-extrabold text-[#141417]">{item.kecName}</h2>
            <div className="text-sm font-medium text-[#71717A]">{shortKabName(item.kabName)}</div>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl border border-[#E6E4DF] p-2 text-[#71717A] hover:text-[#141417]" aria-label="Tutup">
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {/* Progres */}
        <section className="rounded-2xl border border-[#E6E4DF] bg-white p-4">
          <div className="flex justify-center">
            <StageStepper stage={item.stage} overdue={item.overdue} showLabels sub={stageTimes.map((t) => fmtTime(t))} />
          </div>
          <div className="mt-3 flex items-center gap-3">
            <Clock className="h-4 w-4 shrink-0 text-[#71717A]" />
            <LateBar L={item.L} done={done} className="flex-1" />
            <span className="shrink-0 text-sm font-bold tabular-nums" style={{ color: item.overdue ? "#DC2626" : "#3F3F46" }}>
              {done ? `T2 ${fmtDur(minutesBetween(d?.t0, d?.t2))}` : `${fmtDur(item.minutesSinceT0)} / ${fmtDur(item.tauMenit)}`}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {!d && <Chip icon={PhoneOff}>Belum ada kontak terdaftar</Chip>}
            {d?.pengingatAt && !done && (
              <Chip icon={BellRing} color="#92400E" soft="#FEF3C7">
                Pengingat {fmtTime(d.pengingatAt)}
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
          {d?.kendala && (
            <div className="mt-2 flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{d.kendala}</span>
            </div>
          )}
          {(d?.t2Note || d?.t3Note) && (
            <div className="mt-2 space-y-1 text-sm text-[#3F3F46]">
              {d.t2Note && <p>▸ {d.t2Note}</p>}
              {d.t3Note && <p>✓ {d.t3Note}</p>}
            </div>
          )}
          {d && (
            <div className="mt-3 flex items-center gap-2 border-t border-[#F1EFEA] pt-3 text-sm">
              <UserRound className="h-4 w-4 text-[#71717A]" />
              <span className="font-semibold text-[#27272A]">{d.penanggungJawab || d.kontakJabatan}</span>
              <span className="truncate text-xs text-[#A1A1AA]">{d.kontakInstansi.replace(/\s*\[SIMULASI\]/, "")}</span>
            </div>
          )}

          {/* Aksi Pemda */}
          {canAct && d && item.stage !== "T3" && (
            <div className="mt-3 space-y-2">
              {form === "tindak" && (
                <input
                  value={pj}
                  onChange={(e) => setPj(e.target.value)}
                  placeholder="Penanggung jawab"
                  className="w-full rounded-xl border border-[#DDDAD3] px-3 py-2 text-sm outline-none focus:border-[#0F8A5F]"
                />
              )}
              {(form === "tindak" || form === "selesai" || form === "kendala") && (
                <textarea
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  rows={2}
                  placeholder={form === "kendala" ? "Kendala apa?" : form === "tindak" ? "Tindakan pertama" : "Hasil akhir"}
                  className="w-full rounded-xl border border-[#DDDAD3] px-3 py-2 text-sm outline-none focus:border-[#0F8A5F]"
                />
              )}
              {error && <div className="rounded-lg bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-700">{error}</div>}
              <div className="flex gap-2">
                {primary && (
                  <button
                    type="button"
                    disabled={busy || ((form === "tindak" || form === "selesai") && catatan.trim().length < 3) || (form === "tindak" && pj.trim().length < 2)}
                    onClick={() => {
                      if (primary.aksi === "terima") void send("terima");
                      else if (form === primary.aksi) void send(primary.aksi);
                      else setForm(primary.aksi);
                    }}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F8A5F] px-4 py-3 text-base font-extrabold text-white shadow-sm hover:bg-[#0B6E4B] disabled:opacity-50"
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
                    className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-3 text-sm font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                  >
                    <TriangleAlert className="h-4 w-4" />
                    {form === "kendala" ? "Kirim" : "Kendala"}
                  </button>
                )}
                {form && (
                  <button type="button" onClick={() => setForm(null)} className="rounded-xl border border-[#E6E4DF] px-3 text-sm font-semibold text-[#71717A]">
                    Batal
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Lima unsur kartu */}
        {!detail ? (
          <div className="flex h-32 items-center justify-center text-[#A1A1AA]">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : (
          <section className="space-y-3 rounded-2xl border border-[#E6E4DF] bg-white p-4">
            <ElementRow n={1} icon={hz.icon} label="Bahaya">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold text-[#141417]">{l!.volcanoName ? `G. ${l!.volcanoName}` : hz.label}</span>
                <Chip color="#fff" soft={statusColor}>
                  {l!.status ?? l!.statusLabel}
                </Chip>
              </div>
            </ElementRow>

            <ElementRow n={2} icon={ListChecks} label="Tindakan">
              <div className="space-y-2">
                {l!.radiusKm !== null && (
                  <div className="inline-flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-1.5 text-rose-800">
                    <span className="text-2xl font-extrabold tabular-nums">{formatRadius(l!.radiusKm)}</span>
                    <span className="text-xs font-bold uppercase">radius larangan</span>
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
                          style={{ borderColor: has ? zoneColor[z] : "#ECEAE4", backgroundColor: has ? zoneColor[z] + "14" : "#FAFAF9", opacity: has ? 1 : 0.6 }}
                        >
                          <div className="text-[11px] font-extrabold" style={{ color: zoneColor[z] }}>
                            {z}
                          </div>
                          <div className="mt-0.5 text-xs font-semibold leading-snug text-[#27272A]">{detail.matrix!.row[z]}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <Fold title="Rekomendasi resmi (A)" icon={FileText} defaultOpen={false} accent="#9A3B0E">
                  <p className="whitespace-pre-line text-sm leading-relaxed text-[#27272A]">{l!.officialText}</p>
                  {detail.matrix && <p className="mt-2 text-[11px] text-[#A1A1AA]">Matriks: {detail.matrix.source}</p>}
                </Fold>
                {detail.usulanB.length > 0 && (
                  <Fold title={`Daftar periksa · ${detail.usulanB.length}`} icon={ListChecks}>
                    <div className="mb-2">
                      <Chip color="#6B21A8" soft="#F3E8FF">
                        Usulan tim, bukan rekomendasi PVMBG
                      </Chip>
                    </div>
                    <ul className="space-y-2">
                      {detail.usulanB.map((b) => (
                        <li key={b.id} className="flex gap-2 text-sm">
                          <span className="mt-1 h-3 w-3 shrink-0 rounded border-2 border-[#A855F7]" />
                          <span className="text-[#27272A]" title={`Dipicu oleh: "${b.sourceClause}"`}>
                            {b.suggestedAction}
                            {b.dasar === "matriks_permen" && (
                              <span className="ml-1.5 inline-block rounded bg-[#FFEDD5] px-1.5 text-[11px] font-bold text-[#9A3B0E]">matriks</span>
                            )}
                            {b.dasar === "aturan_gunungapi" && (
                              <span className="ml-1.5 inline-block rounded bg-[#E0E7FF] px-1.5 text-[11px] font-bold text-[#3730A3]">aturan gunung api</span>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Fold>
                )}
              </div>
            </ElementRow>

            <ElementRow n={3} icon={MapPin} label="Lokasi">
              <div className="text-sm font-bold text-[#141417]">
                {item.kecName} · {shortKabName(item.kabName)}
              </div>
              {popSum > 0 && (
                <div className="mt-1.5">
                  <div className="flex h-3 overflow-hidden rounded-full">
                    {krbPop.map((p) => (
                      <div key={p.zona} style={{ width: `${(p.penduduk / popSum) * 100}%`, backgroundColor: zoneColor[p.zona] ?? "#A1A1AA" }} title={`${p.zona}: ${fmtNum(p.penduduk)} jiwa`} />
                    ))}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 text-xs font-semibold text-[#52525B]">
                    {krbPop.map((p) => (
                      <span key={p.zona}>
                        <span style={{ color: zoneColor[p.zona] ?? "#71717A" }}>●</span> {p.zona} {fmtNum(p.penduduk)}
                      </span>
                    ))}
                    {item.isEstimate && <span className="text-[#A1A1AA]">ESTIMASI</span>}
                  </div>
                </div>
              )}
            </ElementRow>

            <ElementRow n={4} icon={Clock} label="Waktu berlaku">
              <div className="text-sm font-bold text-[#141417]">
                Sejak {fmtDateTime(l!.t0)} WIB
                <span className="font-medium text-[#71717A]"> · {l!.berlakuSampai ? `s.d. ${fmtDateTime(l!.berlakuSampai)}` : "sampai ada pembaruan"}</span>
              </div>
            </ElementRow>

            <ElementRow n={5} icon={BookOpen} label="Sumber">
              <SourceChip number={l!.source.number} url={l!.source.url} />
            </ElementRow>
          </section>
        )}

        {/* Alasan skor */}
        <Fold title={`Kenapa ${tv.label}?`} icon={Scale}>
          <div className="space-y-2 text-sm">
            <div className="flex flex-wrap gap-1.5">
              {item.exposure.parts.length === 0 ? (
                <span className="text-[#71717A]">Di luar zona KRB gunung ini</span>
              ) : (
                item.exposure.parts.map((p) => (
                  <span key={p.zona} className="rounded-lg bg-[#F4F4F5] px-2 py-1 font-semibold tabular-nums text-[#3F3F46]">
                    {p.zona} {fmtNum(p.penduduk)} × {String(p.s).replace(".", ",")}
                  </span>
                ))
              )}
            </div>
            <div className="font-bold tabular-nums text-[#141417]">Paparan berbobot ≈ {fmtNum(item.exposure.x)} jiwa</div>
            <div className="relative h-3 rounded-full bg-gradient-to-r from-[#DBEAFE] via-[#FEF3C7] to-[#FEE2E2]">
              <div className="absolute top-0 h-3 w-0.5 bg-[#F59E0B]" style={{ left: `${thrS}%` }} />
              <div className="absolute top-0 h-3 w-0.5 bg-[#DC2626]" style={{ left: `${thrT}%` }} />
              <div className="absolute -top-1 h-5 w-5 -translate-x-1/2 rounded-full border-2 border-white shadow" style={{ left: `${item.r * 100}%`, backgroundColor: tv.color }} />
            </div>
            <p className="text-xs text-[#71717A]">
              Urutan perhatian, bukan risiko. Nilai zona dan jangkar adalah konvensi tim
              {item.exposure.basis === "kelas_asumsi" ? "; kelas potensi zona belum tersedia (asumsi menengah)" : ""}.
            </p>
          </div>
        </Fold>
      </div>

      <div className="border-t border-[#E6E4DF] bg-white px-5 py-3">
        <button
          type="button"
          onClick={onRingkasan}
          disabled={!detail}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#141417] px-4 py-2.5 text-sm font-extrabold text-[#141417] hover:bg-[#141417] hover:text-white disabled:opacity-40"
        >
          <Printer className="h-4 w-4" />
          Ringkasan 1 halaman
        </button>
      </div>
    </aside>
  );
}
