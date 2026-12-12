import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeLocation, cariWilayah } from "@/lib/geo/mylocation";
import { formatWib } from "@/lib/security";
import { requireApi } from "@/lib/auth";

export const dynamic = "force-dynamic";

const CoordSchema = z.object({
  lat: z.number().min(-11.5).max(6.5),
  lng: z.number().min(94.5).max(141.5),
});

export async function GET(req: Request) {
  const g = await requireApi(req);
  if (g.response) return g.response;
  const { searchParams } = new URL(req.url);
  const latStr = searchParams.get("lat");
  const lngStr = searchParams.get("lng");
  const q = searchParams.get("q");

  try {
    let lat: number;
    let lng: number;

    if (latStr !== null && lngStr !== null) {
      const parsed = CoordSchema.safeParse({
        lat: Number.parseFloat(latStr),
        lng: Number.parseFloat(lngStr),
      });
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Koordinat harus berada di cakupan Indonesia (lat -11.5..6.5, lng 94.5..141.5)." },
          { status: 400 }
        );
      }
      lat = parsed.data.lat;
      lng = parsed.data.lng;
    } else if (q) {
      const hasil = await cariWilayah(q);
      if (hasil.length === 0) {
        return NextResponse.json({ error: "Kecamatan atau kab/kota tidak ditemukan." }, { status: 404 });
      }
      lat = hasil[0].lat;
      lng = hasil[0].lng;
    } else {
      return NextResponse.json({ error: "Isi lat & lng, atau q (nama kecamatan/kab/kota, minimal 3 huruf)." }, { status: 400 });
    }

    const result = await analyzeLocation(lat, lng);
    return NextResponse.json({
      ...result,
      attribution: {
        source: "MAGMA Indonesia, PVMBG",
        updatedAtWib: formatWib(result.hazard.fetched_at),
        disclaimer: "SIAGA OPS bukan kanal peringatan resmi PVMBG.",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menganalisis lokasi.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
