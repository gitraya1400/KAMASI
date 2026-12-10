import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { getServerConfig } from "@/lib/env";
import { stripHtmlToText } from "@/lib/security";

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function statusTextFromLevel(level: number): string {
  switch (level) {
    case 4:
      return "Level IV (Awas)";
    case 3:
      return "Level III (Siaga)";
    case 2:
      return "Level II (Waspada)";
    default:
      return "Level I (Normal)";
  }
}

interface SnapshotData {
  snapshot_meta: { fetched_at: string; source: string; note: string };
  volcanoes: Array<{
    ga_code: string;
    smithsonian_id?: number;
    ga_nama_gapi: string;
    ga_kab_gapi?: string;
    ga_prov_gapi?: string;
    ga_elev_gapi?: number;
    ga_lat_gapi: number;
    ga_lon_gapi: number;
    ga_status: number;
    has_vona?: boolean;
    url?: string;
    since?: { date?: string };
  }>;
  status_date?: {
    url?: string;
    latest?: Array<{
      level: number;
      status: string;
      daftar_gunungapi?: Array<{ name: string; date: string }>;
    }>;
  };
  vars?: Array<{
    gunung_api: { code: string };
    laporan_terakhir: {
      noticenumber: string;
      tanggal?: string;
      dibuat_oleh?: string;
      visual?: { deskripsi?: string; lainnya?: string; foto?: string };
      klimatologi?: { deskripsi?: string };
      gempa?: { deskripsi?: string[] };
      rekomendasi?: string;
    };
    share?: { url?: string; photo?: string };
  }>;
  vens?: Array<{
    id: string;
    code_ga: string;
    nama_gunung_api: string;
    iso_datetime?: string;
    local_datetime?: string;
    tingkat_aktivitas?: string;
    rekomendasi?: string;
    deskripsi?: { visual?: string; instrumental?: string };
    foto?: string | null;
    share?: { url?: string };
  }>;
  vonas?: Array<{
    uuid: string;
    noticenumber: string;
    code_id: string;
    volcano?: string;
    issued?: string;
    issued_utc?: string;
    cu_code?: string;
    prev_code?: string;
    vch_summit?: number;
    vch_asl?: number;
    description?: string;
    type?: string;
    share?: { url?: string };
  }>;
  press_releases?: Array<{
    id: string;
    route: string;
    title: string;
    letter_number?: string;
    date?: string;
    volcano?: { code?: string; name?: string } | null;
    detail_url?: string;
    content?: string;
  }>;
  quakes?: Array<{
    id: string;
    judul: string;
    date?: string;
    local_datetime?: string;
    magnitude?: number;
    kedalaman?: number;
    latitude?: number;
    longitude?: number;
    lokasi?: string;
    kota_terdekat?: string;
    berpotensi_tsunami?: boolean;
    rekomendasi?: string;
    deskripsi?: string;
    share?: { url?: string };
  }>;
  ground_movements?: Array<{
    id: string;
    judul: string;
    local_datetime?: string;
    latitude?: number;
    longitude?: number;
    provinsi?: string;
    kabupaten_kota?: string;
    kecamatan?: string;
    kelurahan?: string;
    kerentanan?: string;
    rekomendasi?: string;
    share?: { url?: string };
  }>;
  visuals?: Array<{
    id: string;
    volcano_code: string;
    volcano_name?: string;
    station?: string;
    sensor?: string;
    captured_at?: string;
    urls?: string[];
  }>;
  helicorders?: Array<{
    scnl: string;
    volcano_code: string;
    volcano_name?: string;
    station?: string;
    preview?: { url?: string };
  }>;
  rektek?: Record<string, unknown>;
  statistics?: Record<string, unknown>;
  sample_mylocation?: Array<{ lat: number; lng: number; data: unknown }>;
}

export function seedDatabaseIfEmpty(db: DatabaseSync): void {
  const volcanoCount = (db.prepare("SELECT COUNT(*) AS cnt FROM volcanoes").get() as { cnt: number }).cnt;
  if (volcanoCount === 0) {
    seedMagmaSnapshot(db);
  }

  const staffCount = (db.prepare("SELECT COUNT(*) AS cnt FROM staff_users").get() as { cnt: number }).cnt;
  if (staffCount === 0) {
    seedStaffUsers(db);
  }

  const checkinCount = (db.prepare("SELECT COUNT(*) AS cnt FROM victim_checkins").get() as { cnt: number }).cnt;
  if (checkinCount === 0) {
    seedHilirSimulation(db);
  }
}

