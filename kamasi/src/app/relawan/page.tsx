import { requirePage } from "@/lib/auth-page";
import RelawanPortal from "@/components/relawan/RelawanPortal";

export const dynamic = "force-dynamic";

export default async function RelawanPage({ searchParams }: { searchParams: Promise<{ tugas?: string }> }) {
  const { tugas } = await searchParams;
  const focus = tugas && /^[\w-]{1,64}$/.test(tugas) ? tugas : null;
  // Tautan lapor dari pesan WA membawa ?tugas=…; tamu diarahkan masuk lalu kembali ke sini
  await requirePage(["relawan"], focus ? `/relawan?tugas=${focus}` : "/relawan");
  return <RelawanPortal focusTugas={focus} />;
}
