"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, BookOpen, MessageSquareText, ShieldCheck } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Situasi & Peta Sumbar", icon: Activity },
  { href: "/simulator", label: "Simulator Kamasi (WA)", icon: MessageSquareText },
  { href: "/dashboard", label: "Ruang Kerja Staf", icon: ShieldCheck },
  { href: "/metodologi", label: "Metodologi & API", icon: BookOpen },
];

export default function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-slate-950 font-black text-base shadow">
            K
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-white">KAMASI</span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 border border-slate-700">
                Pilot Sumbar
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-none">
              Kabar MAGMA Siaga • Pendamping Informasi Geohazard
            </p>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-1.5">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-amber-500 text-slate-950 shadow-sm"
                    : "text-slate-300 hover:bg-slate-800/80 hover:text-white border border-transparent hover:border-slate-700"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
