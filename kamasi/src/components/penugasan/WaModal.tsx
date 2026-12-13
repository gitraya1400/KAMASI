"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, ExternalLink, UserRoundSearch, X } from "lucide-react";
import { WhatsAppIcon } from "@/components/ui/bits";

const WA_GREEN = "#25D366";

/** Tebal ala WhatsApp (*teks*) untuk pratinjau; teks lain ditampilkan apa adanya. */
function WaText({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => (
        <div key={i} className="min-h-[1em]">
          {line.split(/(\*[^*\n]+\*)/g).map((part, j) =>
            part.startsWith("*") && part.endsWith("*") && part.length > 2 ? <b key={j}>{part.slice(1, -1)}</b> : <span key={j}>{part}</span>
          )}
        </div>
      ))}
    </>
  );
}

export interface WaMessage {
  isi: string;
  tautan: string;
  adaNomor: boolean;
}

/** Pratinjau pesan yang sudah dibuat server (dan dicatat di pesan_wa). Pengiriman tetap oleh petugas. */
export default function WaModal({ msg, relawanName, onClose }: { msg: WaMessage; relawanName: string; onClose: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(msg.isi);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Teks tidak dapat disalin otomatis.");
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-[#17365D]/40 p-2 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-tour="active-drawer"
        className="my-auto w-full max-w-[560px] overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white"
      >
        <header className="flex items-center gap-3 px-5 py-3.5 text-white" style={{ backgroundColor: "#075E54" }}>
          <WhatsAppIcon className="h-5 w-5" />
          <h2 className="flex-1 text-base font-semibold">Pesan WhatsApp untuk {relawanName}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-white/10" aria-label="Tutup">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="max-h-[55vh] overflow-y-auto bg-[#ECE5DD] p-4">
          <div className="ml-auto max-w-[95%] rounded-2xl rounded-tr-sm border border-[#C6E5B1] bg-[#DCF8C6] px-3.5 py-2.5 text-[13px] font-normal leading-relaxed text-[#111B21] [overflow-wrap:anywhere]">
            <WaText text={msg.isi} />
          </div>
          {error && <div className="mt-2 rounded-lg bg-[#FEF2F2] px-3 py-2 text-xs font-normal text-[#DC3F3F]">{error}</div>}
        </div>

        <div className="space-y-3 p-4">
          {!msg.adaNomor && (
            <div className="flex items-center gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs font-medium text-[#92400E]">
              <UserRoundSearch className="h-4 w-4 shrink-0" />
              Nomor relawan belum terdaftar. Pilih kontaknya langsung di WhatsApp.
            </div>
          )}
          <div className="flex gap-2">
            <a
              href={msg.tautan}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white hover:brightness-95"
              style={{ backgroundColor: WA_GREEN }}
            >
              <WhatsAppIcon className="h-4 w-4" />
              Buka WhatsApp
              <ExternalLink className="h-3.5 w-3.5 opacity-80" />
            </a>
            <button
              type="button"
              onClick={() => void copy()}
              className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-medium text-[#334155] hover:border-[#17365D] hover:text-[#17365D]"
            >
              {copied ? <Check className="h-4 w-4 text-[#26966F]" /> : <Copy className="h-4 w-4" />}
              {copied ? "Tersalin" : "Salin"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
