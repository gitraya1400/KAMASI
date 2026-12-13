"use client";

// Diadaptasi dari EasyUI Sheet (https://easyui.site) © 2026 Suraj Maurya, lisensi MIT (lihat LICENSE).
// Perubahan: hanya sisi kanan, warna DESIGN.md, teks Indonesia, z-index di atas navbar.

import * as React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useDragControls } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "./cn";

const spring = { type: "spring", stiffness: 380, damping: 38, mass: 0.9 } as const;

const SheetContext = React.createContext<{ titleId: string } | null>(null);

/** Panel samping kanan. Tutup dengan Esc, klik latar, tombol ×, atau geser ke kanan (layar sentuh). */
export function Sheet({
  open,
  onOpenChange,
  className,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  className?: string;
  children: React.ReactNode;
}) {
  const titleId = React.useId();
  const panelRef = React.useRef<HTMLDivElement>(null);
  const returnTo = React.useRef<HTMLElement | null>(null);
  const controls = useDragControls();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    const t = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(t);
  }, []);

  // fokus masuk, kunci gulir, Esc, fokus kembali
  React.useEffect(() => {
    if (!open || !mounted) return;
    returnTo.current = document.activeElement as HTMLElement | null;
    panelRef.current?.focus({ preventScroll: true });

    const bar = window.innerWidth - document.documentElement.clientWidth;
    const { overflow, paddingRight } = document.body.style;
    document.body.style.overflow = "hidden";
    if (bar > 0) document.body.style.paddingRight = `${bar}px`;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      document.removeEventListener("keydown", onKey);
      returnTo.current?.focus({ preventScroll: true });
    };
  }, [open, mounted, onOpenChange]);

  const trapTab = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab") return;
    const nodes = panelRef.current?.querySelectorAll<HTMLElement>(
      'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
    );
    if (!nodes?.length) {
      e.preventDefault();
      return;
    }
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const el = document.activeElement;
    if (e.shiftKey && (el === first || el === panelRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && el === last) {
      e.preventDefault();
      first.focus();
    }
  };

  if (!mounted) return null;

  return createPortal(
    <SheetContext.Provider value={{ titleId }}>
      <AnimatePresence>
        {open && (
          <div key="sheet" className="fixed inset-0 z-[80]">
            <motion.div
              aria-hidden
              className="absolute inset-0 bg-[#17365D]/25 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => onOpenChange(false)}
            />
            <motion.div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              className={cn(
                "absolute inset-y-0 right-0 flex h-full w-[94vw] max-w-[30rem] flex-col overflow-hidden border-l border-[#E2E8F0] bg-white text-[#334155] outline-none",
                className
              )}
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={spring}
              drag="x"
              dragControls={controls}
              dragListener={false}
              dragConstraints={{ top: 0, left: 0, right: 0, bottom: 0 }}
              dragElastic={{ left: 0, right: 0.6 }}
              dragMomentum={false}
              dragTransition={{ bounceStiffness: 700, bounceDamping: 45 }}
              onDragEnd={(_, info) => {
                if (info.offset.x > 96 || info.velocity.x > 500) onOpenChange(false);
              }}
              onPointerDown={(e) => e.pointerType !== "mouse" && controls.start(e)}
              onKeyDown={trapTab}
              style={{ touchAction: "pan-y" }}
            >
              {children}
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => onOpenChange(false)}
                className="absolute right-3 top-3 grid size-11 place-items-center rounded-xl text-[#64748B] outline-none transition hover:bg-[#F7F9FC] hover:text-[#17365D] focus-visible:ring-2 focus-visible:ring-[#2563A6]/40 active:scale-95"
              >
                <X className="size-5" />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </SheetContext.Provider>,
    document.body
  );
}

export function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex flex-col gap-1 border-b border-[#E2E8F0] px-5 pb-4 pr-16 pt-5", className)} {...props} />;
}

export function SheetTitle({ className, ...props }: React.ComponentProps<"h2">) {
  const ctx = React.useContext(SheetContext);
  return <h2 className={cn("text-xl font-bold tracking-tight text-[#17365D]", className)} {...props} id={ctx?.titleId} />;
}

export function SheetBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex-1 overflow-y-auto px-5 py-4", className)} {...props} />;
}

export function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex items-center justify-end gap-2 border-t border-[#E2E8F0] px-5 py-4", className)} {...props} />;
}
