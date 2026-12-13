"use client";

// Diadaptasi dari EasyUI DataTable (https://easyui.site) © 2026 Suraj Maurya, lisensi MIT (lihat LICENSE).
// Perubahan: warna DESIGN.md (tanpa mode gelap), teks Indonesia, teks minimal 13 px,
// tanpa pilihan baris, sparkline, dan contoh data; pagination bernomor dan baris saringan.

import React, { type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Primitive = string | number | boolean | Date | null | undefined;

export interface DataTableColumn<T> {
  /** Id unik; juga nama properti baris yang dibaca bila tanpa accessor */
  key: string;
  header: string;
  /** Nilai untuk urutan dan pencarian (bawaan: row[key]) */
  accessor?: (row: T) => Primitive;
  /** Isi sel (bawaan: nilai accessor sebagai teks) */
  cell?: (row: T) => ReactNode;
  align?: "left" | "right" | "center";
  /** Bawaan true */
  sortable?: boolean;
  /** Lebar kolom grid CSS: "120px", "minmax(0, 2fr)" */
  width?: string;
  /** Judul kartu di HP; biasanya kolom pertama */
  primary?: boolean;
  hideOnMobile?: boolean;
  mobileLabel?: string;
  fullWidthOnMobile?: boolean;
}

export type SortState = { key: string; dir: "asc" | "desc" } | null;
type Id = string | number;

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");
const focus = "outline-none focus-visible:ring-2 focus-visible:ring-[#2563A6]/40";

function useElementWidth<T extends HTMLElement>(initial: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(Math.round(el.clientWidth) || initial);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [initial]);
  return [ref, width] as const;
}

/** Kosong di akhir, angka secara numerik, teks secara alami ("item 2" < "item 10") */
function compareValues(a: Primitive, b: Primitive): number {
  if (a instanceof Date) a = +a;
  if (b instanceof Date) b = +b;
  if (typeof a === "boolean") a = a ? 1 : 0;
  if (typeof b === "boolean") b = b ? 1 : 0;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "id", { numeric: true, sensitivity: "base" });
}

function sortRows<T>(rows: T[], get: (row: T) => Primitive, dir: "asc" | "desc"): T[] {
  const sign = dir === "asc" ? 1 : -1;
  return rows
    .map((row, i) => ({ row, i, v: get(row) }))
    .sort((p, q) => {
      const pn = p.v == null,
        qn = q.v == null;
      if (pn || qn) return pn && qn ? p.i - q.i : pn ? 1 : -1;
      return compareValues(p.v, q.v) * sign || p.i - q.i;
    })
    .map((x) => x.row);
}

function SortIcon({ state }: { state: "asc" | "desc" | null }) {
  return (
    <svg viewBox="0 0 12 14" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 5.2 6 2.2l3 3" className={cx("transition-opacity duration-150", state === "asc" ? "opacity-100" : state === "desc" ? "opacity-20" : "opacity-40")} />
      <path d="M3 8.8l3 3 3-3" className={cx("transition-opacity duration-150", state === "desc" ? "opacity-100" : state === "asc" ? "opacity-20" : "opacity-40")} />
    </svg>
  );
}

const alignClass = { left: "justify-start text-left", right: "justify-end text-right", center: "justify-center text-center" } as const;

/** Nomor halaman yang ditampilkan: 1 … 4 5 6 … 20 */
function nomorHalaman(cur: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, cur - 1, cur, cur + 1]);
  if (cur <= 3) [2, 3, 4].forEach((n) => set.add(n));
  if (cur >= total - 2) [total - 3, total - 2, total - 1].forEach((n) => set.add(n));
  const nums = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  let prev = 0;
  for (const n of nums) {
    if (n - prev === 2) out.push(prev + 1);
    else if (n - prev > 2) out.push("…");
    out.push(n);
    prev = n;
  }
  return out;
}

