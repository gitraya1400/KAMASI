"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, ExternalLink, MessageCircle, UserRoundSearch, X } from "lucide-react";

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
    <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/50 p-2 backdrop-blur-sm sm:p-4">
      <div className="w-full max-w-[560px] overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="flex items-center gap-3 px-5 py-3 text-white" style={{ backgroundColor: "#075E54" }}>
          <MessageCircle className="h-5 w-5" />
          <h2 className="flex-1 text-base font-extrabold">Pesan untuk {relawanName}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-white/10" aria-label="Tutup">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="max-h-[55vh] overflow-y-auto bg-[#ECE5DD] p-4">
          <div className="ml-auto max-w-[95%] rounded-2xl rounded-tr-sm bg-[#DCF8C6] px-3 py-2 text-[13px] leading-snug text-[#111B21] shadow-sm [overflow-wrap:anywhere]">
            <WaText text={msg.isi} />
          </div>
          {error && <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</div>}
        </div>

        <div className="space-y-2 p-4">
          {!msg.adaNomor && (
            <div className="flex items-center gap-2 rounded-xl bg-[#FEF3C7] px-3 py-2 text-sm font-semibold text-[#92400E]">
              <UserRoundSearch className="h-4 w-4 shrink-0" />
              Nomor relawan belum terdaftar. Pilih kontaknya di WhatsApp.
            </div>
          )}
          <div className="flex gap-2">
            <a
              href={msg.tautan}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-base font-extrabold text-white hover:brightness-95"
              style={{ backgroundColor: WA_GREEN }}
            >
              <ExternalLink className="h-5 w-5" />
              Buka WhatsApp
            </a>
            <button type="button" onClick={() => void copy()} className="flex items-center gap-2 rounded-xl border border-[#E6E4DF] px-4 py-3 text-sm font-bold text-[#3F3F46] hover:bg-[#FAF9F7]">
              {copied ? <Check className="h-4 w-4 text-[#0F8A5F]" /> : <Copy className="h-4 w-4" />}
              {copied ? "Tersalin" : "Salin"}
            </button>
          </div>
          <p className="text-center text-xs font-semibold text-[#A1A1AA]">Teks resmi dikutip apa adanya · tercatat di jejak audit</p>
        </div>
      </div>
    </div>,
    document.body
  );
}
