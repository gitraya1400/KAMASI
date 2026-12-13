"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Play,
  Sparkles,
} from "lucide-react";
import { useOpsAuth, type OpsRole, type OpsUser } from "@/components/auth/AuthContext";
import { useCopilot } from "@/components/copilot/CopilotContext";
import { Maskot } from "@/components/ui/Maskot";
import { ROLE_VISUAL, shortKabName } from "@/components/ui/roles";
import { PolaJaring } from "@/components/ui/PolaJaring";

export interface DemoAccount {
  id: string;
  email: string;
  role: OpsRole;
  name: string;
  institution: string;
  kabNames: string[];
}

const ROLE_ORDER: OpsRole[] = ["esdm", "pemda", "relawan", "admin"];

const ROLE_SCOPE_SHORT: Record<OpsRole, string> = {
  esdm: "Nasional",
  pemda: "Kab/Kota",
  relawan: "Lapangan",
  admin: "Sistem",
};

const ROLE_ALLOWED_ROUTES: Record<OpsRole, string[]> = {
  esdm: ["/peta", "/dasbor"],
  pemda: ["/peta", "/penugasan", "/dasbor"],
  relawan: ["/relawan"],
  admin: ["/admin"],
};

const NEXT_LABEL: Array<{ prefix: string; label: string }> = [
  { prefix: "/peta", label: "Peta & Antrean Prioritas" },
  { prefix: "/penugasan", label: "Penugasan Relawan" },
  { prefix: "/dasbor", label: "Dasbor Pemantauan & Verifikasi" },
  { prefix: "/relawan", label: "Portal Tugas & Laporan Relawan" },
  { prefix: "/admin", label: "Pengaturan Sistem" },
];

function resolveTarget(user: OpsUser, next: string | null): string {
  if (
    next &&
    ROLE_ALLOWED_ROUTES[user.role].some(
      (prefix) => next === prefix || next.startsWith(`${prefix}/`) || next.startsWith(`${prefix}?`)
    )
  ) {
    return next;
  }
  return user.home;
}

function describeNext(next: string | null): string | null {
  if (!next) return null;
  const hit = NEXT_LABEL.find(
    (n) => next === n.prefix || next.startsWith(`${n.prefix}/`) || next.startsWith(`${n.prefix}?`)
  );
  return hit ? hit.label : next;
}

