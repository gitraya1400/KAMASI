import crypto from "node:crypto";
import { ensureDatabaseReady } from "@/lib/db";
import { getDataFreshness } from "@/lib/magma/sync";
import { formatWib, sanitizeTextInput } from "@/lib/security";
import { getSumbarAreas } from "@/lib/geo/reference";

export type HazardType = "VOLCANO" | "QUAKE" | "TSUNAMI" | "GROUNDMOVE" | "UNKNOWN";
export type ClaimKind = "EVENT" | "STATUS" | "PREDICTION" | "QUESTION";
export type VerdictCode =
  | "STALE_DATA"
  | "CONFLICTING"
  | "MATCHED"
  | "PARTIAL"
  | "NOT_FOUND"
  | "OUT_OF_SCOPE";

export interface EvidenceItem {
  sourceTable: string;
  id: string;
  title: string;
  occurredAt: string;
  summary: string;
  rekomendasi?: string | null;
  shareUrl?: string | null;
}

export interface ClaimVerificationResult {
  cardId: string;
  normalizedQuery: string;
  verdict: VerdictCode;
  verdictLabel: string;
  score: number;
  scoreBreakdown: {
    location: number;
    time: number;
    detail: number;
  };
  extracted: {
    hazardType: HazardType;
    claimKind: ClaimKind;
    volcanoCode: string | null;
    volcanoName: string | null;
    locationText: string | null;
    claimedLevel: number | null;
    claimedMagnitude: number | null;
    isVeryRecentClaim: boolean;
    explicitDate: string | null;
  };
  comparison: Array<{ field: string; klaim: string; magma: string }>;
  evidences: EvidenceItem[];
  explanation: string;
  caveat: string | null;
  tsunamiNotice: string | null;
  attribution: {
    source: string;
    updatedAtWib: string;
    dataMode: "live" | "snapshot";
    disclaimer: string;
  };
}

const VERDICT_LABELS: Record<VerdictCode, string> = {
  STALE_DATA: "⏳ Data belum terkini",
  CONFLICTING: "❌ Bertentangan dengan data MAGMA",
  MATCHED: "✅ Sesuai data MAGMA",
  PARTIAL: "⚠️ Sebagian sesuai",
  NOT_FOUND: "🔍 Belum ditemukan di data MAGMA",
  OUT_OF_SCOPE: "ℹ️ Di luar cakupan / prediksi",
};

const LEVEL_WORDS: Array<{ regex: RegExp; level: number }> = [
  { regex: /\b(level\s*(?:iv|4)|awas)\b/i, level: 4 },
  { regex: /\b(level\s*(?:iii|3)|siaga)\b/i, level: 3 },
  { regex: /\b(level\s*(?:ii|2)|waspada)\b/i, level: 2 },
  { regex: /\b(level\s*(?:i|1)|normal)\b/i, level: 1 },
];

const MONTHS_ID: Record<string, string> = {
  januari: "01",
  februari: "02",
  maret: "03",
  april: "04",
  mei: "05",
  juni: "06",
  juli: "07",
  agustus: "08",
  september: "09",
  oktober: "10",
  november: "11",
  desember: "12",
  des: "12",
  nov: "11",
  okt: "10",
  agu: "08",
  jul: "07",
};

function detectHazardType(text: string): HazardType {
  const hasTsunami = /\btsunami|ombak besar|air laut surut\b/i.test(text);
  const hasVolcano = /\b(gunung|gn\.?|g\.|erupsi|letusan|meletus|lahar|galodo|abu vulkanik|vona|kawah|awan panas|marapi|merapi|talang|tandikat|kerinci|semeru|krakatau|lewotobi|ibu)\b/i.test(text);
  const hasQuake = /\b(gempa|guncangan|magnitudo|m\s*\d|skala richter|episenter|megathrust)\b/i.test(text);
  const hasGm = /\b(gerakan tanah|tanah longsor|longsor|retakan tanah|relokasi|huntap)\b/i.test(text);

  if (hasTsunami && !hasVolcano) return "TSUNAMI";
  if (hasVolcano) return "VOLCANO";
  if (hasQuake) return "QUAKE";
  if (hasGm) return "GROUNDMOVE";
  if (hasTsunami) return "TSUNAMI";
  return "UNKNOWN";
}

