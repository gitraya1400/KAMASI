import { redirect } from "next/navigation";
import { getOpsSession, loadOpsUsersByIds, resolvePostLoginPath } from "@/lib/auth";
import { getServerConfig } from "@/lib/env";
import { safeNext } from "@/lib/auth-page";
import { DEMO_USERS } from "@/lib/ops/demoUsers";
import LoginPanel, { type DemoAccount } from "@/components/masuk/LoginPanel";

export const dynamic = "force-dynamic";

export default async function MasukPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const session = await getOpsSession();
  if (session) redirect(resolvePostLoginPath(session.role, next));

  const demoEnabled = getServerConfig().demoQuickLogin;
  const accounts: DemoAccount[] = [];
  if (demoEnabled) {
    const loadedMap = await loadOpsUsersByIds(DEMO_USERS.map((u) => u.id));
    for (const u of DEMO_USERS) {
      const loaded = loadedMap.get(u.id);
      if (loaded) {
        accounts.push({
          id: u.id,
          email: loaded.email,
          role: u.role,
          name: loaded.name,
          institution: loaded.institution,
          kabNames: loaded.kabNames,
        });
      }
    }
  }

  return <LoginPanel demoEnabled={demoEnabled} accounts={accounts} next={next} />;
}
