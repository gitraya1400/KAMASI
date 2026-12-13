"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { BellRing, History, PhoneCall, UsersRound, Workflow, type LucideIcon } from "lucide-react";

/* Menu halaman Admin. Tab aktif disimpan di URL (?tab=…) agar navbar dan isi halaman selalu sejalan. */

export type TabAdmin = "kontak" | "akun" | "tau" | "integrasi" | "audit";

export const MENU_ADMIN: Array<{ id: TabAdmin; label: string; icon: LucideIcon }> = [
  { id: "kontak", label: "Kontak daerah", icon: PhoneCall },
  { id: "akun", label: "Wilayah & WA", icon: UsersRound },
  { id: "tau", label: "Eskalasi", icon: BellRing },
  { id: "integrasi", label: "Integrasi data", icon: Workflow },
  { id: "audit", label: "Jejak audit", icon: History },
];

export const tabAdmin = (v: string | null | undefined): TabAdmin => (MENU_ADMIN.some((m) => m.id === v) ? (v as TabAdmin) : "kontak");

export const hrefTabAdmin = (id: TabAdmin) => (id === "kontak" ? "/admin" : `/admin?tab=${id}`);

/** Menu admin di navbar: "baris" sebaris dengan logo (layar lebar), "gulir" baris kedua yang bisa digeser (layar kecil). */
export function MenuAdmin({ varian }: { varian: "baris" | "gulir" }) {
  const pathname = usePathname();
  const sp = useSearchParams();
  const aktif = pathname === "/admin" ? tabAdmin(sp.get("tab")) : null;
  const navRef = useRef<HTMLElement>(null);

  // Di layar kecil, geser menu agar tab aktif berada di tengah (hanya saat tab berganti)
  useEffect(() => {
    const nav = navRef.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (varian !== "gulir" || !nav || !el) return;
    const n = nav.getBoundingClientRect();
    const e = el.getBoundingClientRect();
    nav.scrollBy({ left: e.left + e.width / 2 - (n.left + n.width / 2) });
  }, [aktif, varian]);

  return (
    <nav
      ref={navRef}
      aria-label="Menu admin"
      className={
        varian === "baris"
          ? "hidden items-center gap-1 lg:flex"
          : "-mx-4 flex gap-1 overflow-x-auto px-4 pb-2.5 sm:-mx-6 sm:px-6 lg:hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      }
    >
      {MENU_ADMIN.map((m) => {
        const on = aktif === m.id;
        return (
          <Link
            key={m.id}
            href={hrefTabAdmin(m.id)}
            aria-current={on ? "page" : undefined}
            className={`inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3 text-[14px] font-semibold transition-colors ${
              on ? "bg-[#17365D] text-white" : "text-[#334155] hover:bg-[#EAF3FA] hover:text-[#17365D]"
            }`}
          >
            <m.icon className="size-4" />
            {m.label}
          </Link>
        );
      })}
    </nav>
  );
}
