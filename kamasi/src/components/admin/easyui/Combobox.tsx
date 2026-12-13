"use client";

// Diadaptasi dari EasyUI Combobox (https://easyui.site) © 2026 Suraj Maurya, lisensi MIT (lihat LICENSE).
// Perubahan: warna DESIGN.md, teks Indonesia, ikon 20 px (lambang daerah), tinggi 44 px,
// mode dropdown tanpa kotak cari, dan angka di kanan pilihan.

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, ChevronsUpDown, Search } from "lucide-react";
import { cn } from "./cn";

type Side = "bottom" | "top";

function usePopover(open: boolean, onClose: (reason: "escape" | "outside") => void, rootRef: React.RefObject<HTMLElement | null>, height = 340, minWidth = 0) {
  const [side, setSide] = React.useState<Side>("bottom");
  const [alignEnd, setAlignEnd] = React.useState(false);

  React.useLayoutEffect(() => {
    if (!open || !rootRef.current) return;
    const rect = rootRef.current.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom;
    setSide(below < height && rect.top > below ? "top" : "bottom");
    // panel lebih lebar dari pemicu dan mentok di kanan layar → rata kanan
    setAlignEnd(rect.left + Math.max(rect.width, minWidth) > window.innerWidth - 8);
  }, [open, height, minWidth, rootRef]);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) onClose("outside");
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose("escape");
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, onClose, rootRef]);

  return { side, alignEnd };
}

const spring = { type: "spring", stiffness: 520, damping: 40, mass: 0.6 } as const;

export interface ComboboxOption {
  value: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  keywords?: string[];
  disabled?: boolean;
  /** Isi kecil di kanan, mis. jumlah data */
  trailing?: React.ReactNode;
  /** Teks pendek di tombol pemicu (bawaan: label) */
  short?: string;
}

const filterOptions = (options: ComboboxOption[], q: string) =>
  q ? options.filter((o) => [o.label, o.description, ...(o.keywords ?? [])].some((s) => s?.toLowerCase().includes(q))) : options;

const firstEnabled = (items: ComboboxOption[]) => items.findIndex((o) => !o.disabled);

