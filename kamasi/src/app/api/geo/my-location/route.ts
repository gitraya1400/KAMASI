import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeLocation, findSumbarAreaByQuery } from "@/lib/geo/mylocation";
import { getSumbarAreas } from "@/lib/geo/reference";
import { formatWib } from "@/lib/security";

export const dynamic = "force-dynamic";

const CoordSchema = z.object({
  lat: z.number().min(-11.5).max(6.5),
  lng: z.number().min(94.5).max(141.5),
});

export async function GET(req: Request) {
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
      const area = findSumbarAreaByQuery(q);
      if (!area) {
        return NextResponse.json(
          {
            error: "Kecamatan/kota di Sumatera Barat tidak ditemukan pada gazetteer pilot.",
            availableAreas: getSumbarAreas().areas.map((a) => `${a.kec_name} (${a.kab_name})`),
          },
          { status: 404 }
        );
      }
      lat = area.lat;
      lng = area.lng;
    } else {
      return NextResponse.json({ areas: getSumbarAreas().areas });
    }

    const result = await analyzeLocation(lat, lng);
    return NextResponse.json({
      ...result,
      attribution: {
        source: "MAGMA Indonesia, PVMBG",
        updatedAtWib: formatWib(result.hazard.fetched_at),
        disclaimer: "Kamasi bukan kanal peringatan resmi PVMBG.",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menganalisis lokasi.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
