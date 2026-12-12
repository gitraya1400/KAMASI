import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { requireApi } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface AuditRow {
  id: string;
  actor_email: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  before_json: unknown;
  after_json: unknown;
  created_at: string;
}

/** Sel CSV aman: dikutip, dan sel berawalan = + - @ diberi petik agar tidak dieksekusi sebagai rumus spreadsheet. */
function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : typeof v === "string" ? v : JSON.stringify(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/**
 * Jejak audit (hanya dibaca Admin; ditulis sistem, append-only).
 * ?action=&role=&q=&before=<id>&limit=  ·  ?format=csv mengekspor hasil saringan (maks. 10.000 baris).
 */
export async function GET(req: Request) {
  const g = await requireApi(req, ["admin"]);
  if (g.response) return g.response;
  const url = new URL(req.url);
  const csv = url.searchParams.get("format") === "csv";
  const action = url.searchParams.get("action")?.trim() || null;
  const role = url.searchParams.get("role")?.trim() || null;
  const q = url.searchParams.get("q")?.trim().slice(0, 80) || null;
  const before = url.searchParams.get("before");
  const limit = csv ? 10_000 : Math.min(200, Math.max(10, Number(url.searchParams.get("limit")) || 50));

  const where: string[] = [];
  const args: unknown[] = [];
  if (action) {
    args.push(action);
    where.push(`action = $${args.length}`);
  }
  if (role) {
    args.push(role);
    where.push(`actor_role = $${args.length}`);
  }
  if (q) {
    args.push(`%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
    where.push(`(actor_email ILIKE $${args.length} OR entity_id ILIKE $${args.length} OR entity_type ILIKE $${args.length})`);
  }
  if (before && /^\d+$/.test(before) && !csv) {
    args.push(before);
    where.push(`id < $${args.length}`);
  }
  args.push(limit + 1);
  const db = await ensureDatabaseReady();
  const rows = await db.query<AuditRow>(
    `SELECT id::text, actor_email, actor_role, action, entity_type, entity_id, before_json, after_json, created_at
       FROM audit_logs ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY audit_logs.id DESC LIMIT $${args.length}`,
    args
  );
  const page = rows.slice(0, limit);

  if (csv) {
    const header = ["id", "waktu", "pelaku", "peran", "aksi", "jenis_data", "id_data", "sebelum", "sesudah"];
    const body = page.map((r) =>
      [r.id, new Date(r.created_at).toISOString(), r.actor_email, r.actor_role, r.action, r.entity_type, r.entity_id, r.before_json, r.after_json]
        .map(csvCell)
        .join(",")
    );
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse("﻿" + [header.join(","), ...body].join("\r\n") + "\r\n", {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="jejak-audit-siaga-ops-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const actions = await db.query<{ action: string; n: number }>(
    "SELECT action, COUNT(*)::int AS n FROM audit_logs GROUP BY action ORDER BY n DESC"
  );
  const total = await db.queryOne<{ n: number }>("SELECT COUNT(*)::int AS n FROM audit_logs");
  return NextResponse.json({
    rows: page,
    nextBefore: rows.length > limit ? page[page.length - 1]?.id ?? null : null,
    actions,
    total: total?.n ?? 0,
  });
}