/** Pilihan dengan kotak pencarian (atau dropdown biasa bila `searchable={false}`). Nilai kosong (`""`) tidak dipilih. */
export function Combobox({
  options,
  value,
  onValueChange,
  placeholder = "Pilih…",
  searchPlaceholder = "Cari…",
  emptyText = "Tidak ditemukan.",
  searchable = true,
  highlighted = false,
  disabled,
  className,
  id,
  "aria-label": ariaLabel,
}: {
  options: ComboboxOption[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  /** false = dropdown pendek tanpa kotak cari */
  searchable?: boolean;
  /** Tandai pemicu, mis. saat saringan sedang dipakai */
  highlighted?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
  "aria-label"?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const listId = React.useId();

  const close = React.useCallback((reason: "escape" | "outside") => {
    setOpen(false);
    if (reason === "escape") triggerRef.current?.focus();
  }, []);
  const { side, alignEnd } = usePopover(open, close, rootRef, 340, searchable ? 256 : 200);
  const current = options.find((o) => o.value === value);

  return (
    <div ref={rootRef} className={cn("relative w-full", className)}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          "flex h-11 w-full items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 text-[15px] outline-none transition-colors hover:border-[#CBD5E1] focus-visible:ring-2 focus-visible:ring-[#2563A6]/30 disabled:pointer-events-none disabled:opacity-50",
          highlighted && "border-[#2563A6]/50 bg-[#EAF3FA] font-semibold hover:border-[#2563A6]",
          open && "border-[#2563A6] hover:border-[#2563A6]"
        )}
      >
        {current?.icon && <span className="grid size-6 shrink-0 place-items-center">{current.icon}</span>}
        <span className={cn("flex-1 truncate text-left", current ? "text-[#17365D]" : "text-[#64748B]")}>{current ? (current.short ?? current.label) : placeholder}</span>
        {searchable ? (
          <ChevronsUpDown className="size-4 shrink-0 text-[#64748B]" />
        ) : (
          <ChevronDown className={cn("size-4 shrink-0 text-[#64748B] transition-transform duration-200", open && "rotate-180")} />
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.1 } }}
            transition={{ type: "spring", stiffness: 520, damping: 38, mass: 0.7 }}
            style={{ transformOrigin: `${side === "top" ? "bottom" : "top"} ${alignEnd ? "right" : "left"}` }}
            className={cn(
              "absolute z-50 w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-white",
              alignEnd ? "right-0" : "left-0",
              searchable ? "min-w-64" : "min-w-50",
              side === "top" ? "bottom-full mb-2" : "top-full mt-2"
            )}
          >
            <Panel
              id={listId}
              options={options}
              selected={value}
              searchable={searchable}
              searchPlaceholder={searchPlaceholder}
              emptyText={emptyText}
              label={ariaLabel}
              onSelect={(v) => {
                onValueChange(v);
                setOpen(false);
                triggerRef.current?.focus();
              }}
              onDismiss={() => setOpen(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* dipasang hanya saat terbuka, jadi isiannya kosong lagi tiap dibuka */
function Panel({
  id,
  options,
  selected,
  searchable,
  searchPlaceholder,
  emptyText,
  label,
  onSelect,
  onDismiss,
}: {
  id: string;
  options: ComboboxOption[];
  selected: string;
  searchable: boolean;
  searchPlaceholder: string;
  emptyText: string;
  label?: string;
  onSelect: (value: string) => void;
  onDismiss: () => void;
}) {
  const [query, setQuery] = React.useState("");
  const q = query.trim().toLowerCase();
  const items = React.useMemo(() => filterOptions(options, q), [options, q]);
  const [active, setActive] = React.useState(() => {
    const i = options.findIndex((o) => o.value === selected);
    return i >= 0 ? i : firstEnabled(options);
  });
  const [box, setBox] = React.useState<{ y: number; h: number } | null>(null);

  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const itemRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const byKeyboard = React.useRef(false);
  const scrolledToSelected = React.useRef(false);

  React.useEffect(() => {
    (searchable ? inputRef.current : listRef.current)?.focus({ preventScroll: true });
  }, [searchable]);

  // satu sorotan yang bergeser ke baris aktif
  React.useLayoutEffect(() => {
    const el = itemRefs.current[active];
    const scroller = scrollRef.current;
    if (!el || !scroller) {
      setBox(null);
      return;
    }
    setBox({ y: el.offsetTop, h: el.offsetHeight });
    if (byKeyboard.current || !scrolledToSelected.current) {
      byKeyboard.current = false;
      scrolledToSelected.current = true;
      if (el.offsetTop < scroller.scrollTop) scroller.scrollTop = el.offsetTop - 4;
      else if (el.offsetTop + el.offsetHeight > scroller.scrollTop + scroller.clientHeight)
        scroller.scrollTop = el.offsetTop + el.offsetHeight - scroller.clientHeight + 4;
    }
  }, [active, items]);

  const move = (dir: 1 | -1) => {
    if (!items.length) return;
    let i = active;
    for (let n = 0; n < items.length; n++) {
      i = (i + dir + items.length) % items.length;
      if (!items[i].disabled) {
        byKeyboard.current = true;
        setActive(i);
        return;
      }
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (!searchable && (e.key === "Home" || e.key === "End")) {
      e.preventDefault();
      const order = items.map((o, i) => ({ o, i })).filter((x) => !x.o.disabled);
      const pick = e.key === "Home" ? order[0] : order[order.length - 1];
      if (pick) {
        byKeyboard.current = true;
        setActive(pick.i);
      }
    } else if (e.key === "Enter" || (!searchable && e.key === " ")) {
      e.preventDefault();
      const o = items[active];
      if (o && !o.disabled) onSelect(o.value);
    } else if (e.key === "Tab") {
      onDismiss();
    }
  };

  return (
    <>
      {searchable && (
        <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-3">
          <Search className="size-4 shrink-0 text-[#64748B]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              const v = e.target.value;
              setQuery(v);
              setActive(firstEnabled(filterOptions(options, v.trim().toLowerCase())));
            }}
            onKeyDown={onKeyDown}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            role="combobox"
            aria-expanded
            aria-controls={id}
            aria-autocomplete="list"
            aria-activedescendant={items[active] ? `${id}-${active}` : undefined}
            className="h-11 w-full bg-transparent text-[15px] text-[#17365D] outline-none placeholder:text-[#64748B]"
          />
        </div>
      )}

      <div ref={scrollRef} className="max-h-72 overflow-y-auto overscroll-contain">
        <div
          ref={listRef}
          id={id}
          role="listbox"
          aria-label={label}
          tabIndex={searchable ? undefined : -1}
          onKeyDown={searchable ? undefined : onKeyDown}
          aria-activedescendant={!searchable && items[active] ? `${id}-${active}` : undefined}
          className="relative p-1 outline-none"
        >
          {box && items.length > 0 && (
            <motion.div
              aria-hidden
              initial={false}
              animate={{ y: box.y, height: box.h }}
              transition={spring}
              className="pointer-events-none absolute inset-x-1 top-0 rounded-lg bg-[#EAF3FA]"
            />
          )}

          {items.map((o, i) => (
            <div
              key={o.value}
              id={`${id}-${i}`}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              role="option"
              aria-selected={o.value === selected}
              aria-disabled={o.disabled || undefined}
              onMouseMove={() => !o.disabled && active !== i && setActive(i)}
              onClick={() => !o.disabled && onSelect(o.value)}
              className={cn(
                "relative flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[15px] transition-colors",
                active === i ? "text-[#17365D]" : "text-[#334155]",
                o.value === selected && "font-semibold text-[#17365D]",
                o.disabled && "cursor-not-allowed opacity-40"
              )}
            >
              {o.icon && <span className="relative grid size-6 shrink-0 place-items-center">{o.icon}</span>}
              <span className="relative min-w-0 flex-1">
                <span className="block truncate">{o.label}</span>
                {o.description && <span className="block truncate text-[13px] text-[#64748B]">{o.description}</span>}
              </span>
              {o.trailing != null && <span className="relative shrink-0 text-[13px] tabular-nums text-[#64748B]">{o.trailing}</span>}
              {o.value === selected && o.trailing == null && (
                <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring} className="relative text-[#2563A6]">
                  <Check className="size-4" />
                </motion.span>
              )}
            </div>
          ))}

          {items.length === 0 && <p className="px-3 py-6 text-center text-[14px] text-[#64748B]">{emptyText}</p>}
        </div>
      </div>
    </>
  );
}
