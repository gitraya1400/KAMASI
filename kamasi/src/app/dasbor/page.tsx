import { requirePage } from "@/lib/auth-page";
import DasborView from "@/components/dasbor/DasborView";

export const dynamic = "force-dynamic";

export default async function DasborPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requirePage(["esdm", "pemda"]);
  const { tab } = await searchParams;
  return <DasborView initialTab={tab === "verifikasi" || tab === "bukti" ? tab : "waktu"} />;
}
