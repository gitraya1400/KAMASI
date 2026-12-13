"use client";

// Diadaptasi dari EasyUI StretchSwitch (https://easyui.site) © 2026 Suraj Maurya, lisensi MIT (lihat LICENSE).
// Perubahan: warna DESIGN.md, area sentuh 44 px, aria-label.

import { useEffect, useState } from "react";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { cn } from "./cn";

const TRACK_WIDTH = 40;
const THUMB_SIZE = 16;
const TRACK_PADDING = 2;
const TRAVEL = TRACK_WIDTH - THUMB_SIZE - TRACK_PADDING * 2 - 2;
const SNAPPY = { type: "spring", stiffness: 380, damping: 30, mass: 0.5 } as const;

export function Switch({
  checked,
  onChange,
  disabled = false,
  label,
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /** Teks untuk pembaca layar */
  label: string;
  className?: string;
}) {
  const x = useMotionValue(checked ? TRAVEL : 0);
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    animate(x, checked ? TRAVEL : 0, SNAPPY);
  }, [checked, x]);

  const scaleX = useTransform(x, () => (pressed ? 1.18 : 1));
  const scaleY = useTransform(x, () => (pressed ? 0.86 : 1));

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onPointerDown={() => !disabled && setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onClick={() => !disabled && onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 shrink-0 items-center rounded-full border transition-colors duration-200 outline-none",
        "before:absolute before:-inset-2.5 before:content-['']",
        "focus-visible:ring-2 focus-visible:ring-[#2563A6]/40 focus-visible:ring-offset-2",
        checked ? "border-[#2563A6] bg-[#2563A6]" : "border-[#CBD5E1] bg-[#E2E8F0]",
        disabled && "cursor-not-allowed opacity-40",
        className
      )}
      style={{ width: TRACK_WIDTH, paddingInline: TRACK_PADDING }}
    >
      <motion.span
        style={{ x, scaleX, scaleY, width: THUMB_SIZE, height: THUMB_SIZE }}
        className="pointer-events-none block origin-center rounded-full bg-white ring-1 ring-[#17365D]/10"
      />
    </button>
  );
}
