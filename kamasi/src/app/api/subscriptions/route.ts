import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady } from "@/lib/db";
import { hashUserIdentifier } from "@/lib/security";

export const dynamic = "force-dynamic";

const SubSchema = z.object({
  userSessionId: z.string().trim().min(3).max(120),
  channel: z.enum(["web_sim", "whatsapp"]).default("web_sim"),
  kind: z.enum(["volcano", "region"]).default("volcano"),
  targetCode: z.string().trim().min(2).max(24),
  targetLabel: z.string().trim().min(2).max(100),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const sid = searchParams.get("userSessionId") || "demo-simulator";
  const userHash = hashUserIdentifier(sid);
  const db = ensureDatabaseReady();

  const rows = db
    .prepare("SELECT id, kind, target_code, target_label, active, created_at FROM subscriptions WHERE user_hash = ? AND active = 1 ORDER BY created_at DESC")
    .all(userHash);
  return NextResponse.json({ subscriptions: rows });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }
  const parsed = SubSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Data langganan tidak valid." }, { status: 400 });
  }

  const db = ensureDatabaseReady();
  const userHash = hashUserIdentifier(parsed.data.userSessionId);

  const existing = db
    .prepare("SELECT id FROM subscriptions WHERE user_hash = ? AND target_code = ? AND active = 1")
    .get(userHash, parsed.data.targetCode);

  if (existing) {
    return NextResponse.json({
      ok: true,
      alreadyActive: true,
      message: `Anda sudah memantau ${parsed.data.targetLabel}. Ketik 'berhenti' untuk berhenti berlangganan.`,
    });
  }

  const id = `sub-${crypto.randomBytes(6).toString("hex")}`;
  db.prepare(`
    INSERT INTO subscriptions (id, channel, user_hash, kind, target_code, target_label, active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    id,
    parsed.data.channel,
    userHash,
    parsed.data.kind,
    parsed.data.targetCode,
    parsed.data.targetLabel,
    new Date().toISOString()
  );

  return NextResponse.json({
    ok: true,
    id,
    message: `Berhasil berlangganan pembaruan MAGMA untuk ${parsed.data.targetLabel}. Info terbaru akan ditampilkan saat kejadian baru terbit. (Kamasi bukan kanal peringatan resmi PVMBG.)`,
  });
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const sid = searchParams.get("userSessionId") || "demo-simulator";
  const targetCode = searchParams.get("targetCode");
  const userHash = hashUserIdentifier(sid);
  const db = ensureDatabaseReady();

  if (targetCode) {
    db.prepare("UPDATE subscriptions SET active = 0 WHERE user_hash = ? AND target_code = ?").run(
      userHash,
      targetCode
    );
  } else {
    db.prepare("UPDATE subscriptions SET active = 0 WHERE user_hash = ?").run(userHash);
  }

  return NextResponse.json({
    ok: true,
    message: "Langganan pembaruan berhasil dihentikan.",
  });
}
