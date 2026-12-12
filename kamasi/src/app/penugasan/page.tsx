import { requirePage } from "@/lib/auth-page";
import PenugasanBoard from "@/components/penugasan/PenugasanBoard";

export const dynamic = "force-dynamic";

export default async function PenugasanPage() {
  await requirePage(["pemda"], "/penugasan");
  return <PenugasanBoard />;
}
