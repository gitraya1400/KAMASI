/**
 * Pesan WhatsApp penugasan relawan (guide F5, 7.3 aturan 4, 7.5).
 * Isi wajib: teks resmi A apa adanya + tugas aman dari Pemda + larangan zona (kalimat A) + tautan lapor.
 * Usulan tim (B) TIDAK PERNAH masuk pesan; dicek ulang oleh assertNoUsulanB sebelum disimpan.
 */

export interface WaInput {
  pemda: string;
  relawan: string;
  tugas: { id: string; judul: string; deskripsi: string; kecName: string | null; kabName: string; lat: number | null; lon: number | null; zonaKrb: string | null; zonaSumber: "magma" | "estimasi" | null };
  lembar: { title: string; status: string; officialText: string; officialNumber: string | null; shareUrl: string | null; t0: string };
  klausaLarangan: string[];
  klausaWaspada: string[];
  laporUrl: string;
  isSimulation: boolean;
}

function titleCase(s: string): string {
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/^Kabupaten\s+/, "Kab. ");
}

function fmtWib(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}

export function buildWaMessage(i: WaInput): string {
  const lines: string[] = [];
  if (i.isSimulation) lines.push("[SIMULASI — latihan, bukan kejadian nyata]", "");
  lines.push(`*PENUGASAN RELAWAN — ${i.pemda}*`, `Untuk: ${i.relawan}`, "");

  lines.push(`*Tugas:* ${i.tugas.judul}`, i.tugas.deskripsi);
  const lokasi = [i.tugas.kecName, titleCase(i.tugas.kabName)].filter(Boolean).join(", ");
  const zona = i.tugas.zonaKrb ? ` (${i.tugas.zonaSumber === "magma" ? "zona" : "perkiraan zona"} ${i.tugas.zonaKrb})` : "";
  lines.push(`*Lokasi:* ${lokasi}${zona}`);
  if (i.tugas.lat !== null && i.tugas.lon !== null) {
    lines.push(`https://www.openstreetmap.org/?mlat=${i.tugas.lat.toFixed(5)}&mlon=${i.tugas.lon.toFixed(5)}#map=15/${i.tugas.lat.toFixed(5)}/${i.tugas.lon.toFixed(5)}`);
  }
  lines.push("");

  // Kalimat diambil apa adanya dari teks A; dipisah agar imbauan waspada tidak terbaca sebagai larangan
  if (i.klausaLarangan.length > 0) {
    lines.push("*⛔ LARANGAN (teks resmi):*");
    for (const k of i.klausaLarangan) lines.push(`- ${k}`);
    lines.push("");
  }
  if (i.klausaWaspada.length > 0) {
    lines.push("*⚠️ WASPADA (teks resmi):*");
    for (const k of i.klausaWaspada) lines.push(`- ${k}`);
    lines.push("");
  }

  lines.push(`*REKOMENDASI RESMI PVMBG (apa adanya)*`, `${i.lembar.title} · ${i.lembar.status}`);
  lines.push(`Terbit ${fmtWib(i.lembar.t0)} WIB${i.lembar.officialNumber ? ` · No. ${i.lembar.officialNumber}` : ""}`);
  lines.push(i.lembar.officialText.trim());
  lines.push(`Sumber: MAGMA Indonesia, PVMBG${i.lembar.shareUrl ? ` ${i.lembar.shareUrl}` : ""}`, "");

  lines.push(`*Lapor kondisi lapangan:* ${i.laporUrl}`, "");
  lines.push(`Dikirim lewat SIAGA OPS atas persetujuan ${i.pemda}. SIAGA OPS bukan kanal peringatan resmi.`);
  return lines.join("\n");
}

/** Aturan 4 guide 7.3: tolak pesan bila ada teks usulan B yang ikut masuk. */
export function assertNoUsulanB(message: string, usulanB: Array<{ suggestedAction: string }>): void {
  const leaked = usulanB.find((b) => b.suggestedAction && message.includes(b.suggestedAction));
  if (leaked) throw new Error("Pesan memuat usulan tim (B); dibatalkan.");
}

/** Nomor Indonesia ke format wa.me (628…). Kosong/tidak sah → null, WhatsApp akan meminta memilih kontak. */
export function normalizeWaNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("0")) d = `62${d.slice(1)}`;
  if (d.startsWith("8")) d = `62${d}`;
  return /^62\d{8,13}$/.test(d) ? d : null;
}

export function waLink(number: string | null, text: string): string {
  return `https://wa.me/${number ?? ""}?text=${encodeURIComponent(text)}`;
}
