"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import TarsiusLoader from "@/components/ui/TarsiusLoader";

const ROUTE_LABEL: Array<{ prefix: string; label: string }> = [
  { prefix: "/peta", label: "Menyiapkan peta operasional KOMPAK..." },
  { prefix: "/penugasan", label: "Menyiapkan papan penugasan relawan..." },
  { prefix: "/dasbor", label: "Menyiapkan dasbor pemantauan dan verifikasi..." },
  { prefix: "/relawan", label: "Menyiapkan portal tugas relawan..." },
  { prefix: "/admin", label: "Menyiapkan panel pengaturan KOMPAK..." },
  { prefix: "/masuk", label: "Menuju halaman masuk KOMPAK..." },
];

function labelForPath(path: string): string {
  const hit = ROUTE_LABEL.find((r) => path === r.prefix || path.startsWith(`${r.prefix}/`) || path.startsWith(`${r.prefix}?`));
  return hit ? hit.label : "Menyiapkan halaman KOMPAK...";
}

/**
 * Layar transisi berpindah halaman berbasis klien dengan progress bar kepala tarsius.
 * Berjalan murni di klien sehingga redirect autentikasi server tetap mengirim HTTP 307.
 */
export default function RouteTransitionLoader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams?.toString() ?? ""}`;

  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const [label, setLabel] = useState("Menyiapkan halaman KOMPAK...");

  const prevRouteRef = useRef(routeKey);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const activeRef = useRef(false);

  const clearTimers = () => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  };

  // Deteksi klik pada tautan internal (<a href="/...">) untuk memicu transisi halus
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//") || anchor.target === "_blank" || anchor.hasAttribute("download")) {
        return;
      }
      const nextUrl = new URL(href, window.location.origin);
      const nextKey = `${nextUrl.pathname}?${nextUrl.searchParams.toString()}`;
      if (nextKey === prevRouteRef.current) return;

      clearTimers();
      activeRef.current = true;
      setLabel(labelForPath(nextUrl.pathname));
      setProgress(22);
      setVisible(true);

      timersRef.current.push(
        setTimeout(() => {
          if (activeRef.current) setProgress(58);
        }, 120),
        setTimeout(() => {
          if (activeRef.current) setProgress(82);
        }, 380),
        // Pengaman bila navigasi dibatalkan/gagal
        setTimeout(() => {
          activeRef.current = false;
          setVisible(false);
          setProgress(0);
        }, 6000)
      );
    };

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clearTimers();
    };
  }, []);

  // Saat rute baru selesai dimuat: luncurkan kepala tarsius ke 100% lalu tutup halus
  useEffect(() => {
    if (routeKey === prevRouteRef.current) return;
    prevRouteRef.current = routeKey;
    if (!activeRef.current) return;

    clearTimers();
    activeRef.current = false;
    timersRef.current.push(
      setTimeout(() => setProgress(100), 0),
      setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 280)
    );
  }, [routeKey]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-[#F7F9FC]/95 backdrop-blur-xs transition-opacity duration-200 no-print">
      <TarsiusLoader label={label} progress={progress} />
    </div>
  );
}