function seedMagmaSnapshot(db: DatabaseSync): void {
  const snapshotPath = path.resolve(process.cwd(), "data", "snapshot", "magma_snapshot.json");
  if (!fs.existsSync(snapshotPath)) return;

  const snap = JSON.parse(fs.readFileSync(snapshotPath, "utf8")) as SnapshotData;
  const fetchedAt = snap.snapshot_meta?.fetched_at || "2026-12-05T12:45:00+07:00";

  const statusTextByName = new Map<string, { text: string; date?: string }>();
  for (const grp of snap.status_date?.latest ?? []) {
    for (const v of grp.daftar_gunungapi ?? []) {
      statusTextByName.set(v.name.toLowerCase(), { text: grp.status, date: v.date });
    }
  }

  db.exec("BEGIN");
  try {
    const insVolcano = db.prepare(`
      INSERT OR REPLACE INTO volcanoes (
        code, smithsonian_id, name, kab, prov, elev_m, lat, lon,
        status_level, status_text, status_since, has_vona, var_url, fetched_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const v of snap.volcanoes ?? []) {
      const sd = statusTextByName.get(v.ga_nama_gapi.toLowerCase());
      insVolcano.run(
        v.ga_code,
        v.smithsonian_id ?? null,
        v.ga_nama_gapi,
        v.ga_kab_gapi ?? null,
        v.ga_prov_gapi ?? null,
        v.ga_elev_gapi ?? null,
        v.ga_lat_gapi,
        v.ga_lon_gapi,
        v.ga_status,
        sd?.text ?? statusTextFromLevel(v.ga_status),
        v.since?.date ?? sd?.date ?? null,
        v.has_vona ? 1 : 0,
        v.url ?? null,
        fetchedAt
      );
    }

    const insVar = db.prepare(`
      INSERT OR REPLACE INTO var_reports (
        noticenumber, volcano_code, tanggal, author, visual_text, klimatologi_text,
        gempa_json, rekomendasi, share_url, photo_url, raw_payload, fetched_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of snap.vars ?? []) {
      const lr = item.laporan_terakhir;
      if (!item.gunung_api?.code || !lr?.noticenumber) continue;
      insVar.run(
        lr.noticenumber,
        item.gunung_api.code,
        lr.tanggal ?? null,
        lr.dibuat_oleh ?? null,
        stripHtmlToText([lr.visual?.deskripsi, lr.visual?.lainnya].filter(Boolean).join(" ")),
        stripHtmlToText(lr.klimatologi?.deskripsi),
        JSON.stringify(lr.gempa?.deskripsi ?? []),
        stripHtmlToText(lr.rekomendasi),
        item.share?.url ?? null,
        item.share?.photo ?? lr.visual?.foto ?? null,
        JSON.stringify(item),
        fetchedAt
      );
    }

    const insVen = db.prepare(`
      INSERT OR REPLACE INTO vens (
        id, volcano_code, volcano_name, occurred_at, local_datetime, tingkat_aktivitas,
        rekomendasi, visual_desc, instrumental_desc, foto_url, share_url, raw_payload, fetched_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const e of snap.vens ?? []) {
      insVen.run(
        e.id,
        e.code_ga,
        e.nama_gunung_api,
        e.iso_datetime || e.local_datetime || fetchedAt,
        e.local_datetime ?? null,
        e.tingkat_aktivitas ?? null,
        stripHtmlToText(e.rekomendasi),
        stripHtmlToText(e.deskripsi?.visual),
        stripHtmlToText(e.deskripsi?.instrumental),
        e.foto ?? null,
        e.share?.url ?? null,
        JSON.stringify(e),
        fetchedAt
      );
    }

    const insVona = db.prepare(`
      INSERT OR REPLACE INTO vonas (
        uuid, noticenumber, volcano_code, volcano_name, issued_at, cu_code, prev_code,
        vch_summit, vch_asl, description, type, share_url, raw_payload, fetched_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const vn of snap.vonas ?? []) {
      insVona.run(
        vn.uuid,
        vn.noticenumber,
        vn.code_id,
        vn.volcano ?? vn.code_id,
        vn.issued_utc || vn.issued || fetchedAt,
        vn.cu_code ?? null,
        vn.prev_code ?? null,
        vn.vch_summit ?? null,
        vn.vch_asl ?? null,
        stripHtmlToText(vn.description),
        vn.type ?? "REAL",
        vn.share?.url ?? null,
        JSON.stringify(vn),
        fetchedAt
      );
    }

    const insPress = db.prepare(`
      INSERT OR REPLACE INTO press_releases (
        id, route, title, letter_number, published_at, volcano_code, volcano_name,
        detail_url, is_hoax_clarification, content_text, raw_payload, fetched_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of snap.press_releases ?? []) {
      const isHoax = /hoaks|hoax|klarifikasi|konfirmasi video/i.test(p.title) ? 1 : 0;
      insPress.run(
        p.id,
        p.route,
        p.title,
        p.letter_number ?? null,
        p.date ?? null,
        p.volcano?.code ?? null,
        p.volcano?.name ?? null,
        p.detail_url ?? null,
        isHoax,
        stripHtmlToText(p.content),
        JSON.stringify(p),
        fetchedAt
      );
    }

    const insQuake = db.prepare(`
      INSERT OR REPLACE INTO quake_studies (
        id, judul, occurred_at, local_datetime, magnitude, kedalaman_km, lat, lon,
        lokasi, kota_terdekat, berpotensi_tsunami, rekomendasi_text, deskripsi_text,
        share_url, raw_payload, fetched_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const q of snap.quakes ?? []) {
      insQuake.run(
        q.id,
        q.judul,
        q.local_datetime ? `${q.local_datetime.replace(" ", "T")}+07:00` : q.date ?? fetchedAt,
        q.local_datetime ?? q.date ?? null,
        q.magnitude ?? null,
        q.kedalaman ?? null,
        q.latitude ?? null,
        q.longitude ?? null,
        q.lokasi ?? null,
        q.kota_terdekat ?? null,
        q.berpotensi_tsunami ? 1 : 0,
        stripHtmlToText(q.rekomendasi),
        stripHtmlToText(q.deskripsi),
        q.share?.url ?? null,
        JSON.stringify(q),
        fetchedAt
      );
    }

    const insGm = db.prepare(`
      INSERT OR REPLACE INTO ground_movements (
        id, judul, local_datetime, lat, lon, provinsi, kabupaten_kota, kecamatan,
        kelurahan, kerentanan, rekomendasi, share_url, raw_payload, fetched_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const gm of snap.ground_movements ?? []) {
      insGm.run(
        gm.id,
        gm.judul,
        gm.local_datetime ?? null,
        gm.latitude ?? null,
        gm.longitude ?? null,
        gm.provinsi ?? null,
        gm.kabupaten_kota ?? null,
        gm.kecamatan ?? null,
        gm.kelurahan ?? null,
        stripHtmlToText(gm.kerentanan),
        stripHtmlToText(gm.rekomendasi),
        gm.share?.url ?? null,
        JSON.stringify(gm),
        fetchedAt
      );
    }

    const insVis = db.prepare(`
      INSERT OR REPLACE INTO visuals (id, volcano_code, volcano_name, station, sensor, captured_at, image_url, fetched_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const vis of snap.visuals ?? []) {
      insVis.run(
        vis.id,
        vis.volcano_code,
        vis.volcano_name ?? null,
        vis.station ?? null,
        vis.sensor ?? null,
        vis.captured_at ?? null,
        vis.urls?.[0] ?? null,
        fetchedAt
      );
    }

    const insHeli = db.prepare(`
      INSERT OR REPLACE INTO helicorders (scnl, volcano_code, volcano_name, station, preview_url, fetched_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const h of snap.helicorders ?? []) {
      insHeli.run(
        h.scnl,
        h.volcano_code,
        h.volcano_name ?? null,
        h.station ?? null,
        h.preview?.url ?? null,
        fetchedAt
      );
    }

    const insKv = db.prepare("INSERT OR REPLACE INTO kv_cache (cache_key, payload_json, fetched_at) VALUES (?, ?, ?)");
    if (snap.rektek) insKv.run("rektek", JSON.stringify(snap.rektek), fetchedAt);
    if (snap.statistics) insKv.run("statistics", JSON.stringify(snap.statistics), fetchedAt);

    const insMyLoc = db.prepare("INSERT OR REPLACE INTO mylocation_cache (lat_r, lng_r, payload_json, fetched_at) VALUES (?, ?, ?, ?)");
    for (const sample of snap.sample_mylocation ?? []) {
      insMyLoc.run(
        Number(sample.lat.toFixed(4)),
        Number(sample.lng.toFixed(4)),
        JSON.stringify(sample.data),
        fetchedAt
      );
    }

    db.prepare(`
      INSERT OR REPLACE INTO sync_state (
        job_name, last_success_at, last_attempt_at, status, message, consecutive_errors
      ) VALUES ('snapshot_seed', ?, ?, 'ok', 'Dimuat dari data snapshot resmi Postman MAGMA', 0)
    `).run(fetchedAt, fetchedAt);

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

function seedStaffUsers(db: DatabaseSync): void {
  const { demoStaffPassword } = getServerConfig();
  const pwHash = hashPasswordScrypt(demoStaffPassword);
  const now = new Date().toISOString();
  const ins = db.prepare(`
    INSERT OR IGNORE INTO staff_users (id, email, name, role, scope_kab, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  ins.run(
    "staff-relawan-agam",
    "relawan.agam@kamasi.local",
    "Relawan Lapangan Agam & Bukittinggi",
    "relawan",
    JSON.stringify(["KABUPATEN AGAM", "KOTA BUKITTINGGI", "KOTA PADANG PANJANG"]),
    pwHash,
    now
  );
  ins.run(
    "staff-relawan-td",
    "relawan.td@kamasi.local",
    "Relawan Lapangan Tanah Datar & Padang",
    "relawan",
    JSON.stringify(["KABUPATEN TANAH DATAR", "KOTA PADANG"]),
    pwHash,
    now
  );
  ins.run(
    "staff-gov-sumbar",
    "pemerintah.sumbar@kamasi.local",
    "Admin Komando Provinsi Sumatera Barat",
    "pemerintah",
    JSON.stringify(["ALL"]),
    pwHash,
    now
  );
}

function seedHilirSimulation(db: DatabaseSync): void {
  const simPath = path.resolve(process.cwd(), "data", "seed_sim", "hilir_demo.json");
  if (!fs.existsSync(simPath)) return;
  const sim = JSON.parse(fs.readFileSync(simPath, "utf8")) as {
    checkins: Array<{
      id: string;
      incident_id: string;
      user_label: string;
      channel: string;
      kec_code: string;
      kec_name: string;
      kab_name: string;
      status: string;
      family_count: number;
      vulnerable_flags: string[];
      urgent_needs: string[];
      notes: string;
      verification_status: string;
      verified_by: string | null;
      access_condition: string;
      gov_status: string;
      is_simulation: boolean;
      created_at: string;
      verified_at: string | null;
    }>;
    claims_seed: Array<{
      hazard_type: string;
      verdict: string;
      kab_name: string;
      count: number;
    }>;
  };

  db.exec("BEGIN");
  try {
    const insCheckin = db.prepare(`
      INSERT OR IGNORE INTO victim_checkins (
        id, incident_id, user_label, channel, kec_code, kec_name, kab_name,
        status, family_count, vulnerable_flags, urgent_needs, notes,
        verification_status, verified_by, access_condition, gov_status,
        is_simulation, created_at, verified_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of sim.checkins) {
      insCheckin.run(
        c.id,
        c.incident_id,
        c.user_label,
        c.channel,
        c.kec_code,
        c.kec_name,
        c.kab_name,
        c.status,
        c.family_count,
        JSON.stringify(c.vulnerable_flags),
        JSON.stringify(c.urgent_needs),
        c.notes,
        c.verification_status,
        c.verified_by,
        c.access_condition,
        c.gov_status,
        c.is_simulation ? 1 : 0,
        c.created_at,
        c.verified_at
      );
    }

    const insBar = db.prepare(`
      INSERT OR IGNORE INTO claim_barometer (id, hazard_type, verdict, kab_name, is_simulation, created_at)
      VALUES (?, ?, ?, ?, 1, ?)
    `);
    const now = "2026-12-10T20:00:00+07:00";
    let idx = 0;
    for (const item of sim.claims_seed) {
      for (let i = 0; i < item.count; i++) {
        idx += 1;
        insBar.run(`sim-claim-${idx}`, item.hazard_type, item.verdict, item.kab_name, now);
      }
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
