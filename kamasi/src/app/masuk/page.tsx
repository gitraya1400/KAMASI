import { redirect } from "next/navigation";
import { getOpsSession, loadOpsUser, ROLE_HOME } from "@/lib/auth";
import { getServerConfig } from "@/lib/env";
import { safeNext } from "@/lib/auth-page";
import { DEMO_USERS } from "@/lib/ops/demoUsers";
import LoginPanel, { type DemoAccount } from "@/components/masuk/LoginPanel";

export const dynamic = "force-dynamic";

export default async function MasukPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const session = await getOpsSession();
  if (session) redirect(next && next.startsWith(ROLE_HOME[session.role]) ? next : ROLE_HOME[session.role]);

  const demoEnabled = getServerConfig().demoQuickLogin;
  const accounts: DemoAccount[] = [];
  if (demoEnabled) {
    for (const u of DEMO_USERS) {
      const loaded = await loadOpsUser(u.id);
      if (loaded) accounts.push({ id: u.id, role: u.role, name: u.name, kabNames: loaded.kabNames });
    }
  }

  return <LoginPanel demoEnabled={demoEnabled} accounts={accounts} next={next} />;
}
