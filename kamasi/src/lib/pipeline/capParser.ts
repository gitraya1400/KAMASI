export interface CapFeedEntry {
  urnId: string;
  kind: "VEN" | "VONA" | "UNKNOWN";
  externalId: string;
  title: string;
  updated: string;
  linkHref: string | null;
}

function decodeXmlEntities(s: string): string {
  return s
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .trim();
}

function extractTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? decodeXmlEntities(m[1]) : "";
}

/**
 * Entri feed yang pantas memicu tarikan data: belum ada di bacaan feed sebelumnya dan belum tersimpan di DB.
 * Feed memuat ±50 entri, sedangkan tarikan hanya mengambil halaman 1 VEN/VONA, jadi entri lama di luar halaman
 * itu tidak pernah masuk DB. Tanpa pembanding bacaan sebelumnya, entri lama itu memicu tarikan setiap menit
 * (polling live 12 Des 2026: "50 entri, 20 baru" terus-menerus, ±5.760 request/hari, melewati batas 4.500).
 * `urnSebelumnya` null = belum ada bacaan sebelumnya (hanya disaring terhadap DB).
 */
export function entriPemicu(
  entries: CapFeedEntry[],
  urnSebelumnya: ReadonlySet<string> | null,
  sudahDiDb: ReadonlySet<string>
): CapFeedEntry[] {
  return entries.filter(
    (e) => e.kind !== "UNKNOWN" && !sudahDiDb.has(e.externalId) && !(urnSebelumnya?.has(e.urnId) ?? false)
  );
}

/**
 * Mengurai Atom XML dari GET /api/public/cap/feed tanpa dependensi XML eksternal.
 */
export function parseCapFeedXml(xml: string): {
  feedUpdated: string | null;
  entries: CapFeedEntry[];
} {
  const feedUpdatedMatch = xml.match(/<feed[\s\S]*?<updated>([^<]+)<\/updated>/i);
  const feedUpdated = feedUpdatedMatch ? feedUpdatedMatch[1].trim() : null;

  const entryBlocks = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
  const entries: CapFeedEntry[] = [];

  for (const block of entryBlocks) {
    const urnId = extractTag(block, "id");
    const title = extractTag(block, "title");
    const updated = extractTag(block, "updated");
    const linkMatch = block.match(/<link[^>]+href=["']([^"']+)["']/i);
    const linkHref = linkMatch ? linkMatch[1].trim() : null;

    let kind: CapFeedEntry["kind"] = "UNKNOWN";
    let externalId = urnId;

    const venMatch = urnId.match(/^urn:magma:ven:(.+)$/i);
    const vonaMatch = urnId.match(/^urn:magma:vona:(.+)$/i);
    if (venMatch) {
      kind = "VEN";
      externalId = venMatch[1].trim();
    } else if (vonaMatch) {
      kind = "VONA";
      externalId = vonaMatch[1].trim();
    }

    if (urnId) {
      entries.push({ urnId, kind, externalId, title, updated, linkHref });
    }
  }

  return { feedUpdated, entries };
}
