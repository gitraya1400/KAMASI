"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BarChart3, ClipboardList, Flame, LogOut, Map, Settings2, Users, type LucideIcon } from "lucide-react";
import { usePipelineStream } from "@/hooks/usePipelineStream";
import { useOpsAuth, type OpsRole } from "@/components/auth/AuthContext";
import { ROLE_VISUAL, shortKabName } from "@/components/ui/roles";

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
  admin: [{ href: "/admin", label: "Pengaturan", icon: Settings2 }],
};

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useOpsAuth();
  const onLogin = pathname === "/masuk";
  const { status } = usePipelineStream({ enabled: !onLogin && !!user });

  if (onLogin) return null;

  const items = user ? NAV_BY_ROLE[user.role] : [];
  const rv = user ? ROLE_VISUAL[user.role] : null;
  const scopeLabel =
    user && user.kabNames.length > 0
      ? user.kabNames.length > 2
        ? `${user.kabNames.length} wilayah`
        : user.kabNames.map(shortKabName).join(" · ")
      : user?.role === "esdm"
        ? "Semua wilayah"
        : null;

  const doLogout = async () => {
    await logout();
    router.replace("/masuk");
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E6E4DF] bg-white/90 backdrop-blur-md no-print">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <Link href={user ? user.home : "/masuk"} className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#E86C24] to-[#9A3B0E] text-white shadow-sm">
            <Flame className="h-5 w-5" />
          </div>
          <span className="text-base font-extrabold tracking-tight text-[#141417]">SIAGA OPS</span>
        </Link>

        {items.length > 0 && (
          <nav className="flex items-center gap-1">
            {items.map((item) => {
              const active = pathname?.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition ${
                    active ? "text-white shadow-sm" : "text-[#52525B] hover:bg-[#F3F1EC] hover:text-[#141417]"
                  }`}
                  style={active && rv ? { backgroundColor: rv.color } : undefined}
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
              <rv.icon className="h-4 w-4" style={{ color: rv.color }} />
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6E4DF] bg-white px-2.5 py-2 text-xs font-semibold text-[#52525B] transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        ) : (
          <div />
        )}
      </div>
    </header>
  );
}
