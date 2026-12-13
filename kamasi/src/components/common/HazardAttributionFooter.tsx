import { fmtDateTime } from "@/components/ui/tokens";

interface Props {
  /** Waktu terakhir data status diambil dari MAGMA (ISO) */
  fetchedAt: string | null;
  mode: "live" | "snapshot";
  /** True bila data sudah bukan data terkini (snapshot, atau live yang lama tidak diperbarui) */
  stale: boolean;
}

/** Atribusi wajib panitia untuk tampilan informasi kebencanaan: sumber, waktu data, dan batas kewenangan. */
export default function HazardAttributionFooter({ fetchedAt, mode, stale }: Props) {
  return (
    <div className="max-w-[340px] rounded-lg border border-[#E2E8F0] bg-white/95 px-2.5 py-1.5 text-[11px] leading-snug text-[#475569] shadow-xs backdrop-blur-xs">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <span className="font-bold text-[#17365D]">MAGMA Indonesia, PVMBG</span>
        <span>Data per {fmtDateTime(fetchedAt)} WIB</span>
        {stale && (
          <span className="rounded-md bg-[#FFF1E6] px-1.5 py-0.5 text-[10px] font-bold text-[#C85312]">
            {mode === "snapshot" ? "Snapshot, bukan data terkini" : "Bukan data terkini"}
          </span>
        )}
      </div>
      <div className="mt-0.5 text-[10.5px] text-[#64748B]">Bukan kanal peringatan resmi PVMBG</div>
    </div>
  );
}
