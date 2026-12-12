"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Clock, History, Loader2, PhoneCall, UsersRound } from "lucide-react";
import type { AdminSettings } from "@/lib/ops/admin";
import KontakTab from "@/components/admin/KontakTab";
import AkunTab from "@/components/admin/AkunTab";
import TauTab from "@/components/admin/TauTab";
import AuditTab from "@/components/admin/AuditTab";

type Tab = "kontak" | "akun" | "tau" | "audit";

export default function AdminView() {
  const [data, setData] = useState<AdminSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("kontak");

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
      <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-[#71717A]">
        {error ? (
          <>
            <AlertTriangle className="h-8 w-8 text-rose-500" />
            <span className="font-semibold">{error}</span>
          </>
        ) : (
          <Loader2 className="h-8 w-8 animate-spin" />
        )}
      </div>
    );
  }

  const tanpaWa = data.akun.filter((a) => a.role === "relawan" && !a.waNumber).length;
  const tabs: Array<{ id: Tab; label: string; icon: typeof Clock; badge?: number }> = [
    { id: "kontak", label: "Kontak daerah", icon: PhoneCall, badge: data.kontak.filter((k) => k.active).length },
    { id: "akun", label: "Wilayah & WA", icon: UsersRound, badge: tanpaWa || undefined },
    { id: "tau", label: "Batas waktu", icon: Clock },
    { id: "audit", label: "Jejak audit", icon: History },
  ];

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-4 sm:px-6">
      <div className="mb-4 flex flex-wrap rounded-2xl border border-[#E6E4DF] bg-white p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition sm:px-4 ${
              tab === t.id ? "bg-[#141417] text-white" : "text-[#52525B] hover:bg-[#FAF9F7]"
            }`}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
            {t.badge !== undefined && (
              <span
                className={`rounded-full px-1.5 text-xs tabular-nums ${
                  tab === t.id ? "bg-white/20" : t.id === "akun" ? "bg-[#FEF3C7] text-[#92400E]" : "bg-[#F4F4F5] text-[#52525B]"
                }`}
              >
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === "kontak" && <KontakTab data={data} onChanged={load} />}
      {tab === "akun" && <AkunTab data={data} onChanged={load} />}
      {tab === "tau" && <TauTab data={data} onChanged={load} />}
      {tab === "audit" && <AuditTab />}
    </div>
  );
}
