"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Loader2 } from "lucide-react";
import type { AdminSettings } from "@/lib/ops/admin";
import KontakTab from "@/components/admin/KontakTab";
import AkunTab from "@/components/admin/AkunTab";
import TauTab from "@/components/admin/TauTab";
import AuditTab from "@/components/admin/AuditTab";
import IntegrasiTab from "@/components/admin/IntegrasiTab";
import { btnOutline } from "@/components/admin/formAdmin";
import { PolaJaring } from "@/components/ui/PolaJaring";
import { tabAdmin } from "@/components/admin/menuAdmin";

export default function AdminView() {
  const [data, setData] = useState<AdminSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tab = tabAdmin(useSearchParams().get("tab"));

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/pengaturan", { cache: "no-store" });
      const j = await r.json();
      if (r.ok) {
        setData(j);
        setError(null);
      } else setError(j.error || "Gagal memuat.");
    } catch {
      setError("Server tidak dapat dihubungi.");
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  if (!data) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-[#64748B]">
        {error ? (
          <>
            <span className="grid size-14 place-items-center rounded-full bg-[#DC3F3F]/10 text-[#DC3F3F]">
              <AlertTriangle className="size-7" />
            </span>
            <span className="text-[15px] font-semibold text-[#17365D]">{error}</span>
            <button type="button" onClick={() => void load()} className={btnOutline}>
              Coba lagi
            </button>
          </>
        ) : (
          <Loader2 className="size-8 animate-spin text-[#2563A6]" />
        )}
      </div>
    );
  }

  return (
    <div className="relative isolate">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-56"
        style={{ maskImage: "linear-gradient(to bottom, black, transparent)", WebkitMaskImage: "linear-gradient(to bottom, black, transparent)" }}
      >
        <PolaJaring warna="#ADD3E2" skala={0.8} className="opacity-40" />
      </div>
    <div className="mx-auto max-w-[1280px] px-4 py-4 sm:px-6">
      {tab === "kontak" && <KontakTab data={data} onChanged={load} />}
      {tab === "akun" && <AkunTab data={data} onChanged={load} />}
      {tab === "tau" && <TauTab data={data} onChanged={load} />}
      {tab === "integrasi" && <IntegrasiTab />}
      {tab === "audit" && <AuditTab />}
    </div>
    </div>
  );
}
