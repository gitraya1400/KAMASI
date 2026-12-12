import { redirect } from "next/navigation";
import { getOpsSession, ROLE_HOME, type OpsRole, type OpsSession } from "@/lib/auth";

/** Tujuan setelah masuk hanya boleh path lokal (bukan //host atau URL lain). */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  return next.slice(0, 300);
}

/**
 * Penjaga halaman (Server Component). Belum masuk -> /masuk (membawa `next` bila diberikan,
 * mis. tautan lapor dari pesan WA). Peran tidak sesuai -> halaman awal peran tersebut.
 */
export async function requirePage(roles: OpsRole[], next?: string): Promise<OpsSession> {
  const session = await getOpsSession();
  if (!session) {
    const n = safeNext(next);
    redirect(n ? `/masuk?next=${encodeURIComponent(n)}` : "/masuk");
  }
  if (!roles.includes(session.role)) redirect(ROLE_HOME[session.role]);
  return session;
}
