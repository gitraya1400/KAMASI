import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/db";
import { requireApi } from "@/lib/auth";
import { writeAudit } from "@/lib/ops/audit";
import { AkunInput } from "@/lib/ops/admin";
import { normalizeWaNumber } from "@/lib/ops/wa";

export const dynamic = "force-dynamic";

/** Nomor WA dan wilayah kerja akun Pemda/Relawan. Wilayah ESDM (semua) dan Admin (tanpa data) tidak diatur di sini. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, ["admin"]);
  if (g.response) return g.response;
  const { id } = await ctx.params;
  const parsed = AkunInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Isian tidak sah." }, { status: 400 });
  const input = parsed.data;
  const db = await ensureDatabaseReady();

  let wa: string | null | undefined = undefined;
  if (input.waNumber !== undefined) {
    const raw = input.waNumber?.trim() ?? "";
    wa = raw ? normalizeWaNumber(raw) : null;
    if (raw && !wa) return NextResponse.json({ error: "Nomor WA tidak dikenali. Contoh: 0812xxxxxxx atau 62812xxxxxxx." }, { status: 400 });
  }

  return db.withTransaction(async (tx) => {
    const user = await tx.queryOne<{ id: string; role: string; wa_number: string | null }>("SELECT id, role, wa_number FROM ops_users WHERE id = $1 FOR UPDATE", [id]);
    if (!user) return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
    if (!["pemda", "relawan"].includes(user.role)) {
      return NextResponse.json({ error: "Hanya akun Pemda dan Relawan yang punya wilayah kerja dan nomor WA di sini." }, { status: 400 });
    }
    const beforeWil = (await tx.query<{ kab_code: string }>("SELECT kab_code FROM wilayah_kerja WHERE user_id = $1 ORDER BY kab_code", [id])).map((r) => r.kab_code);

    if (input.wilayah !== undefined) {
      const wil = Array.from(new Set(input.wilayah)).sort();
      if (wil.length === 0) return NextResponse.json({ error: "Pilih paling sedikit satu wilayah." }, { status: 400 });
      const known = await tx.query<{ code: string }>("SELECT code FROM admin_areas WHERE level = 'city' AND code = ANY($1)", [wil]);
      if (known.length !== wil.length) return NextResponse.json({ error: "Ada wilayah yang tidak dikenal." }, { status: 400 });
      await tx.execute("DELETE FROM wilayah_kerja WHERE user_id = $1", [id]);
      for (const k of wil) await tx.execute("INSERT INTO wilayah_kerja (user_id, kab_code) VALUES ($1, $2)", [id, k]);
    }
    if (wa !== undefined) await tx.execute("UPDATE ops_users SET wa_number = $2 WHERE id = $1", [id, wa]);

    const afterWil = (await tx.query<{ kab_code: string }>("SELECT kab_code FROM wilayah_kerja WHERE user_id = $1 ORDER BY kab_code", [id])).map((r) => r.kab_code);
    // Nomor WA disamarkan di jejak audit (data pribadi): cukup 4 digit terakhir
    const mask = (n: string | null) => (n ? `…${n.slice(-4)}` : null);
    await writeAudit(
      tx,
      g.session,
      "AKUN_WILAYAH_WA_DIUBAH",
      "ops_users",
      id,
      { wilayah: beforeWil, wa: mask(user.wa_number) },
      { wilayah: afterWil, wa: mask(wa === undefined ? user.wa_number : wa) }
    );
    return NextResponse.json({ ok: true, waNumber: wa === undefined ? user.wa_number : wa, wilayah: afterWil });
  });
}
