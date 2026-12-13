"use client";

import type { ReactNode } from "react";
import { Maskot } from "@/components/ui/Maskot";
import { btnOutline } from "@/components/admin/formAdmin";

/** Isi keadaan kosong: maskot berteropong yang sedang mencari. */
export function TidakDitemukan({ judul, children }: { judul: string; children?: ReactNode }) {
  return (
    <>
      <Maskot nama="esdm" tinggi={128} />
      <div>
        <p className="text-[17px] font-bold text-[#17365D]">{judul}</p>
        <p className="mt-0.5 text-[14px] text-[#64748B]">Coba ganti saringan atau kata pencarian</p>
      </div>
      {children}
    </>
  );
}

/** Data gagal dimuat: maskot admin berheadset dan tombol coba lagi. */
export function GagalMuat({ pesan, onCoba }: { pesan: string; onCoba: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-4 text-center">
      <Maskot nama="admin" tinggi={152} />
      <p className="text-[17px] font-bold text-[#17365D]">{pesan}</p>
      <button type="button" onClick={onCoba} className={btnOutline}>
        Coba lagi
      </button>
    </div>
  );
}
