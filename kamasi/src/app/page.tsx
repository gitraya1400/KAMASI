import { redirect } from "next/navigation";
import { getOpsSession, ROLE_HOME } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getOpsSession();
  redirect(session ? ROLE_HOME[session.role] : "/masuk");
}
