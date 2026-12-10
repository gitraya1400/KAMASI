"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import type { ClaimVerificationResult, VerdictCode } from "@/lib/claims/verify";

const VERDICT_THEME: Record<VerdictCode, { bg: string; badge: string; accent: string }> = {
  MATCHED: { bg: "#064e3b", badge: "#10b981", accent: "#6ee7b7" },
  PARTIAL: { bg: "#78350f", badge: "#f59e0b", accent: "#fcd34d" },
  CONFLICTING: { bg: "#7f1d1d", badge: "#ef4444", accent: "#fca5a5" },
  NOT_FOUND: { bg: "#1e293b", badge: "#64748b", accent: "#cbd5e1" },
  STALE_DATA: { bg: "#451a03", badge: "#d97706", accent: "#fde68a" },
  OUT_OF_SCOPE: { bg: "#1e1b4b", badge: "#6366f1", accent: "#c7d2fe" },
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 5
): number {
  const words = text.split(/\s+/);
  let line = "";
  let lineCount = 0;
  let currY = y;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      lineCount += 1;
      if (lineCount >= maxLines) {
        ctx.fillText(`${line}...`, x, currY);
        return currY + lineHeight;
      }
      ctx.fillText(line, x, currY);
      line = words[i];
      currY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currY);
    currY += lineHeight;
  }
  return currY;
}

export default function EvidenceCardCanvas({ result }: { result: ClaimVerificationResult }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 1080;
    const H = 1350;
    canvas.width = W;
    canvas.height = H;
    const theme = VERDICT_THEME[result.verdict];

    // Background
    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 0, W, H);

    // Header band
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, 250);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 42px sans-serif";
    ctx.fillText("KAMASI • KARTU BUKTI CEK KABAR", 64, 82);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "26px sans-serif";
    ctx.fillText(
      `ID Kartu: ${result.cardId}  |  Mode: ${result.attribution.dataMode.toUpperCase()}`,
      64,
      128
    );

    // Verdict pill
    ctx.fillStyle = theme.badge;
    ctx.beginPath();
    ctx.roundRect(64, 155, 680, 64, 16);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 32px sans-serif";
    ctx.fillText(result.verdictLabel, 88, 198);

    // Claim Box
    let y = 300;
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.roundRect(64, y, W - 128, 220, 20);
    ctx.fill();
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("KABAR YANG DICEK:", 96, y + 48);

    ctx.fillStyle = "#f1f5f9";
    ctx.font = "28px sans-serif";
    wrapCanvasText(ctx, `"${result.normalizedQuery}"`, 96, y + 96, W - 192, 38, 3);

    // Explanation + Score Box
    y = 550;
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.roundRect(64, y, W - 128, 260, 20);
    ctx.fill();

    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(
      `HASIL PENCOCOKAN (Skor ${(result.score * 100).toFixed(0)}/100):`,
      96,
      y + 48
    );

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "27px sans-serif";
    const nextY = wrapCanvasText(ctx, result.explanation, 96, y + 95, W - 192, 38, 4);

    if (result.caveat) {
      ctx.fillStyle = "#fbbf24";
      ctx.font = "22px sans-serif";
      wrapCanvasText(ctx, `Catatan: ${result.caveat}`, 96, Math.max(nextY + 8, y + 205), W - 192, 30, 2);
    }

    // Evidence section
    y = 840;
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.roundRect(64, y, W - 128, 310, 20);
    ctx.fill();

    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("JEJAK BUKTI MAGMA PVMBG:", 96, y + 48);

    if (result.evidences.length === 0) {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "25px sans-serif";
      ctx.fillText("Tidak ada entri kejadian MAGMA yang cocok dengan klaim ini.", 96, y + 100);
    } else {
      let ey = y + 96;
      for (const ev of result.evidences.slice(0, 2)) {
        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 24px sans-serif";
        ey = wrapCanvasText(ctx, `• ${ev.title}`, 96, ey, W - 192, 32, 2);
        ctx.fillStyle = "#94a3b8";
        ctx.font = "22px sans-serif";
        ey = wrapCanvasText(ctx, ev.summary, 114, ey, W - 210, 28, 2);
        ey += 12;
      }
    }

    if (result.tsunamiNotice) {
      ctx.fillStyle = "#c084fc";
      ctx.font = "bold 22px sans-serif";
      wrapCanvasText(ctx, result.tsunamiNotice, 96, y + 275, W - 192, 28, 2);
    }

    // Mandatory Attribution Footer
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, H - 155, W, 155);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(
      `Sumber: ${result.attribution.source} | Diperbarui: ${result.attribution.updatedAtWib}`,
      64,
      H - 96
    );
    ctx.fillStyle = "#fbbf24";
    ctx.font = "24px sans-serif";
    ctx.fillText(result.attribution.disclaimer, 64, H - 52);
  }, [result]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `kamasi-bukti-${result.cardId}.png`;
    a.click();
  };

  const handleCopyText = async () => {
    const caption = [
      `*[KAMASI — Cek Kabar MAGMA]* (${result.cardId})`,
      `*Status:* ${result.verdictLabel}`,
      `*Kabar:* "${result.normalizedQuery}"`,
      `*Penjelasan:* ${result.explanation}`,
      result.evidences[0] ? `*Bukti:* ${result.evidences[0].title}` : null,
      result.caveat ? `*Catatan:* ${result.caveat}` : null,
      result.tsunamiNotice ? `*Penting:* ${result.tsunamiNotice}` : null,
      `---`,
      `Sumber: ${result.attribution.source} | Diperbarui: ${result.attribution.updatedAtWib}`,
      result.attribution.disclaimer,
    ]
      .filter(Boolean)
      .join("\n");

    await navigator.clipboard.writeText(caption);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-200">
          Kartu Bukti Counter-Forward (1080×1350 PNG)
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyText}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700 border border-slate-700"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Tersalin" : "Salin Teks WA"}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh PNG
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-800 bg-black flex justify-center">
        <canvas ref={canvasRef} className="w-full max-w-[360px] h-auto" />
      </div>
    </div>
  );
}
