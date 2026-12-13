"use client";

import { usePathname } from "next/navigation";

export default function AppFooter() {
  const pathname = usePathname();
  if (pathname === "/masuk" || pathname === "/peta") return null;

  return (
    <footer className="border-t border-[#E6E4DF] bg-white py-4 text-xs text-[#64646E] no-print">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
        <div>
          <span className="font-semibold text-[#141417]">KOMPAK</span> (Koordinasi Operasional Mitigasi dan Penanganan Aksi Kebencanaan). Sumber data:{" "}
          <span className="font-medium text-[#27272A]">
            MAGMA Indonesia, PVMBG (Badan Geologi, Kementerian ESDM)
          </span>
        </div>
        <div>
          KOMPAK bukan kanal peringatan resmi PVMBG dan tidak menerbitkan atau mengubah status bencana.
        </div>
      </div>
    </footer>
  );
}

