"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, ChevronDown, Flame, Inbox, Loader2, Megaphone, Send, Wrench } from "lucide-react";
import { useOpsAuth, type OpsRole, type OpsUser } from "@/components/auth/AuthContext";
import { ROLE_VISUAL, shortKabName } from "@/components/ui/roles";

export interface DemoAccount {
  id: string;
  role: OpsRole;
  name: string;
  kabNames: string[];
}

const ROLE_ORDER: OpsRole[] = ["esdm", "pemda", "relawan", "admin"];

const FLOW = [
  { icon: Megaphone, label: "Terbit", color: "#D45D18" },
  { icon: Inbox, label: "Diterima", color: "#D97706" },
  { icon: Wrench, label: "Ditindaklanjuti", color: "#0F8A5F" },
  { icon: CheckCheck, label: "Selesai", color: "#2563EB" },
];

export default function LoginPanel({ demoEnabled, accounts, next = null }: { demoEnabled: boolean; accounts: DemoAccount[]; next?: string | null }) {
  const router = useRouter();
  const { refreshAuth } = useOpsAuth();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(!demoEnabled);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const finish = async (resp: Response) => {
    const data = (await resp.json().catch(() => ({}))) as { user?: OpsUser; error?: string };
    if (!resp.ok || !data.user) {
      setError(data.error || "Gagal masuk.");
      return;
    }
    await refreshAuth();
    // Kembali ke tujuan semula (mis. tautan lapor dari WA) hanya bila itu halaman milik peran ini
    router.replace(next && next.startsWith(data.user.home) ? next : data.user.home);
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
      setError("Server tidak dapat dihubungi.");
    } finally {
      setBusyId(null);
    }
  };

  const formLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId("form");
    setError(null);
    try {
      await finish(
        await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        })
      );
    } catch {
      setError("Server tidak dapat dihubungi.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_1.25fr] lg:py-16">
      {/* Hero */}
      <section className="flex flex-col justify-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E86C24] to-[#9A3B0E] text-white shadow-lg">
          <Flame className="h-8 w-8" />
        </div>
        <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-[#141417] sm:text-5xl">SIAGA OPS</h1>
        <p className="mt-2 text-lg text-[#52525B]">Rekomendasi resmi sampai tindakan di lapangan.</p>

        <ol className="mt-8 flex items-center gap-1">
          {FLOW.map((step, i) => (
            <li key={step.label} className="flex items-center gap-1">
              <div className="flex flex-col items-center gap-1.5">
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-full text-white shadow-sm"
                  style={{ backgroundColor: step.color }}
                >
                  <step.icon className="h-5 w-5" />
                </div>
                <span className="text-xs font-semibold text-[#3F3F46]">{step.label}</span>
              </div>
              {i < FLOW.length - 1 && <div className="mb-6 h-0.5 w-6 rounded bg-[#D4D0C8] sm:w-10" />}
            </li>
          ))}
        </ol>
      </section>

      {/* Pemilih peran */}
      <section className="siaga-panel p-5 sm:p-6">
        {demoEnabled && (
          <>
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#141417]">Masuk sebagai</h2>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold tracking-wide text-amber-800">
                SIMULASI
              </span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {ROLE_ORDER.map((role) => {
                const v = ROLE_VISUAL[role];
                const list = accounts.filter((a) => a.role === role);
                if (list.length === 0) return null;
                const single = list.length === 1 ? list[0] : null;
                const Icon = v.icon;
                const body = (
                  <>
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: v.color }}
                      >
                        {single && busyId === single.id ? (
                          <Loader2 className="h-6 w-6 animate-spin" />
                        ) : (
                          <Icon className="h-6 w-6" />
                        )}
                      </div>
                      <div>
                        <div className="text-lg font-bold" style={{ color: v.ink }}>
                          {v.label}
                        </div>
                        <div className="text-sm text-[#64646E]">{v.tagline}</div>
                      </div>
                    </div>
                    {!single && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {list.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => void demoLogin(a.id)}
                            title={a.name}
                            className="inline-flex items-center gap-1 rounded-full border bg-white px-3 py-1 text-sm font-medium transition hover:shadow-sm disabled:opacity-60"
                            style={{ borderColor: v.color + "55", color: v.ink }}
                          >
                            {busyId === a.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            {a.id.includes("prov")
                              ? "Provinsi Sumbar (19 wilayah)"
                              : a.kabNames.length > 3
                                ? `${a.kabNames.length} wilayah`
                                : a.kabNames.map(shortKabName).join(" · ")}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                );
                return single ? (
                  <button
                    key={role}
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void demoLogin(single.id)}
                    className="rounded-2xl border-2 p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60"
                    style={{ borderColor: v.color + "40", backgroundColor: v.soft }}
                  >
                    {body}
                  </button>
                ) : (
                  <div
                    key={role}
                    className="rounded-2xl border-2 p-4"
                    style={{ borderColor: v.color + "40", backgroundColor: v.soft }}
                  >
                    {body}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className={demoEnabled ? "mt-5 border-t border-[#ECEAE4] pt-4" : ""}>
          {demoEnabled && (
            <button
              type="button"
              onClick={() => setShowForm((s) => !s)}
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#52525B] hover:text-[#141417]"
            >
              Masuk dengan email
              <ChevronDown className={`h-4 w-4 transition ${showForm ? "rotate-180" : ""}`} />
            </button>
          )}
          {showForm && (
            <form onSubmit={formLogin} className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <input
                type="email"
                required
                autoComplete="username"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rounded-xl border border-[#DDDAD3] bg-[#FAF9F7] px-3 py-2.5 text-sm outline-none focus:border-[#D45D18] focus:bg-white"
              />
              <input
                type="password"
                required
                autoComplete="current-password"
                placeholder="Kata sandi"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="rounded-xl border border-[#DDDAD3] bg-[#FAF9F7] px-3 py-2.5 text-sm outline-none focus:border-[#D45D18] focus:bg-white"
              />
              <button
                type="submit"
                disabled={busyId !== null}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D45D18] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#E86C24] disabled:opacity-60"
              >
                {busyId === "form" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Masuk
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
