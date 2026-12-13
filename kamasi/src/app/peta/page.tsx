import { requirePage } from "@/lib/auth-page";
import PetaView from "@/components/peta/PetaView";

export const dynamic = "force-dynamic";

export default async function PetaPage() {
  const session = await requirePage(["esdm", "pemda"]);
  return (
    <PetaView
      role={session.role as "esdm" | "pemda"}
      scopeNames={session.kabNames}
    />
  );
}
