import { requirePage } from "@/lib/auth-page";
import AdminView from "@/components/admin/AdminView";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requirePage(["admin"], "/admin");
  return <AdminView />;
}