function detectClaimKind(text: string): ClaimKind {
  if (/\b(akan terjadi|bakal meletus|diramalkan|prediksi|ramalan|besok|nanti malam|jam \d+ nanti|akan gempa|akan tsunami)\b/i.test(text)) {
    return "PREDICTION";
  }
  if (/\b(level|status|waspada|siaga|awas|normal|tingkat aktivitas)\b/i.test(text) && !/\b(meletus|erupsi|gempa|longsor)\b/i.test(text)) {
    return "STATUS";
  }
  if (/\?$/.test(text.trim()) && !/\b(terjadi|meletus|beredar|viral|video)\b/i.test(text)) {
    return "QUESTION";
  }
  return "EVENT";
}

function extractDateFromText(text: string): string | null {
  const isoMatch = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  const idMatch = text.match(
    /\b(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|des|nov|okt|agu|jul)\s+(20\d{2})\b/i
  );
  if (idMatch) {
    const day = idMatch[1].padStart(2, "0");
    const month = MONTHS_ID[idMatch[2].toLowerCase()];
    const year = idMatch[3];
    if (month) return `${year}-${month}-${day}`;
  }
  return null;
}

function extractMagnitude(text: string): number | null {
  const m = text.match(/(?:magnitudo|mag|m|sr)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
  if (!m) return null;
  const val = Number.parseFloat(m[1].replace(",", "."));
  return Number.isFinite(val) && val > 0 && val < 11 ? val : null;
}

function extractLevel(text: string): number | null {
  for (const lw of LEVEL_WORDS) {
    if (lw.regex.test(text)) return lw.level;
  }
  return null;
}

function dateDistanceScore(targetIsoOrDate: string | null | undefined, explicitDate: string | null, isVeryRecent: boolean): number {
  if (!targetIsoOrDate) return 0.3;
  const normTarget = targetIsoOrDate.slice(0, 10);
  if (explicitDate) {
    if (normTarget === explicitDate) return 1.0;
    const diffDays = Math.abs(new Date(normTarget).getTime() - new Date(explicitDate).getTime()) / 86_400_000;
    if (diffDays <= 1) return 0.75;
    if (diffDays <= 3) return 0.4;
    return 0.1;
  }
  if (isVeryRecent) {
    // Jika mode snapshot/uji, tetap nilai kedekatan tanggal terhadap snapshot terbaru
    return 0.7;
  }
  return 0.85;
}

export function verifyClaimAgainstMagma(
  rawText: string,
  options?: { logToBarometer?: boolean; kabHint?: string; isSimulation?: boolean }
): ClaimVerificationResult {
  const db = ensureDatabaseReady();
  const freshness = getDataFreshness();
  const cleanText = sanitizeTextInput(rawText, 1200);
  const lower = cleanText.toLowerCase();
  const cardId = `KMS-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  const hazardType = detectHazardType(cleanText);
  const claimKind = detectClaimKind(cleanText);
  const claimedLevel = extractLevel(cleanText);
  const claimedMagnitude = extractMagnitude(cleanText);
  const explicitDate = extractDateFromText(cleanText);
  const isVeryRecentClaim = /\b(barusan|baru saja|tadi|hari ini|sekarang|pagi ini|siang ini|malam ini)\b/i.test(lower);
  const mentionsTsunami = /\btsunami\b/i.test(lower);
  const mentionsHoaxCue = /\b(video|viral|beredar|hoaks|hoax|foto)\b/i.test(lower);

  const tsunamiNotice = mentionsTsunami
    ? "Peringatan tsunami resmi hanya dari BMKG. Ikuti arahan BPBD/otoritas setempat."
    : null;

  // Ekstrak gunung api (tangani Marapi vs Merapi secara ketat!)
  const allVolcanoes = db
    .prepare("SELECT code, name, kab, prov, status_level, status_text, status_since, fetched_at FROM volcanoes")
    .all() as Array<{
    code: string;
    name: string;
    kab: string | null;
    prov: string | null;
    status_level: number;
    status_text: string;
    status_since: string | null;
    fetched_at: string;
  }>;

  let matchedVolcano: (typeof allVolcanoes)[number] | null = null;
  for (const v of allVolcanoes) {
    const vName = v.name.toLowerCase();
    const regex = new RegExp(`\\b${vName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (regex.test(lower)) {
      matchedVolcano = v;
      break;
    }
  }
  if (!matchedVolcano && /\bkrakatau\b/i.test(lower)) {
    matchedVolcano = allVolcanoes.find((v) => v.code === "KRA") ?? null;
  }

  // Ekstrak lokasi wilayah Sumbar / Indonesia
  const { areas } = getSumbarAreas();
  let locationText: string | null = null;
  let kabForBarometer = options?.kabHint || "SUMATERA BARAT";

  for (const a of areas) {
    if (lower.includes(a.kec_name.toLowerCase())) {
      locationText = `${a.kec_name}, ${a.kab_name}`;
      kabForBarometer = a.kab_name;
      break;
    }
    const cleanKab = a.kab_name.toLowerCase().replace(/^kabupaten\s+|^kota\s+/i, "");
    if (lower.includes(cleanKab)) {
      locationText = a.kab_name;
      kabForBarometer = a.kab_name;
      break;
    }
  }
  if (!locationText && matchedVolcano) {
    locationText = `${matchedVolcano.name} (${matchedVolcano.prov || "Indonesia"})`;
    if (matchedVolcano.prov?.toLowerCase().includes("sumatera barat")) {
      kabForBarometer = matchedVolcano.kab?.toUpperCase() || "SUMATERA BARAT";
    }
  }

  const baseAttribution = {
    source: "MAGMA Indonesia, PVMBG",
    updatedAtWib: formatWib(freshness.fetchedAt),
    dataMode: freshness.mode,
    disclaimer: "Kamasi bukan kanal peringatan resmi PVMBG.",
  };

  const finalize = (res: Omit<ClaimVerificationResult, "cardId" | "normalizedQuery" | "attribution">): ClaimVerificationResult => {
    if (options?.logToBarometer !== false) {
      try {
        db.prepare(`
          INSERT INTO claim_barometer (id, hazard_type, verdict, kab_name, is_simulation, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(
          cardId,
          hazardType,
          res.verdict,
          kabForBarometer,
          options?.isSimulation ? 1 : 0,
          new Date().toISOString()
        );
      } catch {
        // Jangan gagalkan respons jika logging statistik gagal
      }
    }
    return {
      cardId,
      normalizedQuery: cleanText,
      ...res,
      attribution: baseAttribution,
    };
  };

  // 1. Cek cakupan / prediksi
  if (hazardType === "UNKNOWN" || claimKind === "PREDICTION") {
    return finalize({
      verdict: "OUT_OF_SCOPE",
      verdictLabel: VERDICT_LABELS.OUT_OF_SCOPE,
      score: 0,
      scoreBreakdown: { location: 0, time: 0, detail: 0 },
      extracted: {
        hazardType,
        claimKind,
        volcanoCode: matchedVolcano?.code ?? null,
        volcanoName: matchedVolcano?.name ?? null,
        locationText,
        claimedLevel,
        claimedMagnitude,
        isVeryRecentClaim,
        explicitDate,
      },
      comparison: [],
      evidences: [],
      explanation:
        claimKind === "PREDICTION"
          ? "Klaim berbentuk prediksi waktu/lokasi kejadian. Hingga saat ini letusan gunung api dan gempa bumi tektonik tidak dapat diprediksi hingga jam atau hari pastinya."
          : "Pesan tidak teridentifikasi sebagai klaim bencana geologi (gunung api, gempa bumi, tsunami, atau gerakan tanah) atau belum memuat lokasi/detail yang cukup.",
      caveat: "Selalu rujuk informasi dan rekomendasi resmi PVMBG/BMKG/BPBD, bukan pesan berantai prediksi.",
      tsunamiNotice,
    });
  }

  // 2. Cek klarifikasi hoaks resmi PVMBG (press_releases is_hoax_clarification = 1)
  const hoaxReleases = db
    .prepare(`
      SELECT id, title, published_at, volcano_code, volcano_name, detail_url, content_text
      FROM press_releases
      WHERE is_hoax_clarification = 1
      ORDER BY published_at DESC
    `)
    .all() as Array<{
    id: string;
    title: string;
    published_at: string | null;
    volcano_code: string | null;
    volcano_name: string | null;
    detail_url: string | null;
    content_text: string | null;
  }>;

  for (const hr of hoaxReleases) {
    const matchesVol =
      (matchedVolcano && hr.volcano_code === matchedVolcano.code) ||
      (hr.volcano_name && lower.includes(hr.volcano_name.toLowerCase()));
    const dateOverlap = explicitDate && hr.published_at?.startsWith(explicitDate);
    if (matchesVol && (mentionsHoaxCue || dateOverlap || /\bmeletus|erupsi\b/i.test(lower))) {
      return finalize({
        verdict: "CONFLICTING",
        verdictLabel: VERDICT_LABELS.CONFLICTING,
        score: 0.92,
        scoreBreakdown: { location: 1, time: dateOverlap ? 1 : 0.75, detail: 1 },
        extracted: {
          hazardType,
          claimKind,
          volcanoCode: matchedVolcano?.code ?? hr.volcano_code,
          volcanoName: matchedVolcano?.name ?? hr.volcano_name,
          locationText,
          claimedLevel,
          claimedMagnitude,
          isVeryRecentClaim,
          explicitDate,
        },
        comparison: [
          {
            field: "Klarifikasi Resmi",
            klaim: cleanText.slice(0, 120),
            magma: hr.title,
          },
        ],
        evidences: [
          {
            sourceTable: "press_releases",
            id: hr.id,
            title: hr.title,
            occurredAt: hr.published_at || freshness.fetchedAt,
            summary: (hr.content_text || hr.title).slice(0, 280),
            shareUrl: hr.detail_url,
          },
        ],
        explanation: `Klaim cocok dengan laporan khusus klarifikasi hoaks resmi PVMBG: "${hr.title}".`,
        caveat: "Jangan meneruskan kembali video/narasi tersebut sebelum memastikan tautan resmi PVMBG.",
        tsunamiNotice,
      });
    }
  }

  // 3. Cek kontradiksi eksplisit level gunung api
  if (matchedVolcano && claimedLevel !== null && claimedLevel !== matchedVolcano.status_level) {
    const varRow = db
      .prepare("SELECT noticenumber, tanggal, rekomendasi, share_url FROM var_reports WHERE volcano_code = ? LIMIT 1")
      .get(matchedVolcano.code) as
      | { noticenumber: string; tanggal: string | null; rekomendasi: string | null; share_url: string | null }
      | undefined;

    return finalize({
      verdict: "CONFLICTING",
      verdictLabel: VERDICT_LABELS.CONFLICTING,
      score: 0.95,
      scoreBreakdown: { location: 1, time: 0.9, detail: 1 },
      extracted: {
        hazardType: "VOLCANO",
        claimKind: "STATUS",
        volcanoCode: matchedVolcano.code,
        volcanoName: matchedVolcano.name,
        locationText,
        claimedLevel,
        claimedMagnitude,
        isVeryRecentClaim,
        explicitDate,
      },
      comparison: [
        {
          field: `Status G. ${matchedVolcano.name}`,
          klaim: `Level ${claimedLevel}`,
          magma: `${matchedVolcano.status_text} (berlaku sejak ${matchedVolcano.status_since || "-"})`,
        },
      ],
      evidences: [
        {
          sourceTable: "volcanoes",
          id: matchedVolcano.code,
          title: `Status Resmi G. ${matchedVolcano.name}: ${matchedVolcano.status_text}`,
          occurredAt: matchedVolcano.status_since || matchedVolcano.fetched_at,
          summary: `Tingkat aktivitas resmi G. ${matchedVolcano.name} di MAGMA adalah ${matchedVolcano.status_text}.`,
          rekomendasi: varRow?.rekomendasi ?? null,
          shareUrl: varRow?.share_url ?? null,
        },
      ],
      explanation: `Bertentangan dengan data MAGMA: G. ${matchedVolcano.name} saat ini berstatus ${matchedVolcano.status_text}, bukan Level ${claimedLevel}.`,
      caveat: null,
      tsunamiNotice,
    });
  }

  // 4. Gerbang kesegaran data untuk klaim 'hari ini / barusan'
  if (isVeryRecentClaim && !explicitDate && freshness.isStaleForLiveClaims) {
    return finalize({
      verdict: "STALE_DATA",
      verdictLabel: VERDICT_LABELS.STALE_DATA,
      score: 0,
      scoreBreakdown: { location: matchedVolcano || locationText ? 0.8 : 0, time: 0, detail: 0 },
      extracted: {
        hazardType,
        claimKind,
        volcanoCode: matchedVolcano?.code ?? null,
        volcanoName: matchedVolcano?.name ?? null,
        locationText,
        claimedLevel,
        claimedMagnitude,
        isVeryRecentClaim,
        explicitDate,
      },
      comparison: [],
      evidences: [],
      explanation: `Klaim merujuk pada kejadian "hari ini / barusan", sementara basis data Kamasi saat ini berada pada mode ${freshness.mode.toUpperCase()} per ${formatWib(freshness.fetchedAt)}. Sistem dilarang menyatakan klaim "hari ini" sesuai (✅) saat data melewati ambang kesegaran.`,
      caveat: "Periksa langsung portal magma.esdm.go.id atau jalankan sinkronisasi live dengan kredensial aktif.",
      tsunamiNotice,
    });
  }

  // 5. Pencarian kandidat bukti & skoring (0.40*lokasi + 0.30*waktu + 0.30*detail)
  if (hazardType === "VOLCANO") {
    const evidences: EvidenceItem[] = [];
    let bestScore = 0;
    let bestBreakdown = { location: 0, time: 0, detail: 0 };
    const comparison: Array<{ field: string; klaim: string; magma: string }> = [];

    if (matchedVolcano) {
      const vens = db
        .prepare("SELECT * FROM vens WHERE volcano_code = ? ORDER BY occurred_at DESC LIMIT 3")
        .all(matchedVolcano.code) as Array<{
        id: string;
        volcano_name: string;
        occurred_at: string;
        local_datetime: string | null;
        tingkat_aktivitas: string | null;
        rekomendasi: string | null;
        visual_desc: string | null;
        share_url: string | null;
      }>;

      for (const e of vens) {
        const locS = 1.0;
        const timeS = dateDistanceScore(e.local_datetime || e.occurred_at, explicitDate, isVeryRecentClaim);
        const detailS = /\berupsi|letusan|meletus|abu|seismogram\b/i.test(lower) ? 0.95 : 0.8;
        const total = Number((0.4 * locS + 0.3 * timeS + 0.3 * detailS).toFixed(2));
        if (total > bestScore) {
          bestScore = total;
          bestBreakdown = { location: locS, time: timeS, detail: detailS };
        }
        evidences.push({
          sourceTable: "vens",
          id: e.id,
          title: `Erupsi G. ${e.volcano_name} (${e.local_datetime || e.occurred_at})`,
          occurredAt: e.local_datetime || e.occurred_at,
          summary: e.visual_desc || `Laporan letusan G. ${e.volcano_name}.`,
          rekomendasi: e.rekomendasi,
          shareUrl: e.share_url,
        });
      }

      const vonas = db
        .prepare("SELECT * FROM vonas WHERE volcano_code = ? ORDER BY issued_at DESC LIMIT 2")
        .all(matchedVolcano.code) as Array<{
        uuid: string;
        noticenumber: string;
        volcano_name: string;
        issued_at: string;
        cu_code: string | null;
        description: string | null;
        share_url: string | null;
      }>;
      for (const vn of vonas) {
        const locS = 1.0;
        const timeS = dateDistanceScore(vn.issued_at, explicitDate, isVeryRecentClaim);
        const detailS = /\b(vona|abu|penerbangan|pesawat)\b/i.test(lower) ? 0.95 : 0.75;
        const total = Number((0.4 * locS + 0.3 * timeS + 0.3 * detailS).toFixed(2));
        if (total > bestScore) {
          bestScore = total;
          bestBreakdown = { location: locS, time: timeS, detail: detailS };
        }
        evidences.push({
          sourceTable: "vonas",
          id: vn.uuid,
          title: `VONA ${vn.volcano_name} [${vn.cu_code || "-"}] (${vn.noticenumber})`,
          occurredAt: vn.issued_at,
          summary: vn.description || "Notice penerbangan abu vulkanik.",
          shareUrl: vn.share_url,
        });
      }

      const varRow = db
        .prepare("SELECT noticenumber, tanggal, visual_text, rekomendasi, share_url FROM var_reports WHERE volcano_code = ? LIMIT 1")
        .get(matchedVolcano.code) as
        | { noticenumber: string; tanggal: string | null; visual_text: string | null; rekomendasi: string | null; share_url: string | null }
        | undefined;

      if (varRow && (claimKind === "STATUS" || evidences.length === 0 || claimedLevel === matchedVolcano.status_level)) {
        const locS = 1.0;
        const timeS = claimKind === "STATUS" || claimedLevel !== null ? 0.95 : dateDistanceScore(varRow.tanggal, explicitDate, isVeryRecentClaim);
        const detailS = claimedLevel === matchedVolcano.status_level ? 1.0 : 0.75;
        const total = Number((0.4 * locS + 0.3 * timeS + 0.3 * detailS).toFixed(2));
        if (total > bestScore) {
          bestScore = total;
          bestBreakdown = { location: locS, time: timeS, detail: detailS };
        }
        evidences.push({
          sourceTable: "var_reports",
          id: `${matchedVolcano.code}-${varRow.noticenumber}`,
          title: `VAR G. ${matchedVolcano.name} — ${matchedVolcano.status_text} (${varRow.tanggal || "-"})`,
          occurredAt: varRow.tanggal || matchedVolcano.fetched_at,
          summary: varRow.visual_text || `Status resmi G. ${matchedVolcano.name}: ${matchedVolcano.status_text}.`,
          rekomendasi: varRow.rekomendasi,
          shareUrl: varRow.share_url,
        });
      }
    }

    if (bestScore >= 0.8 && comparison.length === 0) {
      return finalize({
        verdict: "MATCHED",
        verdictLabel: VERDICT_LABELS.MATCHED,
        score: bestScore,
        scoreBreakdown: bestBreakdown,
        extracted: {
          hazardType,
          claimKind,
          volcanoCode: matchedVolcano?.code ?? null,
          volcanoName: matchedVolcano?.name ?? null,
          locationText,
          claimedLevel,
          claimedMagnitude,
          isVeryRecentClaim,
          explicitDate,
        },
        comparison,
        evidences: evidences.slice(0, 3),
        explanation: `Informasi sesuai dengan catatan resmi MAGMA untuk G. ${matchedVolcano?.name}.`,
        caveat: null,
        tsunamiNotice,
      });
    }

    if (bestScore >= 0.5) {
      return finalize({
        verdict: "PARTIAL",
        verdictLabel: VERDICT_LABELS.PARTIAL,
        score: bestScore,
        scoreBreakdown: bestBreakdown,
        extracted: {
          hazardType,
          claimKind,
          volcanoCode: matchedVolcano?.code ?? null,
          volcanoName: matchedVolcano?.name ?? null,
          locationText,
          claimedLevel,
          claimedMagnitude,
          isVeryRecentClaim,
          explicitDate,
        },
        comparison,
        evidences: evidences.slice(0, 3),
        explanation: `Terdapat catatan resmi terkait G. ${matchedVolcano?.name} di MAGMA, namun waktu atau detail spesifik klaim hanya cocok sebagian.`,
        caveat: "Periksa tanggal kejadian dan rekomendasi asli pada bukti terlampir.",
        tsunamiNotice,
      });
    }

    return finalize({
      verdict: "NOT_FOUND",
      verdictLabel: VERDICT_LABELS.NOT_FOUND,
      score: bestScore,
      scoreBreakdown: bestBreakdown,
      extracted: {
        hazardType,
        claimKind,
        volcanoCode: matchedVolcano?.code ?? null,
        volcanoName: matchedVolcano?.name ?? null,
        locationText,
        claimedLevel,
        claimedMagnitude,
        isVeryRecentClaim,
        explicitDate,
      },
      comparison: [],
      evidences: evidences.slice(0, 3),
      explanation: matchedVolcano
        ? `Tidak ditemukan kejadian erupsi baru untuk G. ${matchedVolcano.name} yang cocok dengan tanggal/detail klaim tersebut.`
        : "Nama gunung api atau detail kejadian tidak cocok dengan catatan aktivitas/erupsi di basis data MAGMA saat ini.",
      caveat:
        "Ini bukan bukti kejadian tidak terjadi. Pastikan memeriksa kanal resmi PVMBG dan informasi BPBD setempat.",
      tsunamiNotice,
    });
  }

  if (hazardType === "QUAKE" || hazardType === "TSUNAMI") {
    const quakes = db
      .prepare("SELECT * FROM quake_studies ORDER BY local_datetime DESC LIMIT 30")
      .all() as Array<{
      id: string;
      judul: string;
      local_datetime: string | null;
      magnitude: number | null;
      kedalaman_km: number | null;
      lokasi: string | null;
      kota_terdekat: string | null;
      berpotensi_tsunami: number;
      rekomendasi_text: string | null;
      deskripsi_text: string | null;
      share_url: string | null;
    }>;

    let bestQuake: (typeof quakes)[number] | null = null;
    let bestScore = 0;
    let bestBreakdown = { location: 0, time: 0, detail: 0 };
    const comparison: Array<{ field: string; klaim: string; magma: string }> = [];

    for (const q of quakes) {
      const hay = `${q.judul} ${q.lokasi || ""} ${q.kota_terdekat || ""}`.toLowerCase();
      const tokens = lower
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 4 && !["gempa", "bumi", "terjadi", "tsunami", "magnitudo", "berpotensi", "tanggal", "barusan", "kemarin"].includes(w));
      const locHits = tokens.filter((t) => hay.includes(t)).length;
      const locS = locHits > 0 ? Math.min(1, 0.65 + locHits * 0.2) : 0;
      if (locS === 0) continue;

      const timeS = dateDistanceScore(q.local_datetime, explicitDate, isVeryRecentClaim);
      let detailS = 0.85;
      if (claimedMagnitude !== null && q.magnitude !== null) {
        const diffMag = Math.abs(claimedMagnitude - q.magnitude);
        if (diffMag <= 0.2) detailS = 1.0;
        else if (diffMag <= 0.5) detailS = 0.65;
        else detailS = 0.25;
      }
      if (mentionsTsunami && !q.berpotensi_tsunami && /\bberpotensi tsunami|tsunami\b/i.test(lower)) {
        detailS = Math.min(detailS, 0.3);
      }

      const total = Number((0.4 * locS + 0.3 * timeS + 0.3 * detailS).toFixed(2));
      if (total > bestScore) {
        bestScore = total;
        bestQuake = q;
        bestBreakdown = { location: locS, time: timeS, detail: detailS };
      }
    }

    if (bestQuake) {
      if (claimedMagnitude !== null && bestQuake.magnitude !== null && Math.abs(claimedMagnitude - bestQuake.magnitude) > 0.3) {
        comparison.push({
          field: "Magnitudo",
          klaim: `M ${claimedMagnitude}`,
          magma: `M ${bestQuake.magnitude}`,
        });
      }
      if (mentionsTsunami) {
        comparison.push({
          field: "Potensi Tsunami (Kajian PVMBG)",
          klaim: "Disebut berpotensi tsunami",
          magma: bestQuake.berpotensi_tsunami ? "Ya (berpotensi tsunami)" : "Tidak berpotensi tsunami",
        });
      }

      const ev: EvidenceItem = {
        sourceTable: "quake_studies",
        id: bestQuake.id,
        title: bestQuake.judul,
        occurredAt: bestQuake.local_datetime || freshness.fetchedAt,
        summary: `Lokasi: ${bestQuake.kota_terdekat || bestQuake.lokasi || "-"} | M ${bestQuake.magnitude ?? "-"} | Kedalaman ${bestQuake.kedalaman_km ?? "-"} km.`,
        rekomendasi: bestQuake.rekomendasi_text,
        shareUrl: bestQuake.share_url,
      };

      const verdict: VerdictCode =
        bestScore >= 0.8 && comparison.every((c) => c.field !== "Magnitudo") && !(mentionsTsunami && !bestQuake.berpotensi_tsunami)
          ? "MATCHED"
          : bestScore >= 0.5
          ? "PARTIAL"
          : "NOT_FOUND";

      return finalize({
        verdict,
        verdictLabel: VERDICT_LABELS[verdict],
        score: bestScore,
        scoreBreakdown: bestBreakdown,
        extracted: {
          hazardType,
          claimKind,
          volcanoCode: null,
          volcanoName: null,
          locationText: bestQuake.kota_terdekat || bestQuake.lokasi || locationText,
          claimedLevel,
          claimedMagnitude,
          isVeryRecentClaim,
          explicitDate,
        },
        comparison,
        evidences: [ev],
        explanation:
          verdict === "MATCHED"
            ? "Klaim sesuai dengan kajian geologi gempa bumi PVMBG yang tercatat di MAGMA."
            : "Lokasi gempa ditemukan di kajian MAGMA, tetapi terdapat perbedaan angka magnitudo, status tsunami, atau waktu.",
        caveat: "MAGMA hanya memuat kajian geologi gempa dirasakan / M > 5,0 — bukan katalog real-time seluruh gempa.",
        tsunamiNotice,
      });
    }

    return finalize({
      verdict: "NOT_FOUND",
      verdictLabel: VERDICT_LABELS.NOT_FOUND,
      score: 0,
      scoreBreakdown: { location: 0, time: 0, detail: 0 },
      extracted: {
        hazardType,
        claimKind,
        volcanoCode: null,
        volcanoName: null,
        locationText,
        claimedLevel,
        claimedMagnitude,
        isVeryRecentClaim,
        explicitDate,
      },
      comparison: [],
      evidences: [],
      explanation: "Kejadian gempa/tsunami yang disebut tidak ditemukan dalam kajian geologi gempa MAGMA yang tersimpan saat ini.",
      caveat:
        "Ini bukan bukti kejadian tidak terjadi. MAGMA hanya memuat kajian gempa tertentu (dirasakan / M > 5,0). Rujuk InfoBMKG untuk katalog gempa & tsunami real-time.",
      tsunamiNotice,
    });
  }

  // GROUNDMOVE
  const gms = db
    .prepare("SELECT * FROM ground_movements ORDER BY local_datetime DESC LIMIT 20")
    .all() as Array<{
    id: string;
    judul: string;
    local_datetime: string | null;
    provinsi: string | null;
    kabupaten_kota: string | null;
    kecamatan: string | null;
    rekomendasi: string | null;
    share_url: string | null;
  }>;

  let bestGm: (typeof gms)[number] | null = null;
  let bestGmScore = 0;
  for (const gm of gms) {
    const hay = `${gm.judul} ${gm.provinsi || ""} ${gm.kabupaten_kota || ""} ${gm.kecamatan || ""}`.toLowerCase();
    const tokens = lower.split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
    const hits = tokens.filter((t) => hay.includes(t) && !["longsor", "tanah", "gerakan", "terjadi"].includes(wIn(t))).length;
    if (hits > 0) {
      const score = Number((0.4 * Math.min(1, 0.7 + hits * 0.15) + 0.3 * dateDistanceScore(gm.local_datetime, explicitDate, isVeryRecentClaim) + 0.3 * 0.85).toFixed(2));
      if (score > bestGmScore) {
        bestGmScore = score;
        bestGm = gm;
      }
    }
  }

  if (bestGm && bestGmScore >= 0.5) {
    const verdict: VerdictCode = bestGmScore >= 0.8 ? "MATCHED" : "PARTIAL";
    return finalize({
      verdict,
      verdictLabel: VERDICT_LABELS[verdict],
      score: bestGmScore,
      scoreBreakdown: { location: 0.9, time: 0.8, detail: 0.85 },
      extracted: {
        hazardType: "GROUNDMOVE",
        claimKind,
        volcanoCode: null,
        volcanoName: null,
        locationText: `${bestGm.kecamatan || ""}, ${bestGm.kabupaten_kota || ""}`.trim(),
        claimedLevel,
        claimedMagnitude,
        isVeryRecentClaim,
        explicitDate,
      },
      comparison: [],
      evidences: [
        {
          sourceTable: "ground_movements",
          id: bestGm.id,
          title: bestGm.judul,
          occurredAt: bestGm.local_datetime || freshness.fetchedAt,
          summary: `${bestGm.kecamatan || "-"}, ${bestGm.kabupaten_kota || "-"}, ${bestGm.provinsi || "-"}`,
          rekomendasi: bestGm.rekomendasi,
          shareUrl: bestGm.share_url,
        },
      ],
      explanation: "Terdapat laporan tanggapan/penyelidikan gerakan tanah PVMBG yang relevan dengan wilayah tersebut.",
      caveat: null,
      tsunamiNotice,
    });
  }

  return finalize({
    verdict: "NOT_FOUND",
    verdictLabel: VERDICT_LABELS.NOT_FOUND,
    score: 0,
    scoreBreakdown: { location: 0, time: 0, detail: 0 },
    extracted: {
      hazardType: "GROUNDMOVE",
      claimKind,
      volcanoCode: null,
      volcanoName: null,
      locationText,
      claimedLevel,
      claimedMagnitude,
      isVeryRecentClaim,
      explicitDate,
    },
    comparison: [],
    evidences: [],
    explanation: "Tidak ditemukan laporan tanggapan gerakan tanah MAGMA untuk wilayah dan waktu tersebut.",
    caveat:
      "Ini bukan bukti kejadian tidak terjadi. MAGMA hanya memuat kejadian yang memiliki laporan pemeriksaan/tanggapan resmi PVMBG.",
    tsunamiNotice,
  });
}

function wIn(s: string): string {
  return s;
}
