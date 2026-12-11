"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { KeyRound, Shield, UserCheck, Users, X } from "lucide-react";

export type OpsRole = "esdm" | "pemda" | "relawan" | "admin";

export interface OpsUser {
  id: string;
  email: string;
  name: string;
  role: OpsRole;
  institution: string;
  scopeKab: string[];
}

interface AuthContextValue {
  user: OpsUser | null;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
  openLoginModal: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEMO_ACCOUNTS: Array<{
  roleLabel: string;
  email: string;
  desc: string;
  badgeColor: string;
}> = [
  {
    roleLabel: "ESDM / Pos PGA",
    email: "esdm.pvmbg@siagaops.local",
    desc: "Dasbor T0–T3, Verifikasi F3, Simulasi Lembar, M1–M6 & Audit",
    badgeColor: "text-[#C85312] border-[#F6C8A6] bg-[#FFF1E6]",
  },
  {
    roleLabel: "Pemda Kab. Agam & Bukittinggi",
    email: "pemda.agam@siagaops.local",
    desc: "Konfirmasi T1–T3 (Marapi/Agam), Kolaborasi F5, Ringkasan F7",
    badgeColor: "text-emerald-700 border-emerald-200 bg-emerald-50",
  },
  {
    roleLabel: "Pemda Tanah Datar & Padang",
    email: "pemda.tanahdatar@siagaops.local",
    desc: "Konfirmasi T1–T3 (X Koto, Solok, Sitinjau Lauik), Kolaborasi F5",
    badgeColor: "text-emerald-700 border-emerald-200 bg-emerald-50",
  },
  {
    roleLabel: "Relawan & Komunitas Sumbar",
    email: "relawan.sumbar@siagaops.local",
    desc: "Kirim Laporan Lapangan F3 (+Foto anti-EXIF) & Tawaran F5",
    badgeColor: "text-amber-800 border-amber-200 bg-amber-50",
  },
];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<OpsUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [email, setEmail] = useState("esdm.pvmbg@siagaops.local");
  const [password, setPassword] = useState("siaga-ops-2026");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshAuth = useCallback(async () => {
    try {
      const r = await fetch("/api/auth/me", { cache: "no-store" });
      if (r.ok) {
        const d = (await r.json()) as { authenticated: boolean; user: OpsUser | null };
        setUser(d.authenticated ? d.user : null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ authenticated: boolean; user: OpsUser | null }>) : null))
      .then((d) => {
        if (active && d) {
          setUser(d.authenticated ? d.user : null);
        }
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const resp = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await resp.json()) as { ok?: boolean; user?: OpsUser; error?: string };
      if (!resp.ok || !data.user) {
        setError(data.error || "Gagal masuk. Periksa email dan kata sandi.");
      } else {
        setUser(data.user);
        setModalOpen(false);
      }
    } catch {
      setError("Gagal terhubung ke server autentikasi.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        refreshAuth,
        logout,
        openLoginModal: () => {
          setError(null);
          setModalOpen(true);
        },
      }}
    >
      {children}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm no-print">
          <div className="w-full max-w-lg rounded-2xl border border-[#E6E4DF] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#F6C8A6] bg-[#FFF1E6] px-2.5 py-0.5 text-[11px] font-semibold text-[#C85312]">
                  <KeyRound className="h-3 w-3" />
                  Akses Berbasis Peran (RBAC)
                </div>
                <h2 className="mt-2 text-lg font-bold text-[#141417]">
                  Masuk ke Ruang Operasional SIAGA OPS
                </h2>
                <p className="mt-0.5 text-xs text-[#64646E]">
                  Pilih salah satu akun contoh (SIMULASI) di bawah atau masukkan kredensial terdaftar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-[#E6E4DF] bg-[#FAF9F7] p-1.5 text-[#71717A] hover:text-[#141417]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const selected = email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword("siaga-ops-2026");
                      setError(null);
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      selected
                        ? "border-[#D45D18] bg-[#FFF7F1]"
                        : "border-[#EAE7E1] bg-[#FAF9F7] hover:border-[#D4D0C8]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${acc.badgeColor}`}>
                        {acc.roleLabel}
                      </span>
                      {acc.email.startsWith("esdm") ? (
                        <Shield className="h-3.5 w-3.5 text-[#D45D18]" />
                      ) : acc.email.startsWith("pemda") ? (
                        <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Users className="h-3.5 w-3.5 text-amber-600" />
                      )}
                    </div>
                    <div className="mt-1.5 font-mono text-[11px] font-medium text-[#141417] truncate">
                      {acc.email}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug text-[#64646E]">{acc.desc}</div>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleLogin} className="mt-4 space-y-3 border-t border-[#ECEAE4] pt-4">
              <div>
                <label className="block text-xs font-medium text-[#3F3F46]">Email Terdaftar</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DDDAD3] bg-[#FAF9F7] px-3 py-2 text-sm text-[#141417] outline-none focus:border-[#D45D18] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3F3F46]">Kata Sandi</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DDDAD3] bg-[#FAF9F7] px-3 py-2 text-sm text-[#141417] outline-none focus:border-[#D45D18] focus:bg-white"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#E6E4DF] bg-[#FAF9F7] px-4 py-2 text-xs font-medium text-[#52525B] hover:text-[#141417]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#D45D18] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E86C24] disabled:opacity-50"
                >
                  {submitting ? "Memverifikasi..." : "Masuk & Aktifkan Sesi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useOpsAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useOpsAuth harus digunakan di dalam AuthProvider.");
  return ctx;
}