export function DataTable<T extends { id: Id }>({
  rows,
  columns,
  searchable = true,
  searchPlaceholder = "Cari…",
  searchText,
  defaultSort = null,
  toolbar,
  filters,
  query: queryProp,
  onQueryChange,
  pageSize = 10,
  pageSizeOptions = [10, 25, 50],
  maxHeight,
  unitLabel = "baris",
  cardBreakpoint = 720,
  onRowClick,
  emptyState,
  ariaLabel = "Tabel data",
  resetKey,
  className = "",
}: {
  rows: T[];
  columns: DataTableColumn<T>[];
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Teks tambahan yang ikut dicari */
  searchText?: (row: T) => string;
  defaultSort?: SortState;
  /** Isi kanan kotak pencarian, mis. tombol tambah */
  toolbar?: ReactNode;
  /** Baris saringan di bawah kotak pencarian */
  filters?: ReactNode;
  /** Isi kotak pencarian bila dikendalikan dari luar */
  query?: string;
  onQueryChange?: (query: string) => void;
  /** Jumlah baris per halaman (awal) */
  pageSize?: number;
  pageSizeOptions?: number[];
  /** Tinggi maksimal tabel (px); kosong = tanpa gulir di dalam */
  maxHeight?: number;
  /** Satuan jumlah baris, mis. "kontak" */
  unitLabel?: string;
  /** Lebar (px) di bawahnya baris menjadi kartu */
  cardBreakpoint?: number;
  onRowClick?: (row: T) => void;
  emptyState?: ReactNode;
  ariaLabel?: string;
  /** Ubah nilai ini (mis. saat saringan berganti) agar kembali ke halaman 1 */
  resetKey?: string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const [rootRef, width] = useElementWidth<HTMLDivElement>(960);
  const cards = width < cardBreakpoint;

  const [queryOwn, setQueryOwn] = useState("");
  const query = queryProp ?? queryOwn;
  const setQuery = (q: string) => {
    if (queryProp === undefined) setQueryOwn(q);
    onQueryChange?.(q);
  };
  const [sort, setSort] = useState<SortState>(defaultSort);
  const [size, setSize] = useState(pageSize);
  const [page, setPage] = useState(1);
  const [scrolled, setScrolled] = useState(false);
  const [announce, setAnnounce] = useState("");

  // kembali ke halaman 1 saat pencarian, urutan, saringan, atau jumlah baris berganti
  const tanda = `${query}|${sort?.key ?? ""}:${sort?.dir ?? ""}|${resetKey ?? ""}|${size}`;
  const [tandaLama, setTandaLama] = useState(tanda);
  if (tanda !== tandaLama) {
    setTandaLama(tanda);
    setPage(1);
  }

  const changeSort = (s: SortState) => {
    setSort(s);
    const col = columns.find((c) => c.key === s?.key);
    setAnnounce(s && col ? `Diurutkan menurut ${col.header}, ${s.dir === "asc" ? "naik" : "turun"}` : "Urutan bawaan");
  };

  const read = useCallback(
    (row: T, col: DataTableColumn<T>): Primitive => (col.accessor ? col.accessor(row) : ((row as Record<string, unknown>)[col.key] as Primitive)),
    []
  );

  const processed = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = rows;
    if (q)
      list = rows.filter((r) => {
        if (searchText && searchText(r).toLowerCase().includes(q)) return true;
        return columns.some((c) => {
          const v = read(r, c);
          return v != null && String(v instanceof Date ? v.toISOString() : v).toLowerCase().includes(q);
        });
      });
    const col = sort ? columns.find((c) => c.key === sort.key) : undefined;
    return sort && col ? sortRows(list, (r) => read(r, col), sort.dir) : list;
  }, [rows, columns, query, sort, searchText, read]);

  const total = processed.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  const cur = Math.min(page, pageCount); // tetap sah bila baris berkurang (mis. kontak dinonaktifkan)
  const start = (cur - 1) * size;
  const visible = processed.slice(start, start + size);

  const goTo = (p: number) => {
    const next = Math.min(Math.max(1, p), pageCount);
    if (next === cur) return;
    setPage(next);
    setAnnounce(`Halaman ${next} dari ${pageCount}`);
    const el = rootRef.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  };

  const cols = cards ? columns.filter((c) => !c.hideOnMobile) : columns;
  const primary = columns.find((c) => c.primary) ?? columns[0];
  const sortable = columns.filter((c) => c.sortable !== false);
  const tracks = cols.map((c) => c.width ?? (c === primary ? "minmax(0,1.8fr)" : "minmax(0,1fr)")).join(" ");

  const clickHeader = (col: DataTableColumn<T>) => {
    if (sort?.key !== col.key) changeSort({ key: col.key, dir: "asc" });
    else if (sort.dir === "asc") changeSort({ key: col.key, dir: "desc" });
    else changeSort(null);
  };

  const spring = reduce ? { duration: 0 } : ({ type: "spring", duration: 0.55, bounce: 0.04 } as const);

  const bar = (
    <div className="flex w-full items-center justify-between gap-3">
      {searchable ? (
        <label className="relative flex min-w-0 max-w-110 flex-1 items-center">
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 h-4 w-4 text-[#64748B]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4 4" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-10 text-[16px] text-[#17365D] outline-none transition-shadow placeholder:text-[#64748B] focus:border-[#2563A6] focus:ring-2 focus:ring-[#2563A6]/20 sm:text-[15px] [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Hapus pencarian"
              className={`absolute right-1 grid size-9 place-items-center rounded-lg text-[#64748B] hover:bg-[#F7F9FC] hover:text-[#17365D] ${focus}`}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          )}
        </label>
      ) : (
        <span className="text-[14px] text-[#64748B]">
          {total} {unitLabel}
        </span>
      )}
      {toolbar && <div className="flex shrink-0 items-center gap-3">{toolbar}</div>}
    </div>
  );

  const renderCell = (row: T, col: DataTableColumn<T>): ReactNode => {
    if (col.cell) return col.cell(row);
    const v = read(row, col);
    return v == null ? <span className="text-[#94A3B8]">—</span> : String(v instanceof Date ? v.toLocaleDateString("id-ID") : v);
  };

  const header = cards ? (
    <div className="flex items-center gap-2 pb-3">
      <label className="relative flex min-w-0 flex-1 items-center">
        <span className="sr-only">Urutkan</span>
        <select
          value={sort?.key ?? ""}
          onChange={(e) => changeSort(e.target.value ? { key: e.target.value, dir: sort?.dir ?? "asc" } : null)}
          className={`h-11 w-full appearance-none rounded-xl border border-[#E2E8F0] bg-white pl-3 pr-8 text-[16px] text-[#17365D] ${focus}`}
        >
          <option value="">Urutan bawaan</option>
          {sortable.map((c) => (
            <option key={c.key} value={c.key}>
              Urut: {c.header}
            </option>
          ))}
        </select>
        <svg viewBox="0 0 24 24" className="pointer-events-none absolute right-3 h-3.5 w-3.5 text-[#64748B]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </label>
      <button
        type="button"
        disabled={!sort}
        aria-label={sort?.dir === "asc" ? "Urutan naik. Ganti ke turun" : "Urutan turun. Ganti ke naik"}
        onClick={() => sort && changeSort({ key: sort.key, dir: sort.dir === "asc" ? "desc" : "asc" })}
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[#E2E8F0] bg-white text-[#334155] transition-opacity active:scale-[0.96] disabled:opacity-40 ${focus}`}
      >
        <SortIcon state={sort?.dir ?? null} />
      </button>
    </div>
  ) : (
    <div
      role="row"
      className={cx(
        "sticky top-0 z-10 grid items-center border-b border-[#E2E8F0] bg-[#F7F9FC]/95 text-[13px] font-semibold backdrop-blur",
        scrolled && "border-b-[#CBD5E1]"
      )}
      style={{ gridTemplateColumns: tracks }}
    >
      {cols.map((c) => {
        const state = sort?.key === c.key ? sort.dir : null;
        const can = c.sortable !== false;
        return (
          <div
            key={c.key}
            role="columnheader"
            aria-sort={state === "asc" ? "ascending" : state === "desc" ? "descending" : can ? "none" : undefined}
            className={cx("flex h-11 min-w-0 items-center px-3", alignClass[c.align ?? "left"])}
          >
            {can ? (
              <button
                type="button"
                onClick={() => clickHeader(c)}
                className={cx(
                  "-mx-2 inline-flex h-8 items-center gap-1.5 rounded-lg px-2 transition-colors duration-150",
                  c.align === "right" && "flex-row-reverse",
                  state ? "text-[#17365D]" : "text-[#64748B] hover:text-[#17365D]",
                  focus
                )}
              >
                <span className="truncate">{c.header}</span>
                <SortIcon state={state} />
              </button>
            ) : (
              <span className="truncate text-[#64748B]">{c.header}</span>
            )}
          </div>
        );
      })}
    </div>
  );

  const rowEls = visible.map((row, index) => {
    const common = { role: "row" as const, "aria-rowindex": start + index + 2 };
    const interactive = onRowClick
      ? {
          tabIndex: 0,
          onClick: (e: React.MouseEvent) => {
            if (!(e.target as HTMLElement).closest("button,a,input,select,label")) onRowClick(row);
          },
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              onRowClick(row);
            }
          },
        }
      : {};

    if (cards) {
      const rest = cols.filter((c) => c !== primary);
      return (
        <motion.div
          key={row.id}
          layout={reduce ? false : "position"}
          initial={false}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          transition={spring}
          {...common}
          {...interactive}
          className={cx("rounded-xl border border-[#E2E8F0] bg-white p-4", onRowClick && cx("cursor-pointer", focus))}
        >
          <div role="cell" className="min-w-0 text-[15px] font-semibold text-[#17365D]">
            {renderCell(row, primary)}
          </div>
          {rest.length > 0 && (
            <div className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-3">
              {rest.map((c) => (
                <div key={c.key} role="cell" className={cx("min-w-0", c.fullWidthOnMobile && "col-span-2")}>
                  <p className="mb-1 text-[13px] text-[#64748B]">{c.mobileLabel ?? c.header}</p>
                  <div className="text-[14px] text-[#334155]">{renderCell(row, c)}</div>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      );
    }

    return (
      <motion.div
        key={row.id}
        layout={reduce ? false : "position"}
        initial={false}
        exit={{ opacity: 0, transition: { duration: 0.15 } }}
        transition={spring}
        {...common}
        {...interactive}
        className={cx(
          "grid min-h-[64px] items-center border-b border-[#E2E8F0] bg-white transition-colors duration-150 last:border-b-0 hover:bg-[#F7F9FC]",
          onRowClick && cx("cursor-pointer", focus)
        )}
        style={{ gridTemplateColumns: tracks }}
      >
        {cols.map((c) => (
          <div
            key={c.key}
            role="cell"
            className={cx(
              "flex min-w-0 items-center px-3 py-3 text-[14px]",
              alignClass[c.align ?? "left"],
              c === primary ? "font-semibold text-[#17365D]" : "text-[#334155]"
            )}
          >
            <div className="min-w-0 max-w-full">{renderCell(row, c)}</div>
          </div>
        ))}
      </motion.div>
    );
  });

  const empty = (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      {emptyState ?? (
        <>
          <p className="text-[15px] font-semibold text-[#17365D]">Tidak ada hasil</p>
          <p className="text-[14px] text-[#64748B]">{query ? `Tidak ada yang cocok dengan “${query}”.` : "Belum ada data."}</p>
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className={`h-11 rounded-xl border border-[#E2E8F0] bg-white px-4 text-[14px] font-semibold text-[#17365D] transition-transform active:scale-[0.97] ${focus}`}
            >
              Hapus pencarian
            </button>
          )}
        </>
      )}
    </div>
  );

  const tombolHal = `grid h-10 min-w-10 place-items-center rounded-lg px-2 text-[14px] font-semibold tabular-nums transition-colors duration-150 active:scale-[0.96] ${focus}`;
  const pager =
    total > 0 ? (
      <div
        className={cx(
          "flex flex-wrap items-center justify-between gap-x-4 gap-y-3 text-[14px]",
          cards ? "pt-4" : "border-t border-[#E2E8F0] bg-white px-4 py-3"
        )}
      >
        <div className="flex items-center gap-3 text-[#64748B]">
          {pageCount > 1 ? (
            <span className="tabular-nums">
              <span className="font-semibold text-[#17365D]">
                {start + 1}–{start + visible.length}
              </span>{" "}
              dari {total} {unitLabel}
            </span>
          ) : (
            <span className="tabular-nums">
              <span className="font-semibold text-[#17365D]">{total}</span> {unitLabel}
            </span>
          )}
          {pageSizeOptions.length > 1 && total > Math.min(...pageSizeOptions) && (
            <label className="relative hidden items-center sm:flex">
              <span className="sr-only">Baris per halaman</span>
              <select
                value={size}
                onChange={(e) => setSize(Number(e.target.value))}
                className={`h-10 appearance-none rounded-lg border border-[#E2E8F0] bg-white pl-3 pr-8 text-[14px] font-semibold text-[#17365D] hover:border-[#CBD5E1] ${focus}`}
              >
                {pageSizeOptions.map((n) => (
                  <option key={n} value={n}>
                    {n} / halaman
                  </option>
                ))}
              </select>
              <svg viewBox="0 0 24 24" className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#64748B]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m6 9 6 6 6-6" />
              </svg>
            </label>
          )}
        </div>

        {pageCount > 1 && (
          <nav aria-label="Halaman" className={cx("flex items-center gap-1", cards && "w-full justify-between")}>
            <button type="button" onClick={() => goTo(cur - 1)} disabled={cur === 1} aria-label="Halaman sebelumnya" className={cx(tombolHal, "text-[#334155] hover:bg-[#F7F9FC] disabled:pointer-events-none disabled:opacity-35")}>
              <ChevronLeft className="size-4" />
            </button>
            {cards ? (
              <span className="px-2 tabular-nums text-[#64748B]">
                Halaman <span className="font-semibold text-[#17365D]">{cur}</span> dari {pageCount}
              </span>
            ) : (
              nomorHalaman(cur, pageCount).map((n, i) =>
                n === "…" ? (
                  <span key={`e${i}`} className="grid h-10 w-6 place-items-center text-[#94A3B8]" aria-hidden>
                    …
                  </span>
                ) : (
                  <button
                    key={n}
                    type="button"
                    onClick={() => goTo(n)}
                    aria-label={`Halaman ${n}`}
                    aria-current={n === cur ? "page" : undefined}
                    className={cx(tombolHal, n === cur ? "bg-[#17365D] text-white" : "text-[#334155] hover:bg-[#F7F9FC]")}
                  >
                    {n}
                  </button>
                )
              )
            )}
            <button type="button" onClick={() => goTo(cur + 1)} disabled={cur === pageCount} aria-label="Halaman berikutnya" className={cx(tombolHal, "text-[#334155] hover:bg-[#F7F9FC] disabled:pointer-events-none disabled:opacity-35")}>
              <ChevronRight className="size-4" />
            </button>
          </nav>
        )}
      </div>
    ) : null;

  return (
    <div ref={rootRef} className={cx("w-full scroll-mt-24 text-[#334155] antialiased", className)}>
      <div className="mb-3 space-y-3">
        {bar}
        {filters}
      </div>

      <div className={cx(!cards && "overflow-hidden rounded-xl border border-[#E2E8F0] bg-white")}>
        {cards && header}
        <motion.div
          layoutScroll
          onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 2)}
          className={cx(!cards && (maxHeight ? "overflow-auto overscroll-contain" : "overflow-x-auto"))}
          style={!cards && maxHeight ? { maxHeight } : undefined}
          tabIndex={!cards ? 0 : undefined}
          aria-label={!cards ? `${ariaLabel} (bisa digulir)` : undefined}
        >
          <div role="table" aria-label={ariaLabel} aria-rowcount={total + 1} aria-colcount={cols.length} className={cx(!cards && "min-w-190")}>
            {!cards && header}
            <div role="rowgroup" className={cx("relative", cards && "flex flex-col gap-2.5")}>
              <AnimatePresence initial={false} mode="popLayout">
                {rowEls}
              </AnimatePresence>
              {total === 0 && empty}
            </div>
          </div>
        </motion.div>

        {pager}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
