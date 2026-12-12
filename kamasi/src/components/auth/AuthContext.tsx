"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type OpsRole = "esdm" | "pemda" | "relawan" | "admin";

export interface OpsUser {
  id: string;
  email: string;
  name: string;
  role: OpsRole;
  institution: string;
  kabScope: string[];
  kabNames: string[];
  home: string;
}

interface AuthContextValue {
  user: OpsUser | null;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchMe(): Promise<OpsUser | null> {
  const r = await fetch("/api/auth/me", { cache: "no-store" });
  if (!r.ok) return null;
  const d = (await r.json()) as { authenticated: boolean; user: OpsUser | null };
  return d.authenticated ? d.user : null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<OpsUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    try {
      setUser(await fetchMe());
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchMe()
      .then((u) => active && setUser(u))
      .catch(() => active && setUser(null))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, loading, refreshAuth, logout }}>{children}</AuthContext.Provider>;
}

export function useOpsAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useOpsAuth harus digunakan di dalam AuthProvider.");
  return ctx;
}