export default function LoginPanel({
  demoEnabled,
  accounts,
  next = null,
}: {
  demoEnabled: boolean;
  accounts: DemoAccount[];
  next?: string | null;
}) {
  const router = useRouter();
  const { refreshAuth } = useOpsAuth();
  const copilot = useCopilot();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [focusedField, setFocusedField] = useState<"email" | "password">("email");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showHelp, setShowHelp] = useState(false);
  const [expandedRole, setExpandedRole] = useState<OpsRole | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const nextTitle = describeNext(next);

  const finish = async (resp: Response) => {
    const data = (await resp.json().catch(() => ({}))) as { user?: OpsUser; error?: string };
    if (!resp.ok || !data.user) {
      setError(data.error || "Email atau kata sandi tidak sesuai.");
      return;
    }
    await refreshAuth();
    router.replace(resolveTarget(data.user, next));
    router.refresh();
  };

  const demoLogin = async (userId: string) => {
    setBusyId(userId);
    setError(null);
    try {
      await finish(
        await fetch("/api/auth/demo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId }),
        })
      );
    } catch {
      setError("Server tidak dapat dihubungi. Pastikan aplikasi sedang berjalan.");
    } finally {
      setBusyId(null);
    }
  };

  const formLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError("Masukkan email dan kata sandi Anda terlebih dahulu.");
      return;
    }
    setBusyId("form");
    setError(null);
    try {
      await finish(
        await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: cleanEmail, password }),
        })
      );
    } catch {
      setError("Server tidak dapat dihubungi. Pastikan aplikasi sedang berjalan.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleCircleClick = (role: OpsRole) => {
    const list = accounts.filter((a) => a.role === role);
    if (list.length === 1) {
      setExpandedRole(null);
      void demoLogin(list[0].id);
      return;
    }
    setExpandedRole((prev) => (prev === role ? null : role));
  };

  const expandedList = expandedRole ? accounts.filter((a) => a.role === expandedRole) : [];
  const expandedVisual = expandedRole ? ROLE_VISUAL[expandedRole] : null;

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#F7F9FC] text-[#141824] lg:flex-row">
      {/* Subtle Delaunay mesh texture across the light canvas */}
      <PolaJaring warna="#CBD5E1" skala={0.95} className="opacity-30" />

      {/* SVG ClipPath definition (zero 1px seam on right edge) */}
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <clipPath id="siaga-volcano-wave" clipPathUnits="objectBoundingBox">
            <path d="M 0,0 L 0.72,0 C 0.90,0.11 0.98,0.22 0.93,0.34 C 0.87,0.47 0.69,0.58 0.72,0.70 C 0.74,0.81 0.60,0.92 0.44,1 L 0,1 Z" />
          </clipPath>
        </defs>
      </svg>

      {/* Desktop Left Full-Bleed Volcano Photo clipped seamlessly with S-Wave (ikut scroll bersama halaman) */}
      <div className="pointer-events-none relative hidden shrink-0 select-none lg:block lg:w-[48%] xl:w-[50%]">
        <div className="absolute inset-y-0 left-0 w-[108%] xl:w-[106%]">
          <div
            className="relative h-full w-full overflow-hidden bg-[#F7F9FC]"
            style={{ clipPath: "url(#siaga-volcano-wave)" }}
          >
            {/* Grading film lembut hangat sesuai editan FigCraft (opacity 60%, warm temperature, soft saturation, lifted highlights) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/volcano-login.jpg"
              alt="Aktivitas gunung api Indonesia"
              className="h-full w-full object-cover object-[48%_30%] opacity-60 brightness-[1.08] contrast-[0.96] saturate-[0.78] sepia-[0.24]"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#0F172A]/35 via-[#0F172A]/30 to-[#0F172A]/45" />
            <div className="absolute inset-y-0 left-0 flex w-[76%] items-center justify-center px-6">
              <div className="flex max-w-[440px] -translate-y-12 flex-col items-center text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/logo-kompak.png?v=2"
                  alt="Logo KOMPAK"
                  className="h-32 w-auto shrink-0 object-contain drop-shadow-[0_0_18px_rgba(255,255,255,0.95)] xl:h-40"
                />
                <div className="mt-5 text-5xl font-extrabold tracking-[0.12em] text-white [text-shadow:0_4px_22px_rgba(15,23,42,0.85)] xl:text-6xl">
                  KOMPAK
                </div>
                <p className="mt-3 max-w-[400px] text-base font-extrabold leading-snug text-white [text-shadow:0_2px_14px_rgba(15,23,42,0.85)] xl:text-lg">
                  Koordinasi Operasional Mitigasi dan Penanganan Aksi Kebencanaan
                </p>
              </div>
            </div>
          </div>

          {/* Signature Soft Warm Accent Dot nestled beside the lower S-curve hollow */}
          <div
            aria-hidden="true"
            className="absolute left-[79.5%] top-[67%] h-6 w-6 rounded-full bg-[#E5B8A6]/85"
          />
        </div>
      </div>

      {/* Mobile Top Volcano Hero with Smooth Bottom Wave */}
      <div className="relative h-52 w-full shrink-0 overflow-hidden bg-[#F7F9FC] sm:h-60 lg:hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/volcano-login.jpg"
          alt="Aktivitas gunung api Indonesia"
          className="h-full w-full object-cover object-[50%_26%] opacity-60 brightness-[1.08] contrast-[0.96] saturate-[0.78] sepia-[0.24]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0F172A]/35 via-[#0F172A]/30 to-[#0F172A]/45" />
        <div className="absolute inset-0 flex items-center justify-center px-5 pb-6">
          <div className="flex max-w-[360px] -translate-y-2 flex-col items-center text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo-kompak.png?v=2"
              alt="Logo KOMPAK"
              className="h-18 w-auto shrink-0 object-contain drop-shadow-[0_0_14px_rgba(255,255,255,0.95)] sm:h-20"
            />
            <div className="mt-2 text-3xl font-extrabold tracking-[0.12em] text-white [text-shadow:0_3px_16px_rgba(15,23,42,0.85)] sm:text-4xl">
              KOMPAK
            </div>
            <p className="mt-1 text-xs font-extrabold leading-snug text-white [text-shadow:0_2px_12px_rgba(15,23,42,0.85)] sm:text-sm">
              Koordinasi Operasional Mitigasi dan Penanganan Aksi Kebencanaan
            </p>
          </div>
        </div>
        <svg
          viewBox="0 0 100 20"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-x-0 -bottom-[1px] h-8 w-full"
        >
          <path d="M 0,14 C 28,2 62,22 100,8 L 100,20 L 0,20 Z" fill="#F7F9FC" />
        </svg>
      </div>

      {/* Right Side: Sharp Architectural Formal Login Container (sesuai siaga-ops-login.figcraft) */}
      <div className="relative z-10 flex flex-1 flex-col justify-center px-4 py-6 sm:px-8 lg:min-h-screen lg:px-10 xl:px-14">
        <section className="mx-auto w-full max-w-[608px] overflow-hidden rounded-none border border-[#DCE3EC] bg-white shadow-[0_14px_36px_rgba(23,54,93,0.08)]">
          {/* Main Card Body */}
          <div className="px-6 py-7 sm:px-11 sm:py-9">
            {/* Editorial Greeting Header */}
            <div>
              <h1 className="text-[28px] font-bold tracking-[-0.02em] text-[#141824] sm:text-[30px]">
                Selamat datang
              </h1>
              <p className="mt-1.5 text-[13px] leading-[1.5] text-[#64748B]">
                Masuk dengan akun instansi untuk memantau dan menindaklanjuti peringatan geologi nasional.
              </p>
            </div>

            {/* Deep-link redirect notice */}
            {nextTitle && (
              <div className="mt-4 flex items-center gap-2 rounded-none border border-[#D4E3F3] bg-[#EFF5FB] px-3.5 py-2.5 text-xs font-medium text-[#17365D]">
                <ArrowRight className="h-4 w-4 shrink-0 text-[#2563A6]" />
                <span>
                  Lanjut ke <strong>{nextTitle}</strong> setelah masuk.
                </span>
              </div>
            )}

            {/* Error Alert */}
            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-none border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {/* Structured Formal Inputs Form */}
            <form onSubmit={formLogin} className="mt-6 space-y-[18px]">
              {/* Field — Email Instansi */}
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-[10.5px] font-bold tracking-[0.1em] text-[#334155] uppercase"
                >
                  Email Instansi
                </label>
                <div
                  className={`relative mt-1.5 flex h-[46px] items-center rounded-none border bg-[#F8FAFC] transition-colors ${
                    focusedField === "email"
                      ? "border-[#17365D] bg-white"
                      : "border-[#E2E8F0] hover:border-[#CBD5E1]"
                  }`}
                >
                  <Mail className="ml-3.5 h-4 w-4 shrink-0 text-[#64748B]" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="username"
                    placeholder="nama@siagaops.local"
                    value={email}
                    onFocus={() => setFocusedField("email")}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-full w-full bg-transparent px-3 text-[14px] text-[#141824] placeholder:text-[#94A3B8] outline-none"
                  />
                </div>
              </div>

              {/* Field — Kata Sandi */}
              <div>
                <label
                  htmlFor="login-password"
                  className="block text-[10.5px] font-bold tracking-[0.1em] text-[#334155] uppercase"
                >
                  Kata Sandi
                </label>
                <div
                  className={`relative mt-1.5 flex h-[46px] items-center rounded-none border bg-[#F8FAFC] transition-colors ${
                    focusedField === "password"
                      ? "border-[#17365D] bg-white"
                      : "border-[#E2E8F0] hover:border-[#CBD5E1]"
                  }`}
                >
                  <Lock className="ml-3.5 h-4 w-4 shrink-0 text-[#64748B]" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={4}
                    autoComplete="current-password"
                    placeholder="••••••••••"
                    value={password}
                    onFocus={() => setFocusedField("password")}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-full w-full bg-transparent px-3 pr-10 text-[14px] text-[#141824] placeholder:tracking-[0.18em] placeholder:text-[#94A3B8] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    className="absolute right-2.5 rounded-none p-1.5 text-[#475569] transition hover:bg-[#E2E8F0]/60 hover:text-[#17365D]"
                  >
                    {showPassword ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Options Row */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={rememberMe}
                  onClick={() => setRememberMe((v) => !v)}
                  className="inline-flex items-center gap-2 text-[#475569] transition hover:text-[#141824]"
                >
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-none transition ${
                      rememberMe
                        ? "bg-[#17365D] text-white"
                        : "border border-[#CBD5E1] bg-white text-transparent"
                    }`}
                  >
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                  <span className="font-medium">Ingat sesi di perangkat ini</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowHelp((v) => !v)}
                  className="font-semibold text-[#17365D] transition hover:text-[#D45D18]"
                >
                  Lupa kata sandi?
                </button>
              </div>

              {showHelp && (
                <p className="rounded-none border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs leading-relaxed text-[#475569]">
                  Hubungi Admin Teknis KOMPAK untuk pengaturan ulang akun
                  {demoEnabled ? ", atau gunakan tombol Akses Cepat (SIMULASI) di bawah ini." : "."}
                </p>
              )}

              {/* Flat Sharp Primary CTA Button — Zero Shadow */}
              <button
                type="submit"
                disabled={busyId !== null}
                className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-none bg-[#D45D18] text-xs font-bold tracking-[0.15em] text-white uppercase shadow-none transition-colors hover:bg-[#BC4E10] focus:outline-none focus:ring-2 focus:ring-[#D45D18]/35 disabled:opacity-60"
              >
                {busyId === "form" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>MEMUAT</span>
                  </>
                ) : (
                  <>
                    <span>MASUK KE PANEL</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            {/* Quick Role Access (SIMULASI) */}
            {demoEnabled && accounts.length > 0 && (
              <div className="mt-7">
                <div className="flex items-center gap-3">
                  <span className="h-px flex-1 bg-[#E2E8F0]" aria-hidden="true" />
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold tracking-[0.14em] text-[#64748B] uppercase">
                      Akses Cepat
                    </span>
                    <span className="rounded-none border border-[#FCD9BD] bg-[#FFF1E6] px-1.5 py-0.5 text-[9.5px] font-bold tracking-[0.1em] text-[#C85312]">
                      SIMULASI
                    </span>
                  </div>
                  <span className="h-px flex-1 bg-[#E2E8F0]" aria-hidden="true" />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {ROLE_ORDER.map((role) => {
                    const rv = ROLE_VISUAL[role];
                    const list = accounts.filter((a) => a.role === role);
                    if (list.length === 0) return null;
                    const singleBusy = list.length === 1 && busyId === list[0].id;
                    const isExpanded = expandedRole === role;

                    return (
                      <button
                        key={role}
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => handleRoleCircleClick(role)}
                        title={`${rv.label} — ${rv.tagline}`}
                        className="group flex flex-col overflow-hidden rounded-none border bg-white text-center transition-colors hover:border-[#17365D]/40 disabled:opacity-60"
                        style={{
                          borderColor: isExpanded ? rv.color : "#E2E8F0",
                          backgroundColor: isExpanded ? `${rv.soft}85` : "#FFFFFF",
                        }}
                      >
                        <span className="flex w-full flex-col items-center gap-1.5 px-2 py-2.5">
                          <span
                            className="flex h-[54px] w-[54px] items-end justify-center overflow-hidden rounded-lg p-1 transition-colors"
                            style={{ backgroundColor: rv.soft }}
                          >
                            {singleBusy ? (
                              <Loader2 className="my-auto h-5 w-5 animate-spin" style={{ color: rv.color }} />
                            ) : (
                              <Maskot nama={role} tinggi={46} />
                            )}
                          </span>
                          <span className="leading-tight">
                            <span className="block text-xs font-bold text-[#1E293B]">{rv.label}</span>
                            <span className="mt-0.5 block text-[10px] font-medium text-[#64748B]">
                              {ROLE_SCOPE_SHORT[role]}
                            </span>
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Clean Sub-Picker Drawer when Pemda or Relawan is clicked */}
                {expandedRole && expandedVisual && expandedList.length > 1 && (
                  <div
                    className="mt-3.5 rounded-none border p-3.5 text-left"
                    style={{
                      borderColor: `${expandedVisual.color}40`,
                      backgroundColor: `${expandedVisual.soft}70`,
                    }}
                  >
                    <div className="mb-2.5 flex items-center justify-between px-1">
                      <span className="text-xs font-bold" style={{ color: expandedVisual.ink }}>
                        Pilih akun {expandedVisual.label} ({expandedList.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedRole(null)}
                        className="text-[11px] font-medium text-[#64748B] hover:text-[#141824]"
                      >
                        Tutup
                      </button>
                    </div>
                    <div className="grid max-h-60 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                      {expandedList.map((acc) => {
                        const isBusy = busyId === acc.id;
                        const chips = acc.kabNames.map(shortKabName);
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => void demoLogin(acc.id)}
                            className="flex w-full items-center justify-between gap-2 rounded-none border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-left transition-colors hover:border-[#D45D18]/60 disabled:opacity-60"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-[#141824]">{acc.name}</div>
                              <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[#64748B]">
                                <MapPin className="h-3 w-3 shrink-0 text-[#94A3B8]" />
                                <span className="truncate">
                                  {acc.id.includes("prov")
                                    ? `Provinsi Sumbar (${acc.kabNames.length} wilayah)`
                                    : chips.join(", ")}
                                </span>
                              </div>
                            </div>
                            <span className="shrink-0 text-[#94A3B8]">
                              {isBusy ? (
                                <Loader2 className="h-4 w-4 animate-spin text-[#D45D18]" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Peluncur Tur Simulasi Co-Pilot (4 Peran, Cache Only, 0 Ubah DB) */}
            {demoEnabled && (
              <div className="mt-5 border border-[#D4E3F3] bg-[#F7FAFE] p-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-10 shrink-0 items-end justify-center border border-[#D4E3F3] bg-white p-0.5">
                    <Maskot nama="esdm" tinggi={36} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold tracking-wide text-[#17365D] uppercase">
                        Tur Simulasi Co-Pilot
                      </span>
                      <span className="bg-[#EAF3FA] px-1.5 py-0.5 text-[9.5px] font-bold text-[#2563A6]">
                        0 ubah DB
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#64748B]">
                      Maskot memandu penuh alur ESDM → Pemda → Relawan → Admin hanya di cache layar.
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId !== null || copilot.busy}
                    onClick={() => void copilot.startTour({ autoPlay: false })}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 bg-[#17365D] px-3 py-2 text-[11.5px] font-bold text-white transition hover:bg-[#1E4575] disabled:opacity-60"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Mulai Panduan</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId !== null || copilot.busy}
                    onClick={() => void copilot.startTour({ autoPlay: true })}
                    className="inline-flex items-center justify-center gap-1.5 border border-[#D45D18] bg-white px-3 py-2 text-[11.5px] font-bold text-[#B84E12] transition hover:bg-[#FFF7ED] disabled:opacity-60"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Auto-Demo</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
