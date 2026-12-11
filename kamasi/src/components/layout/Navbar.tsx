"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Flame,
  Layers,
  LogIn,
  LogOut,
  Users,
} from "lucide-react";
import { usePipelineStream } from "@/hooks/usePipelineStream";
import { useOpsAuth } from "@/components/auth/AuthContext";

const NAV_ITEMS = [
  { href: "/", label: "Komando", tag: "Peta", icon: Activity },
  { href: "/lembar", label: "Lembar & T1–T3", tag: "F1·F2", icon: ClipboardCheck },
  { href: "/prioritas", label: "Prioritas & Brief", tag: "F4·F7", icon: Layers },
  { href: "/lapangan", label: "Lapangan & Kolaborasi", tag: "F3·F5", icon: Users },
  { href: "/dasbor", label: "Dasbor ESDM", tag: "F6·M1–M6", icon: BarChart3 },
  { href: "/metodologi", label: "Metodologi", tag: "Docs", icon: BookOpen },
];

export default function Navbar() {
  const pathname = usePathname();
  const { status } = usePipelineStream();
  const { user, logout, openLoginModal } = useOpsAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-[#E6E4DF] bg-white/90 backdrop-blur-md no-print">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#E86C24] to-[#B0450E] text-white shadow-sm">
            <Flame className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold tracking-tight text-[#141417]">SIAGA OPS</span>
              <span className="rounded border border-[#F6C8A6] bg-[#FFF1E6] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#C85312]">
                Mitigasi Geologi
              </span>
            </div>
            <div className="text-[10px] text-[#787882]">ESDM ↔ Pemda ↔ Relawan · T0–T3</div>
          </div>
        </Link>

        {/* Nav Links */}
        <nav className="flex flex-wrap items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border border-[#F5C29B] bg-[#FFF1E6] text-[#C85312]"
                    : "border border-transparent text-[#52525B] hover:border-[#E6E4DF] hover:bg-[#FAF9F7] hover:text-[#141417]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                <span
                  className={`hidden rounded px-1 py-0.5 text-[9px] font-mono xl:inline ${
                    active ? "bg-[#E86C24]/15 text-[#B5470E]" : "bg-[#F0EFEA] text-[#787882]"
                  }`}
                >
                  {item.tag}
                </span>
              </Link>
            );
          })}
        </nav>

        {/* Right Controls: SSE Status + RBAC Auth */}
        <div className="flex items-center gap-2">
          <div
            title="Status koneksi real-time SSE /api/stream"
            className="hidden items-center gap-1.5 rounded-full border border-[#E6E4DF] bg-[#FAF9F7] px-2.5 py-1 text-[11px] text-[#52525B] sm:inline-flex"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                status === "connected"
                  ? "bg-emerald-500"
                  : status === "connecting"
                  ? "bg-amber-500 animate-pulse"
                  : "bg-rose-500"
              }`}
            />
            <span>{status === "connected" ? "SSE Live" : status === "connecting" ? "Menyambung" : "Terputus"}</span>
          </div>

          {user ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={openLoginModal}
                className="inline-flex items-center gap-2 rounded-xl border border-[#E6E4DF] bg-[#FAF9F7] px-2.5 py-1.5 text-xs hover:border-[#E86C24]/50"
                title="Ganti peran akun demo"
              >
                <span className="rounded bg-[#FFF1E6] border border-[#F6C8A6] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#C85312]">
                  {user.role}
                </span>
                <span className="hidden max-w-[130px] truncate font-medium text-[#27272A] md:inline">
                  {user.name}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                title="Keluar sesi"
                className="rounded-xl border border-[#E6E4DF] bg-white p-1.5 text-[#71717A] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={openLoginModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D45D18] px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#E86C24]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Masuk Peran</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
