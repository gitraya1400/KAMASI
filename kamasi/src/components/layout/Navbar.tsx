"use client";

import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BarChart3, ClipboardList, LogOut, Map, Sparkles, Users, type LucideIcon } from "lucide-react";
import { usePipelineStream } from "@/hooks/usePipelineStream";
import { useOpsAuth, type OpsRole } from "@/components/auth/AuthContext";
import { useCopilot } from "@/components/copilot/CopilotContext";
import { Maskot } from "@/components/ui/Maskot";
import { ROLE_VISUAL, shortKabName } from "@/components/ui/roles";
import { MenuAdmin } from "@/components/admin/menuAdmin";

const NAV_BY_ROLE: Record<OpsRole, Array<{ href: string; label: string; icon: LucideIcon }>> = {
  esdm: [
    { href: "/peta", label: "Peta", icon: Map },
    { href: "/dasbor", label: "Dasbor", icon: BarChart3 },
  ],
  pemda: [
    { href: "/peta", label: "Peta", icon: Map },
    { href: "/penugasan", label: "Penugasan", icon: Users },
    { href: "/dasbor", label: "Dasbor", icon: BarChart3 },
  ],
  relawan: [{ href: "/relawan", label: "Tugas Saya", icon: ClipboardList }],
  admin: [], // menu admin (5 tab) dirender oleh <MenuAdmin />
};

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useOpsAuth();
  const copilot = useCopilot();
  const onLogin = pathname === "/masuk";
  const { status } = usePipelineStream({ enabled: !onLogin && !!user });

  if (onLogin) return null;

  const items = user ? NAV_BY_ROLE[user.role] : [];
  const rv = user ? ROLE_VISUAL[user.role] : null;
  const scopeLabel =
    user && user.kabNames.length > 0
      ? user.kabNames.length > 2
        ? `${user.kabNames.length} wilayah`
        : user.kabNames.map(shortKabName).join(", ")
      : user?.role === "esdm"
        ? "Semua wilayah"
        : null;

  const doLogout = async () => {
    await logout();
    router.replace("/masuk");
    router.refresh();
  };

  return (
    <header
      className={`sticky z-40 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md no-print ${
        copilot.active ? "top-[34px]" : "top-0"
      }`}
    >
      <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <Link
          href={user ? user.home : "/masuk"}
          title="KOMPAK — Koordinasi Operasional Mitigasi dan Penanganan Aksi Kebencanaan"
          className="flex shrink-0 items-center gap-2.5"
        >
          <Image
            src="/images/logo-kompak.png?v=2"
            alt="Logo KOMPAK"
            width={48}
            height={36}
            unoptimized
            priority
            className="h-9 w-auto shrink-0 object-contain"
          />
          <div className="leading-tight">
            <span className="block text-[16px] font-extrabold tracking-tight text-[#17365D]">KOMPAK</span>
            <span className="hidden whitespace-nowrap text-[10px] font-medium text-[#64748B] xl:block">
              Koordinasi Operasional Mitigasi dan Penanganan Aksi Kebencanaan
            </span>
          </div>
        </Link>

        {user?.role === "admin" && (
          <Suspense fallback={null}>
            <MenuAdmin varian="baris" />
          </Suspense>
        )}

        {items.length > 0 && (
          <nav className="flex items-center gap-1">
            {items.map((item) => {
              const active = pathname?.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl px-3 text-[14px] font-semibold transition-colors ${
                    active
                      ? "bg-[#17365D] text-white hover:bg-[#1E4575]"
                      : "text-[#334155] hover:bg-[#EAF3FA] hover:text-[#17365D]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="hidden sm:inline">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        )}

        {user && rv ? (
          <div className="flex items-center gap-2">
            {!copilot.active && (
              <button
                type="button"
                disabled={copilot.busy}
                onClick={() => void copilot.startTour()}
                title="Jalankan simulasi alur lengkap 4 peran dengan Maskot Co-Pilot (tanpa mengubah database)"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#D45D18]/35 bg-[#FFF7ED] px-2.5 py-2 text-xs font-bold text-[#9A3B0E] transition hover:border-[#D45D18] hover:bg-[#FFEDD5] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#D45D18]" />
                <span className="hidden lg:inline">Tur Co-Pilot</span>
              </button>
            )}
            <span
              title={status === "connected" ? "Data tersambung" : status === "connecting" ? "Menyambung" : "Terputus"}
              className={`h-2.5 w-2.5 rounded-full ${
                status === "connected" ? "bg-emerald-500" : status === "connecting" ? "animate-pulse bg-amber-500" : "bg-rose-500"
              }`}
            />
            <div
              className="flex items-center gap-2 rounded-xl border px-2 py-1"
              style={{ borderColor: rv.color + "40", backgroundColor: rv.soft }}
              title={user.name}
            >
              <Maskot nama={user.role} tinggi={26} />
              <div className="hidden leading-tight md:block">
                <div className="text-xs font-bold" style={{ color: rv.ink }}>
                  {rv.label}
                </div>
                {scopeLabel && <div className="max-w-[160px] truncate text-[11px] text-[#52525B]">{scopeLabel}</div>}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void doLogout()}
              title="Keluar atau ganti peran"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs font-semibold text-[#334155] transition hover:border-[#DC3F3F]/40 hover:bg-rose-50 hover:text-[#DC3F3F]"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        ) : (
          <div />
        )}
      </div>
      {user?.role === "admin" && (
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:hidden">
          <Suspense fallback={null}>
            <MenuAdmin varian="gulir" />
          </Suspense>
        </div>
      )}
    </header>
  );
}
