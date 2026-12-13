import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DbExecutor, KamasiDb } from "@/lib/db";
import { getServerConfig } from "@/lib/env";
import { stripHtmlToText } from "@/lib/security";
import { extractRecommendationActions, type HazardKind } from "@/lib/siagaops/extractor";
import { DEMO_USERS } from "@/lib/ops/demoUsers";
import { muatGazetirNasional } from "@/lib/db/gazetir";

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

/** Istilah tingkat aktivitas resmi (Permen ESDM 15/2011), tanpa angka romawi. */
import { statusTextFromLevel } from "@/lib/siagaops/status";
import { jarakKm, loadUjiMundurDataset } from "@/lib/eval/ujiMundur";
export { statusTextFromLevel };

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

export async function seedDatabaseIfEmpty(db: KamasiDb): Promise<void> {
  await db.withTransaction(async (tx) => {
    await tx.execute("SELECT pg_advisory_xact_lock(72617370)");

    const volcanoRow = await tx.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM volcanoes");
    if ((volcanoRow?.cnt ?? 0) === 0) {
      await seedMagmaSnapshot(tx);
    }

    // Wilayah diisi sebelum akun, karena wilayah_kerja dan kontak merujuk admin_areas
    const expRow = await tx.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM wilayah_paparan");
    if ((expRow?.cnt ?? 0) === 0) {
      await seedWilayahPaparan(tx);
    }

    const userRow = await tx.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM ops_users");
    if ((userRow?.cnt ?? 0) === 0) {
      await seedOpsUsers(tx);
    }

    const lembarRow = await tx.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM lembar_rekomendasi");
    if ((lembarRow?.cnt ?? 0) === 0) {
      await seedSiagaOpsWorkflow(tx);
    }

    const ujiRow = await tx.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM uji_mundur_dampak");
    if ((ujiRow?.cnt ?? 0) === 0) {
      await seedUjiMundur(tx);
    }
  });
}

async function seedMagmaSnapshot(tx: DbExecutor): Promise<void> {
  const snapshotPath = path.resolve(process.cwd(), "data", "snapshot", "magma_snapshot.json");
  if (!fs.existsSync(snapshotPath)) return;

  const buf = fs.readFileSync(snapshotPath);
  const snap = JSON.parse(buf.toString("utf8")) as SnapshotData;
  const fetchedAt = snap.snapshot_meta?.fetched_at || "2026-12-05T12:45:00+07:00";

  const statusTextByName = new Map<string, { text: string; date?: string }>();
  for (const grp of snap.status_date?.latest ?? []) {
    for (const v of grp.daftar_gunungapi ?? []) {
      statusTextByName.set(v.name.toLowerCase(), { text: grp.status, date: v.date });
    }
  }

  for (const v of snap.volcanoes ?? []) {
    const sd = statusTextByName.get(v.ga_nama_gapi.toLowerCase());
    await tx.execute(
      `
      INSERT INTO volcanoes (
        code, smithsonian_id, name, kab, prov, elev_m, lat, lon, geom,
        status_level, status_text, status_since, has_vona, var_url, fetched_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        ST_SetSRID(ST_MakePoint($8::double precision, $7::double precision), 4326),
        $9, $10, $11, $12, $13, $14
      )
      ON CONFLICT (code) DO UPDATE SET
        smithsonian_id = EXCLUDED.smithsonian_id,
        name = EXCLUDED.name,
        kab = EXCLUDED.kab,
        prov = EXCLUDED.prov,
        elev_m = EXCLUDED.elev_m,
        lat = EXCLUDED.lat,
        lon = EXCLUDED.lon,
        geom = EXCLUDED.geom,
        status_level = EXCLUDED.status_level,
        status_text = EXCLUDED.status_text,
        status_since = EXCLUDED.status_since,
        has_vona = EXCLUDED.has_vona,
        var_url = EXCLUDED.var_url,
        fetched_at = EXCLUDED.fetched_at
      `,
      [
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
        Boolean(v.has_vona),
        v.url ?? null,
        fetchedAt,
      ]
    );
  }

  for (const item of snap.vars ?? []) {
    const lr = item.laporan_terakhir;
    if (!item.gunung_api?.code || !lr?.noticenumber) continue;
    await tx.execute(
      `
      INSERT INTO var_reports (
        noticenumber, volcano_code, tanggal, author, visual_text, klimatologi_text,
        gempa_json, rekomendasi, share_url, photo_url, raw_payload, fetched_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11::jsonb, $12)
      ON CONFLICT (volcano_code, noticenumber) DO UPDATE SET
        tanggal = EXCLUDED.tanggal,
        author = EXCLUDED.author,
        visual_text = EXCLUDED.visual_text,
        klimatologi_text = EXCLUDED.klimatologi_text,
        gempa_json = EXCLUDED.gempa_json,
        rekomendasi = EXCLUDED.rekomendasi,
        share_url = EXCLUDED.share_url,
        photo_url = EXCLUDED.photo_url,
        raw_payload = EXCLUDED.raw_payload,
        fetched_at = EXCLUDED.fetched_at
      `,
      [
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
        fetchedAt,
      ]
    );
  }

  for (const e of snap.vens ?? []) {
    await tx.execute(
      `
      INSERT INTO vens (
        id, volcano_code, volcano_name, occurred_at, local_datetime, tingkat_aktivitas,
        rekomendasi, visual_desc, instrumental_desc, foto_url, share_url, raw_payload, fetched_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13)
      ON CONFLICT (id) DO UPDATE SET
        volcano_code = EXCLUDED.volcano_code,
        volcano_name = EXCLUDED.volcano_name,
        occurred_at = EXCLUDED.occurred_at,
        local_datetime = EXCLUDED.local_datetime,
        tingkat_aktivitas = EXCLUDED.tingkat_aktivitas,
        rekomendasi = EXCLUDED.rekomendasi,
        visual_desc = EXCLUDED.visual_desc,
        instrumental_desc = EXCLUDED.instrumental_desc,
        foto_url = EXCLUDED.foto_url,
        share_url = EXCLUDED.share_url,
        raw_payload = EXCLUDED.raw_payload,
        fetched_at = EXCLUDED.fetched_at
      `,
      [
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
        fetchedAt,
      ]
    );
  }

  for (const vn of snap.vonas ?? []) {
    await tx.execute(
      `
      INSERT INTO vonas (
        uuid, noticenumber, volcano_code, volcano_name, issued_at, cu_code, prev_code,
        vch_summit, vch_asl, description, type, share_url, raw_payload, fetched_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14)
      ON CONFLICT (uuid) DO UPDATE SET
        noticenumber = EXCLUDED.noticenumber,
        volcano_code = EXCLUDED.volcano_code,
        volcano_name = EXCLUDED.volcano_name,
        issued_at = EXCLUDED.issued_at,
        cu_code = EXCLUDED.cu_code,
        prev_code = EXCLUDED.prev_code,
        vch_summit = EXCLUDED.vch_summit,
        vch_asl = EXCLUDED.vch_asl,
        description = EXCLUDED.description,
        type = EXCLUDED.type,
        share_url = EXCLUDED.share_url,
        raw_payload = EXCLUDED.raw_payload,
        fetched_at = EXCLUDED.fetched_at
      `,
      [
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
        fetchedAt,
      ]
    );
  }

  for (const p of snap.press_releases ?? []) {
    const isHoax = /hoaks|hoax|klarifikasi|konfirmasi video/i.test(p.title);
    await tx.execute(
      `
      INSERT INTO press_releases (
        id, route, title, letter_number, published_at, volcano_code, volcano_name,
        detail_url, is_hoax_clarification, content_text, raw_payload, fetched_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12)
      ON CONFLICT (id) DO UPDATE SET
        route = EXCLUDED.route,
        title = EXCLUDED.title,
        letter_number = EXCLUDED.letter_number,
        published_at = EXCLUDED.published_at,
        volcano_code = EXCLUDED.volcano_code,
        volcano_name = EXCLUDED.volcano_name,
        detail_url = EXCLUDED.detail_url,
        is_hoax_clarification = EXCLUDED.is_hoax_clarification,
        content_text = EXCLUDED.content_text,
        raw_payload = EXCLUDED.raw_payload,
        fetched_at = EXCLUDED.fetched_at
      `,
      [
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
        fetchedAt,
      ]
    );
  }

  for (const q of snap.quakes ?? []) {
    await tx.execute(
      `
      INSERT INTO quake_studies (
        id, judul, occurred_at, local_datetime, magnitude, kedalaman_km, lat, lon, geom,
        lokasi, kota_terdekat, berpotensi_tsunami, rekomendasi_text, deskripsi_text,
        share_url, raw_payload, fetched_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        CASE WHEN $8::double precision IS NOT NULL AND $7::double precision IS NOT NULL
          THEN ST_SetSRID(ST_MakePoint($8::double precision, $7::double precision), 4326)
          ELSE NULL END,
        $9, $10, $11, $12, $13, $14, $15::jsonb, $16
      )
      ON CONFLICT (id) DO UPDATE SET
        judul = EXCLUDED.judul,
        occurred_at = EXCLUDED.occurred_at,
        local_datetime = EXCLUDED.local_datetime,
        magnitude = EXCLUDED.magnitude,
        kedalaman_km = EXCLUDED.kedalaman_km,
        lat = EXCLUDED.lat,
        lon = EXCLUDED.lon,
        geom = EXCLUDED.geom,
        lokasi = EXCLUDED.lokasi,
        kota_terdekat = EXCLUDED.kota_terdekat,
        berpotensi_tsunami = EXCLUDED.berpotensi_tsunami,
        rekomendasi_text = EXCLUDED.rekomendasi_text,
        deskripsi_text = EXCLUDED.deskripsi_text,
        share_url = EXCLUDED.share_url,
        raw_payload = EXCLUDED.raw_payload,
        fetched_at = EXCLUDED.fetched_at
      `,
      [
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
        Boolean(q.berpotensi_tsunami),
        stripHtmlToText(q.rekomendasi),
        stripHtmlToText(q.deskripsi),
        q.share?.url ?? null,
        JSON.stringify(q),
        fetchedAt,
      ]
    );
  }

  for (const gm of snap.ground_movements ?? []) {
    await tx.execute(
      `
      INSERT INTO ground_movements (
        id, judul, local_datetime, lat, lon, geom, provinsi, kabupaten_kota, kecamatan,
        kelurahan, kerentanan, rekomendasi, share_url, raw_payload, fetched_at
      ) VALUES (
        $1, $2, $3, $4, $5,
        CASE WHEN $5::double precision IS NOT NULL AND $4::double precision IS NOT NULL
          THEN ST_SetSRID(ST_MakePoint($5::double precision, $4::double precision), 4326)
          ELSE NULL END,
        $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14
      )
      ON CONFLICT (id) DO UPDATE SET
        judul = EXCLUDED.judul,
        local_datetime = EXCLUDED.local_datetime,
        lat = EXCLUDED.lat,
        lon = EXCLUDED.lon,
        geom = EXCLUDED.geom,
        provinsi = EXCLUDED.provinsi,
        kabupaten_kota = EXCLUDED.kabupaten_kota,
        kecamatan = EXCLUDED.kecamatan,
        kelurahan = EXCLUDED.kelurahan,
        kerentanan = EXCLUDED.kerentanan,
        rekomendasi = EXCLUDED.rekomendasi,
        share_url = EXCLUDED.share_url,
        raw_payload = EXCLUDED.raw_payload,
        fetched_at = EXCLUDED.fetched_at
      `,
      [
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
        fetchedAt,
      ]
    );
  }

  for (const vis of snap.visuals ?? []) {
    await tx.execute(
      `
      INSERT INTO visuals (id, volcano_code, volcano_name, station, sensor, captured_at, image_url, fetched_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (id) DO UPDATE SET
        volcano_code = EXCLUDED.volcano_code,
        volcano_name = EXCLUDED.volcano_name,
        station = EXCLUDED.station,
        sensor = EXCLUDED.sensor,
        captured_at = EXCLUDED.captured_at,
        image_url = EXCLUDED.image_url,
        fetched_at = EXCLUDED.fetched_at
      `,
      [
        vis.id,
        vis.volcano_code,
        vis.volcano_name ?? null,
        vis.station ?? null,
        vis.sensor ?? null,
        vis.captured_at ?? null,
        vis.urls?.[0] ?? null,
        fetchedAt,
      ]
    );
  }

  for (const h of snap.helicorders ?? []) {
    await tx.execute(
      `
      INSERT INTO helicorders (scnl, volcano_code, volcano_name, station, preview_url, fetched_at)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (scnl) DO UPDATE SET
        volcano_code = EXCLUDED.volcano_code,
        volcano_name = EXCLUDED.volcano_name,
        station = EXCLUDED.station,
        preview_url = EXCLUDED.preview_url,
        fetched_at = EXCLUDED.fetched_at
      `,
      [
        h.scnl,
        h.volcano_code,
        h.volcano_name ?? null,
        h.station ?? null,
        h.preview?.url ?? null,
        fetchedAt,
      ]
    );
  }

  const upsertKv = async (key: string, val: unknown) => {
    await tx.execute(
      `
      INSERT INTO kv_cache (cache_key, payload_json, fetched_at)
      VALUES ($1, $2::jsonb, $3)
      ON CONFLICT (cache_key) DO UPDATE SET
        payload_json = EXCLUDED.payload_json,
        fetched_at = EXCLUDED.fetched_at
      `,
      [key, JSON.stringify(val), fetchedAt]
    );
  };
  if (snap.rektek) await upsertKv("rektek", snap.rektek);
  if (snap.statistics) await upsertKv("statistics", snap.statistics);

  for (const sample of snap.sample_mylocation ?? []) {
    await tx.execute(
      `
      INSERT INTO mylocation_cache (lat_r, lng_r, payload_json, fetched_at)
      VALUES ($1, $2, $3::jsonb, $4)
      ON CONFLICT (lat_r, lng_r) DO UPDATE SET
        payload_json = EXCLUDED.payload_json,
        fetched_at = EXCLUDED.fetched_at
      `,
      [
        Number(sample.lat.toFixed(4)),
        Number(sample.lng.toFixed(4)),
        JSON.stringify(sample.data),
        fetchedAt,
      ]
    );
  }

  const sha = crypto.createHash("sha256").update(buf).digest("hex");
  await tx.execute(
    `
    INSERT INTO magma_raw (endpoint, cache_key, http_status, sha256, payload_json, fetched_at)
    VALUES ('/api/v2/snapshot-bundle', 'initial_snapshot', 200, $1, $2, $3)
    `,
    [sha, JSON.stringify({ note: snap.snapshot_meta?.source ?? "Snapshot MAGMA Open API v2", bytes: buf.length }), fetchedAt]
  );

  await tx.execute(
    `
    INSERT INTO sync_state (
      job_name, last_success_at, last_attempt_at, status, message, consecutive_errors
    ) VALUES ('snapshot_seed', $1, $2, 'ok', 'Dimuat dari snapshot data resmi MAGMA (MAGMA Open API v2)', 0)
    ON CONFLICT (job_name) DO UPDATE SET
      last_success_at = EXCLUDED.last_success_at,
      last_attempt_at = EXCLUDED.last_attempt_at,
      status = EXCLUDED.status,
      message = EXCLUDED.message,
      consecutive_errors = EXCLUDED.consecutive_errors
    `,
    [fetchedAt, fetchedAt]
  );
}

async function seedOpsUsers(tx: DbExecutor): Promise<void> {
  const { demoStaffPassword } = getServerConfig();
  const pwHash = hashPasswordScrypt(demoStaffPassword);
  const now = new Date().toISOString();

  for (const u of DEMO_USERS) {
    await tx.execute(
      `
      INSERT INTO ops_users (id, email, name, role, institution, wa_number, password_hash, is_active, created_at)
      VALUES ($1, $2, $3, $4, $5, NULL, $6, TRUE, $7)
      ON CONFLICT (id) DO NOTHING
      `,
      [u.id, u.email, u.name, u.role, u.institution, pwHash, now]
    );
    for (const kab of u.kabCodes) {
      await tx.execute(
        `INSERT INTO wilayah_kerja (user_id, kab_code) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [u.id, kab]
      );
    }
  }
}

async function seedWilayahPaparan(tx: DbExecutor): Promise<void> {
  // Seluruh Indonesia, kode BPS. Sumber dan cara membuatnya: data/gazetteer/README.md
  await muatGazetirNasional(tx, "2026-12-12T15:00:00+07:00");
}

/**
 * Mengulang skenario demo: menghapus data alur berlabel SIMULASI lalu mengisinya lagi dengan waktu relatif terhadap sekarang.
 * Data MAGMA, akun, wilayah, dan audit log (append-only) tidak disentuh.
 */
export async function resetDemoScenario(db: KamasiDb): Promise<void> {
  await db.withTransaction(async (tx) => {
    await tx.execute("SELECT pg_advisory_xact_lock(72617370)");
    await seedOpsUsers(tx);
    const SEED_LEMBAR =
      "(is_simulation = TRUE OR id IN ('lmb-mar-01', 'lmb-ker-01', 'lmb-gm-01', 'lmb-mer-01', 'lmb-smr-01', 'lmb-lew-01', 'lmb-awu-01', 'lmb-gml-01'))";
    // Tugas dan laporan yang dibuat saat demo di atas lembar seed ikut dibersihkan (FK lembar akan SET NULL)
    const ON_SEED = `lembar_id IN (SELECT id FROM lembar_rekomendasi WHERE ${SEED_LEMBAR})`;
    await tx.execute(`DELETE FROM tugas_relawan WHERE is_simulation = TRUE OR ${ON_SEED}`);
    await tx.execute(`DELETE FROM laporan_lapangan WHERE is_simulation = TRUE OR ${ON_SEED}`);
    await tx.execute(`DELETE FROM skor_snapshot WHERE lembar_id IN (SELECT id FROM lembar_rekomendasi WHERE ${SEED_LEMBAR})`);
    await tx.execute("DELETE FROM pengiriman_konfirmasi WHERE is_simulation = TRUE");
    await tx.execute(`DELETE FROM lembar_rekomendasi WHERE ${SEED_LEMBAR}`);
    await tx.execute("DELETE FROM pengaturan_tau WHERE is_simulation = TRUE");
    await tx.execute("DELETE FROM kontak_daerah WHERE is_simulation = TRUE");
    await tx.execute("DELETE FROM alert_events WHERE is_simulation = TRUE OR id LIKE 'evt-ven-%'");
    await seedSiagaOpsWorkflow(tx);
  });
}

async function seedSiagaOpsWorkflow(tx: DbExecutor): Promise<void> {
  // Waktu relatif terhadap saat seed agar durasi T0-T3 terlihat wajar saat demo
  const nowMs = Date.now();
  const minAgo = (mins: number) => new Date(nowMs - mins * 60_000).toISOString();

  // 1. Kontak daerah terdaftar (SIMULASI: tanpa nama atau nomor sungguhan; guide 6 & 12-E1)
  const contacts = [
    { id: "ktk-prov-01", kab: "13", kabName: "PROVINSI SUMATERA BARAT", kec: null, kecName: null, jabatan: "Pusdalops BPBD Provinsi (eskalasi)", instansi: "BPBD Provinsi Sumatera Barat [SIMULASI]", user: null, level: 2, esc: null, hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-agam-01", kab: "1307", kabName: "KABUPATEN AGAM", kec: "1307071", kecName: "Canduang", jabatan: "Pusdalops BPBD Kab. Agam", instansi: "BPBD Kabupaten Agam [SIMULASI]", user: "usr-pemda-agam", level: 1, esc: "ktk-prov-01", hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-agam-02", kab: "1307", kabName: "KABUPATEN AGAM", kec: "1307062", kecName: "Sungai Pua", jabatan: "Sekretariat Kecamatan Sungai Pua", instansi: "Kecamatan Sungai Pua [SIMULASI]", user: "usr-pemda-agam", level: 1, esc: "ktk-agam-01", hazards: ["VOLCANO", "GROUNDMOVE"] },
    { id: "ktk-bkt-01", kab: "1375", kabName: "KOTA BUKITTINGGI", kec: "1375010", kecName: "Guguk Panjang", jabatan: "Kalaksa BPBD Kota Bukittinggi", instansi: "BPBD Kota Bukittinggi [SIMULASI]", user: "usr-pemda-agam", level: 1, esc: "ktk-prov-01", hazards: ["VOLCANO", "QUAKE"] },
    { id: "ktk-pp-01", kab: "1374", kabName: "KOTA PADANG PANJANG", kec: "1374010", kecName: "Padang Panjang Barat", jabatan: "Pusdalops BPBD Kota Padang Panjang", instansi: "BPBD Kota Padang Panjang [SIMULASI]", user: "usr-pemda-agam", level: 1, esc: "ktk-prov-01", hazards: ["VOLCANO", "GROUNDMOVE"] },
    { id: "ktk-td-01", kab: "1305", kabName: "KABUPATEN TANAH DATAR", kec: "1305010", kecName: "Sepuluh Koto", jabatan: "Pusdalops BPBD Kab. Tanah Datar", instansi: "BPBD Kabupaten Tanah Datar [SIMULASI]", user: "usr-pemda-td", level: 1, esc: "ktk-prov-01", hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-pdg-01", kab: "1371", kabName: "KOTA PADANG", kec: "1371110", kecName: "Koto Tangah", jabatan: "Pusdalops BPBD Kota Padang", instansi: "BPBD Kota Padang [SIMULASI]", user: "usr-pemda-td", level: 1, esc: "ktk-prov-01", hazards: ["GROUNDMOVE", "QUAKE"] },
    { id: "ktk-solok-01", kab: "1303", kabName: "KABUPATEN SOLOK", kec: "1303080", kecName: "Gunung Talang", jabatan: "Pusdalops BPBD Kab. Solok", instansi: "BPBD Kabupaten Solok [SIMULASI]", user: "usr-pemda-td", level: 1, esc: "ktk-prov-01", hazards: ["VOLCANO", "GROUNDMOVE"] },
    { id: "ktk-solsel-01", kab: "1310", kabName: "KABUPATEN SOLOK SELATAN", kec: "1310010", kecName: "Sangir", jabatan: "Pusdalops BPBD Kab. Solok Selatan", instansi: "BPBD Kabupaten Solok Selatan [SIMULASI]", user: "usr-pemda-td", level: 1, esc: "ktk-prov-01", hazards: ["VOLCANO", "GROUNDMOVE"] },
    // Kontak demo nasional (DIY, Jawa Tengah, Jawa Timur, NTT, Sulawesi Utara, Maluku Utara)
    { id: "ktk-prov-34", kab: "34", kabName: "PROVINSI DAERAH ISTIMEWA YOGYAKARTA", kec: null, kecName: null, jabatan: "Pusdalops BPBD DIY (eskalasi)", instansi: "BPBD Daerah Istimewa Yogyakarta [SIMULASI]", user: null, level: 2, esc: null, hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-prov-33", kab: "33", kabName: "PROVINSI JAWA TENGAH", kec: null, kecName: null, jabatan: "Pusdalops BPBD Jawa Tengah (eskalasi)", instansi: "BPBD Provinsi Jawa Tengah [SIMULASI]", user: null, level: 2, esc: null, hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-prov-35", kab: "35", kabName: "PROVINSI JAWA TIMUR", kec: null, kecName: null, jabatan: "Pusdalops BPBD Jawa Timur (eskalasi)", instansi: "BPBD Provinsi Jawa Timur [SIMULASI]", user: null, level: 2, esc: null, hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-prov-53", kab: "53", kabName: "PROVINSI NUSA TENGGARA TIMUR", kec: null, kecName: null, jabatan: "Pusdalops BPBD NTT (eskalasi)", instansi: "BPBD Provinsi NTT [SIMULASI]", user: null, level: 2, esc: null, hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-prov-71", kab: "71", kabName: "PROVINSI SULAWESI UTARA", kec: null, kecName: null, jabatan: "Pusdalops BPBD Sulawesi Utara (eskalasi)", instansi: "BPBD Provinsi Sulawesi Utara [SIMULASI]", user: null, level: 2, esc: null, hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-prov-82", kab: "82", kabName: "PROVINSI MALUKU UTARA", kec: null, kecName: null, jabatan: "Pusdalops BPBD Maluku Utara (eskalasi)", instansi: "BPBD Provinsi Maluku Utara [SIMULASI]", user: null, level: 2, esc: null, hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-sleman-01", kab: "3404", kabName: "KABUPATEN SLEMAN", kec: null, kecName: null, jabatan: "Pusdalops BPBD Kab. Sleman", instansi: "BPBD Kabupaten Sleman [SIMULASI]", user: "usr-pemda-merapi", level: 1, esc: "ktk-prov-34", hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-magelang-01", kab: "3308", kabName: "KABUPATEN MAGELANG", kec: null, kecName: null, jabatan: "Pusdalops BPBD Kab. Magelang", instansi: "BPBD Kabupaten Magelang [SIMULASI]", user: "usr-pemda-merapi", level: 1, esc: "ktk-prov-33", hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-boyolali-01", kab: "3309", kabName: "KABUPATEN BOYOLALI", kec: null, kecName: null, jabatan: "Pusdalops BPBD Kab. Boyolali", instansi: "BPBD Kabupaten Boyolali [SIMULASI]", user: "usr-pemda-merapi", level: 1, esc: "ktk-prov-33", hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-klaten-01", kab: "3310", kabName: "KABUPATEN KLATEN", kec: null, kecName: null, jabatan: "Pusdalops BPBD Kab. Klaten", instansi: "BPBD Kabupaten Klaten [SIMULASI]", user: "usr-pemda-merapi", level: 1, esc: "ktk-prov-33", hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-lumajang-01", kab: "3508", kabName: "KABUPATEN LUMAJANG", kec: null, kecName: null, jabatan: "Pusdalops BPBD Kab. Lumajang", instansi: "BPBD Kabupaten Lumajang [SIMULASI]", user: "usr-pemda-lumajang", level: 1, esc: "ktk-prov-35", hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-lembata-01", kab: "5308", kabName: "KABUPATEN LEMBATA", kec: null, kecName: null, jabatan: "Pusdalops BPBD Kab. Lembata", instansi: "BPBD Kabupaten Lembata [SIMULASI]", user: "usr-pemda-lembata", level: 1, esc: "ktk-prov-53", hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-sangihe-01", kab: "7103", kabName: "KABUPATEN KEPULAUAN SANGIHE", kec: null, kecName: null, jabatan: "Pusdalops BPBD Kep. Sangihe", instansi: "BPBD Kab. Kepulauan Sangihe [SIMULASI]", user: "usr-pemda-sangihe", level: 1, esc: "ktk-prov-71", hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
    { id: "ktk-ternate-01", kab: "8271", kabName: "KOTA TERNATE", kec: null, kecName: null, jabatan: "Pusdalops BPBD Kota Ternate", instansi: "BPBD Kota Ternate [SIMULASI]", user: "usr-pemda-ternate", level: 1, esc: "ktk-prov-82", hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"] },
  ];
  for (const c of contacts) {
    await tx.execute(
      `
      INSERT INTO kontak_daerah (
        id, kab_code, kab_name, kec_code, kec_name, jabatan, instansi, channel,
        user_id, escalation_level, eskalasi_ke_id, hazard_scope, active, is_simulation
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'in_app', $8, $9, $10, $11::jsonb, TRUE, TRUE)
      ON CONFLICT (id) DO NOTHING
      `,
      [c.id, c.kab, c.kabName, c.kec, c.kecName, c.jabatan, c.instansi, c.user, c.level, c.esc, JSON.stringify(c.hazards)]
    );
  }

  // 1b. Kontak SIMULASI untuk seluruh provinsi dan kab/kota lain: jabatan generik, tanpa akun, nama, atau nomor.
  //     Kab/kota yang sudah punya kontak demo jenjang 1 tidak ditambah. Eskalasi kab/kota → provinsinya.
  const SEMUA_BAHAYA = JSON.stringify(["VOLCANO", "GROUNDMOVE", "QUAKE"]);
  const RAPI = (expr: string) => `replace(replace(initcap(${expr}), 'Dki ', 'DKI '), 'Di ', 'DI ')`;
  await tx.execute(
    `INSERT INTO kontak_daerah (id, kab_code, kab_name, kec_code, kec_name, jabatan, instansi, channel,
       user_id, escalation_level, eskalasi_ke_id, hazard_scope, active, is_simulation)
     SELECT 'ktk-prov-' || a.code, a.code, 'PROVINSI ' || a.name, NULL, NULL, 'Pusdalops BPBD Provinsi (eskalasi)',
            'BPBD Provinsi ' || ${RAPI("a.name")} || ' [SIMULASI]', 'in_app', NULL, 2, NULL, $1::jsonb, TRUE, TRUE
       FROM admin_areas a
      WHERE a.level = 'province' AND NOT EXISTS (SELECT 1 FROM kontak_daerah c WHERE c.kab_code = a.code)
     ON CONFLICT (id) DO NOTHING`,
    [SEMUA_BAHAYA]
  );
  await tx.execute(
    `INSERT INTO kontak_daerah (id, kab_code, kab_name, kec_code, kec_name, jabatan, instansi, channel,
       user_id, escalation_level, eskalasi_ke_id, hazard_scope, active, is_simulation)
     SELECT 'ktk-kab-' || k.code, k.code, k.name, NULL, NULL, 'Pusdalops BPBD ' || ${RAPI("k.name")},
            'BPBD ' || ${RAPI("k.name")} || ' [SIMULASI]', 'in_app', NULL, 1,
            (SELECT c.id FROM kontak_daerah c WHERE c.kab_code = k.parent_code AND c.escalation_level = 2 ORDER BY c.id LIMIT 1),
            $1::jsonb, TRUE, TRUE
       FROM admin_areas k
      WHERE k.level = 'city'
        AND NOT EXISTS (SELECT 1 FROM kontak_daerah c WHERE c.kab_code = k.code AND c.escalation_level = 1)
     ON CONFLICT (id) DO NOTHING`,
    [SEMUA_BAHAYA]
  );

  // 2. Batas waktu eskalasi tau (asumsi simulasi; ditetapkan atas arahan ESDM/Pemda, guide 7.1)
  const taus = [
    { hazard: "VOLCANO", kab: null, menit: 60, arahan: "ESDM" },
    { hazard: "GROUNDMOVE", kab: null, menit: 120, arahan: "ESDM" },
    { hazard: "QUAKE", kab: null, menit: 60, arahan: "ESDM" },
    { hazard: "VOLCANO", kab: "1305", menit: 30, arahan: "Pemda" },
  ];
  for (const t of taus) {
    await tx.execute(
      `INSERT INTO pengaturan_tau (hazard_type, kab_code, tau_menit, atas_arahan, diubah_oleh, diubah_at, is_simulation)
       VALUES ($1, $2, $3, $4, 'admin@siagaops.local', $5, TRUE)`,
      [t.hazard, t.kab, t.menit, t.arahan, minAgo(600)]
    );
  }

  // 3. Lembar rekomendasi (F1) nasional dari data snapshot MAGMA (teks resmi disalin apa adanya)
  const latestVarOf = (code: string) =>
    tx.queryOne<{ noticenumber: string; rekomendasi: string | null; share_url: string | null }>(
      "SELECT noticenumber, rekomendasi, share_url FROM var_reports WHERE volcano_code = $1 ORDER BY tanggal DESC NULLS LAST, fetched_at DESC LIMIT 1",
      [code]
    );
  const [marVar, kerVar, merVar, smrVar, lewVar, awuVar, gmlVar] = await Promise.all([
    latestVarOf("MAR"),
    latestVarOf("KER"),
    latestVarOf("MER"),
    latestVarOf("SMR"),
    latestVarOf("LEW"),
    latestVarOf("AWU"),
    latestVarOf("GML"),
  ]);
  const marVen = await tx.queryOne<{ id: string; volcano_name: string; local_datetime: string | null; rekomendasi: string | null; visual_desc: string | null; share_url: string | null }>(
    "SELECT id, volcano_name, local_datetime, rekomendasi, visual_desc, share_url FROM vens WHERE volcano_code = 'MAR' ORDER BY occurred_at DESC LIMIT 1"
  );
  const sumbarGm = await tx.queryOne<{ id: string; judul: string; local_datetime: string | null; rekomendasi: string | null; share_url: string | null }>(
    "SELECT id, judul, local_datetime, rekomendasi, share_url FROM ground_movements WHERE provinsi ILIKE '%sumatera barat%' AND rekomendasi IS NOT NULL ORDER BY local_datetime DESC LIMIT 1"
  );

  const lembars = [
    {
      id: "lmb-mer-01",
      sourceType: "VAR",
      sourceId: merVar?.noticenumber || "MER",
      hazard: "VOLCANO",
      volcano: "MER",
      title: "G. Merapi",
      status: "Siaga",
      level: 3,
      text: merVar?.rekomendasi || "",
      number: merVar?.noticenumber || null,
      url: merVar?.share_url || null,
      areas: [
        { kab_code: "3404", kab_name: "KABUPATEN SLEMAN", kec_codes: ["3404160", "3404170", "3404150"] },
        { kab_code: "3308", kab_name: "KABUPATEN MAGELANG", kec_codes: ["3308060", "3308050", "3308090"] },
        { kab_code: "3309", kab_name: "KABUPATEN BOYOLALI", kec_codes: ["3309010", "3309030", "3309040"] },
        { kab_code: "3310", kab_name: "KABUPATEN KLATEN", kec_codes: ["3310230", "3310100"] },
      ],
      t0: minAgo(64),
      sim: !merVar?.rekomendasi,
    },
    {
      id: "lmb-smr-01",
      sourceType: "VAR",
      sourceId: smrVar?.noticenumber || "SMR",
      hazard: "VOLCANO",
      volcano: "SMR",
      title: "G. Semeru",
      status: "Siaga",
      level: 3,
      text: smrVar?.rekomendasi || "",
      number: smrVar?.noticenumber || null,
      url: smrVar?.share_url || null,
      areas: [{ kab_code: "3508", kab_name: "KABUPATEN LUMAJANG", kec_codes: ["3508020", "3508150", "3508010"] }],
      t0: minAgo(46),
      sim: !smrVar?.rekomendasi,
    },
    {
      id: "lmb-awu-01",
      sourceType: "VAR",
      sourceId: awuVar?.noticenumber || "AWU",
      hazard: "VOLCANO",
      volcano: "AWU",
      title: "G. Awu",
      status: "Siaga",
      level: 3,
      text: awuVar?.rekomendasi || "",
      number: awuVar?.noticenumber || null,
      url: awuVar?.share_url || null,
      areas: [
        { kab_code: "7103", kab_name: "KABUPATEN KEPULAUAN SANGIHE", kec_codes: ["7103100", "7103090", "7103092", "7103110"] },
      ],
      t0: minAgo(41),
      sim: !awuVar?.rekomendasi,
    },
    {
      id: "lmb-mar-01",
      sourceType: marVen ? "VEN" : "VAR",
      sourceId: marVen?.id || marVar?.noticenumber || "MAR",
      hazard: "VOLCANO",
      volcano: "MAR",
      title: "G. Marapi",
      status: "Waspada",
      level: 2,
      text: marVen?.rekomendasi || marVar?.rekomendasi || "",
      number: marVar?.noticenumber || null,
      url: marVen?.share_url || marVar?.share_url || null,
      areas: [
        { kab_code: "1307", kab_name: "KABUPATEN AGAM", kec_codes: ["1307071", "1307062", "1307061"] },
        { kab_code: "1305", kab_name: "KABUPATEN TANAH DATAR", kec_codes: ["1305010", "1305100"] },
        { kab_code: "1375", kab_name: "KOTA BUKITTINGGI", kec_codes: ["1375010"] },
        { kab_code: "1374", kab_name: "KOTA PADANG PANJANG", kec_codes: ["1374010"] },
      ],
      t0: minAgo(52),
      sim: !(marVen?.rekomendasi || marVar?.rekomendasi),
    },
    {
      id: "lmb-lew-01",
      sourceType: "VAR",
      sourceId: lewVar?.noticenumber || "LEW",
      hazard: "VOLCANO",
      volcano: "LEW",
      title: "G. Ili Lewotolok",
      status: "Waspada",
      level: 2,
      text: lewVar?.rekomendasi || "",
      number: lewVar?.noticenumber || null,
      url: lewVar?.share_url || null,
      areas: [{ kab_code: "5308", kab_name: "KABUPATEN LEMBATA", kec_codes: ["5308030", "5308031"] }],
      t0: minAgo(33),
      sim: !lewVar?.rekomendasi,
    },
    {
      id: "lmb-gml-01",
      sourceType: "VAR",
      sourceId: gmlVar?.noticenumber || "GML",
      hazard: "VOLCANO",
      volcano: "GML",
      title: "G. Gamalama",
      status: "Waspada",
      level: 2,
      text: gmlVar?.rekomendasi || "",
      number: gmlVar?.noticenumber || null,
      url: gmlVar?.share_url || null,
      areas: [{ kab_code: "8271", kab_name: "KOTA TERNATE", kec_codes: ["8271030", "8271021", "8271010"] }],
      t0: minAgo(29),
      sim: !gmlVar?.rekomendasi,
    },
    {
      id: "lmb-ker-01",
      sourceType: "VAR",
      sourceId: kerVar?.noticenumber || "KER",
      hazard: "VOLCANO",
      volcano: "KER",
      title: "G. Kerinci",
      status: "Waspada",
      level: 2,
      text: kerVar?.rekomendasi || "",
      number: kerVar?.noticenumber || null,
      url: kerVar?.share_url || null,
      areas: [{ kab_code: "1310", kab_name: "KABUPATEN SOLOK SELATAN", kec_codes: ["1310010"] }],
      t0: minAgo(38),
      sim: !kerVar?.rekomendasi,
    },
    {
      id: "lmb-gm-01",
      sourceType: sumbarGm ? "GROUNDMOVE" : "SIMULASI",
      sourceId: sumbarGm?.id || "SIM-GM-PADANG",
      hazard: "GROUNDMOVE",
      volcano: null,
      title: sumbarGm ? `Gerakan tanah — ${sumbarGm.judul}` : "Gerakan tanah — Koto Tangah",
      status: "Rekomendasi teknis gerakan tanah",
      level: null,
      text:
        sumbarGm?.rekomendasi ||
        "Masyarakat yang bermukim di sekitar lereng terjal diminta meningkatkan kewaspadaan saat hujan lebat dan menata saluran drainase permukaan.",
      number: sumbarGm?.local_datetime || null,
      url: sumbarGm?.share_url || null,
      areas: [{ kab_code: "1371", kab_name: "KOTA PADANG", kec_codes: ["1371110"] }],
      t0: minAgo(24),
      sim: !sumbarGm,
    },
  ];

  for (const l of lembars) {
    const ext = extractRecommendationActions(l.text, l.level, l.hazard as HazardKind);
    await tx.execute(
      `
      INSERT INTO lembar_rekomendasi (
        id, source_type, source_id, hazard_type, volcano_code, title, status_label, status_level,
        official_text, official_number, official_share_url, extracted_actions, affected_areas,
        t0_issued_at, berlaku_sampai, is_active, is_simulation
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb, $14, NULL, TRUE, $15)
      ON CONFLICT (id) DO NOTHING
      `,
      [l.id, l.sourceType, l.sourceId, l.hazard, l.volcano, l.title, l.status, l.level, l.text, l.number, l.url,
        JSON.stringify(ext.actions), JSON.stringify(l.areas), l.t0, l.sim]
    );
  }

  // 4. Pengiriman & konfirmasi T0-T3 (SIMULASI: variasi selesai, ditindaklanjuti, kendala, diterima, eskalasi)
  const dispatches = [
    { id: "dsp-mar-agam-01", lembar: "lmb-mar-01", kontak: "ktk-agam-01", kab: "1307", kabName: "KABUPATEN AGAM", kec: "1307071", kecName: "Canduang", t0: 52, t1: 47, t2: 35, t2Note: "Rambu batas radius 3 km dipasang; wali nagari Canduang dan Sungai Pua sudah dikabari.", t3: null, t3Note: null, pj: "Kalaksa BPBD Agam", kendala: null, status: "ditindaklanjuti", tau: 60, ping: null, esc: null, escTo: null, by: "pemda.agam@siagaops.local" },
    { id: "dsp-mar-agam-02", lembar: "lmb-mar-01", kontak: "ktk-agam-02", kab: "1307", kabName: "KABUPATEN AGAM", kec: "1307062", kecName: "Sungai Pua", t0: 52, t1: 44, t2: null, t2Note: null, t3: null, t3Note: null, pj: "Camat Sungai Pua", kendala: "Portal akses ladang atas di Batu Palano belum bisa ditutup.", status: "kendala", tau: 60, ping: 22, esc: null, escTo: null, by: "pemda.agam@siagaops.local" },
    { id: "dsp-mar-td-01", lembar: "lmb-mar-01", kontak: "ktk-td-01", kab: "1305", kabName: "KABUPATEN TANAH DATAR", kec: "1305010", kecName: "Sepuluh Koto", t0: 52, t1: null, t2: null, t2Note: null, t3: null, t3Note: null, pj: null, kendala: null, status: "eskalasi", tau: 30, ping: 44, esc: 22, escTo: "ktk-prov-01", by: null },
    { id: "dsp-mar-bkt-01", lembar: "lmb-mar-01", kontak: "ktk-bkt-01", kab: "1375", kabName: "KOTA BUKITTINGGI", kec: "1375010", kecName: "Guguk Panjang", t0: 52, t1: 48, t2: 39, t2Note: "Teks rekomendasi resmi diteruskan ke seluruh kelurahan dan puskesmas.", t3: 14, t3Note: "Sosialisasi selesai di 9 kelurahan; posko siaga abu siap.", pj: "Kalaksa BPBD Bukittinggi", kendala: null, status: "selesai", tau: 60, ping: null, esc: null, escTo: null, by: "pemda.agam@siagaops.local" },
    { id: "dsp-mar-pp-01", lembar: "lmb-mar-01", kontak: "ktk-pp-01", kab: "1374", kabName: "KOTA PADANG PANJANG", kec: "1374010", kecName: "Padang Panjang Barat", t0: 52, t1: 40, t2: null, t2Note: null, t3: null, t3Note: null, pj: null, kendala: null, status: "diterima", tau: 60, ping: 22, esc: null, escTo: null, by: "pemda.agam@siagaops.local" },
    { id: "dsp-ker-solsel-01", lembar: "lmb-ker-01", kontak: "ktk-solsel-01", kab: "1310", kabName: "KABUPATEN SOLOK SELATAN", kec: "1310010", kecName: "Sangir", t0: 38, t1: 31, t2: null, t2Note: null, t3: null, t3Note: null, pj: null, kendala: null, status: "diterima", tau: 60, ping: 8, esc: null, escTo: null, by: "pemda.tanahdatar@siagaops.local" },
    { id: "dsp-gm-pdg-01", lembar: "lmb-gm-01", kontak: "ktk-pdg-01", kab: "1371", kabName: "KOTA PADANG", kec: "1371110", kecName: "Koto Tangah", t0: 24, t1: 19, t2: 11, t2Note: "Tim BPBD dan PU meninjau drainase tebing di jalur Indarung.", t3: null, t3Note: null, pj: "Kabid Kedaruratan BPBD Padang", kendala: null, status: "ditindaklanjuti", tau: 120, ping: null, esc: null, escTo: null, by: "pemda.tanahdatar@siagaops.local" },
    // Pengiriman & konfirmasi nasional (DIY–Jateng, Jatim, NTT, Sulut, Malut)
    { id: "dsp-mer-sleman-01", lembar: "lmb-mer-01", kontak: "ktk-sleman-01", kab: "3404", kabName: "KABUPATEN SLEMAN", kec: null, kecName: null, t0: 64, t1: 58, t2: 42, t2Note: "Posko barak pengungsian Pakem & Cangkringan disiagakan; rambu alur Sungai Boyong diperiksa.", t3: null, t3Note: null, pj: "Kalaksa BPBD Sleman", kendala: null, status: "ditindaklanjuti", tau: 60, ping: null, esc: null, escTo: null, by: "pemda.merapi@siagaops.local" },
    { id: "dsp-mer-magelang-01", lembar: "lmb-mer-01", kontak: "ktk-magelang-01", kab: "3308", kabName: "KABUPATEN MAGELANG", kec: null, kecName: null, t0: 64, t1: 55, t2: null, t2Note: null, t3: null, t3Note: null, pj: "Kabid Kedaruratan BPBD Magelang", kendala: "Sebagian penambang pasir di alur Bebeng masih diminta mengevakuasi alat.", status: "kendala", tau: 60, ping: 18, esc: null, escTo: null, by: "pemda.merapi@siagaops.local" },
    { id: "dsp-mer-boyolali-01", lembar: "lmb-mer-01", kontak: "ktk-boyolali-01", kab: "3309", kabName: "KABUPATEN BOYOLALI", kec: null, kecName: null, t0: 64, t1: null, t2: null, t2Note: null, t3: null, t3Note: null, pj: null, kendala: null, status: "eskalasi", tau: 60, ping: 34, esc: 4, escTo: "ktk-prov-33", by: null },
    { id: "dsp-mer-klaten-01", lembar: "lmb-mer-01", kontak: "ktk-klaten-01", kab: "3310", kabName: "KABUPATEN KLATEN", kec: null, kecName: null, t0: 64, t1: 59, t2: 45, t2Note: "Desa di Kemalang menerima teks resmi PVMBG dan cek jalur evakuasi Sungai Woro.", t3: 15, t3Note: "Sosialisasi dan pengecekan armada evakuasi Kemalang selesai.", pj: "Kalaksa BPBD Klaten", kendala: null, status: "selesai", tau: 60, ping: null, esc: null, escTo: null, by: "pemda.merapi@siagaops.local" },
    { id: "dsp-smr-lumajang-01", lembar: "lmb-smr-01", kontak: "ktk-lumajang-01", kab: "3508", kabName: "KABUPATEN LUMAJANG", kec: null, kecName: null, t0: 46, t1: 41, t2: 28, t2Note: "Penjagaan akses Besuk Kobokan dan sosialisasi radius 13 km sektor tenggara aktif.", t3: null, t3Note: null, pj: "Kalaksa BPBD Lumajang", kendala: null, status: "ditindaklanjuti", tau: 60, ping: null, esc: null, escTo: null, by: "pemda.lumajang@siagaops.local" },
    { id: "dsp-lew-lembata-01", lembar: "lmb-lew-01", kontak: "ktk-lembata-01", kab: "5308", kabName: "KABUPATEN LEMBATA", kec: null, kecName: null, t0: 33, t1: 27, t2: null, t2Note: null, t3: null, t3Note: null, pj: null, kendala: null, status: "diterima", tau: 60, ping: null, esc: null, escTo: null, by: "pemda.lembata@siagaops.local" },
    { id: "dsp-awu-sangihe-01", lembar: "lmb-awu-01", kontak: "ktk-sangihe-01", kab: "7103", kabName: "KABUPATEN KEPULAUAN SANGIHE", kec: null, kecName: null, t0: 41, t1: 35, t2: 20, t2Note: "Camat Tabukan Utara dan Tahuna telah meneruskan larangan radius 4 km dari kawah G. Awu.", t3: null, t3Note: null, pj: "Kalaksa BPBD Kep. Sangihe", kendala: null, status: "ditindaklanjuti", tau: 60, ping: null, esc: null, escTo: null, by: "pemda.sangihe@siagaops.local" },
    { id: "dsp-gml-ternate-01", lembar: "lmb-gml-01", kontak: "ktk-ternate-01", kab: "8271", kabName: "KOTA TERNATE", kec: null, kecName: null, t0: 29, t1: 24, t2: 14, t2Note: "Kelurahan di lereng Ternate Utara dan Ternate Tengah menerima teks rekomendasi resmi PVMBG.", t3: null, t3Note: null, pj: "Kalaksa BPBD Kota Ternate", kendala: null, status: "ditindaklanjuti", tau: 60, ping: null, esc: null, escTo: null, by: "pemda.ternate@siagaops.local" },
  ];
  const at = (m: number | null) => (m === null ? null : minAgo(m));
  for (const d of dispatches) {
    await tx.execute(
      `
      INSERT INTO pengiriman_konfirmasi (
        id, lembar_id, kontak_id, kab_code, kab_name, kec_code, kec_name,
        t0_at, sent_at, t1_received_at, t1_understood, t2_action_at, t2_action_note,
        t3_completed_at, t3_completion_note, penanggung_jawab, kendala_note, status, tau_menit,
        pengingat_at, escalated_at, eskalasi_ke_kontak_id, confirmed_by, is_simulation, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19,
        $20, $21, $22, $23, TRUE, $24
      )
      ON CONFLICT (id) DO NOTHING
      `,
      [d.id, d.lembar, d.kontak, d.kab, d.kabName, d.kec, d.kecName,
        at(d.t0), at(d.t0 - 1), at(d.t1), d.t1 !== null, at(d.t2), d.t2Note,
        at(d.t3), d.t3Note, d.pj, d.kendala, d.status, d.tau,
        at(d.ping), at(d.esc), d.escTo, d.by,
        at(d.t3 ?? d.t2 ?? d.esc ?? d.t1 ?? d.t0 - 1)]
    );
  }

  // 5. Laporan lapangan relawan (F3, SIMULASI) dengan dua jalur verifikasi
  const reports = [
    { id: "lpr-sim-01", reporter: "usr-relawan-agam", name: "Relawan Nagari Canduang", lembar: "lmb-mar-01", kab: "1307", kabName: "KABUPATEN AGAM", kec: "1307071", kecName: "Canduang", lat: -0.3462, lon: 100.4321, hazard: "VOLCANO", summary: "Hujan abu tipis di halaman sekolah dan jalan utama, di luar radius 3 km.", needs: ["Masker", "Teks rekomendasi resmi"], urgency: "tinggi", tek: "terverifikasi", tekBy: "esdm.pvmbg@siagaops.local", tekAt: 22, tekNote: "Selaras dengan arah sebaran abu pada laporan aktivitas terbaru.", keb: "terverifikasi", kebBy: "pemda.agam@siagaops.local", kebAt: 20, kebNote: "Kebutuhan masker dikonfirmasi BPBD Agam.", created: 30 },
    { id: "lpr-sim-02", reporter: "usr-relawan-td", name: "Komunitas Siaga X Koto", lembar: "lmb-mar-01", kab: "1305", kabName: "KABUPATEN TANAH DATAR", kec: "1305010", kecName: "Sepuluh Koto", lat: -0.4255, lon: 100.4285, hazard: "VOLCANO", summary: "Air sungai berhulu puncak mulai keruh setelah hujan deras di hulu.", needs: ["Pantau alur sungai", "Info ke warga bantaran"], urgency: "tinggi", tek: "belum", tekBy: null, tekAt: null, tekNote: null, keb: "belum", kebBy: null, kebAt: null, kebNote: null, created: 14 },
    { id: "lpr-sim-03", reporter: "usr-relawan-agam", name: "Relawan Nagari Canduang", lembar: "lmb-mar-01", kab: "1307", kabName: "KABUPATEN AGAM", kec: "1307062", kecName: "Sungai Pua", lat: -0.3518, lon: 100.4092, hazard: "VOLCANO", summary: "Pengunjung masih menanyakan akses jalur pendakian dekat batas kawasan.", needs: ["Papan informasi rekomendasi", "Koordinasi pengelola wisata"], urgency: "sedang", tek: "belum", tekBy: null, tekAt: null, tekNote: null, keb: "terverifikasi", kebBy: "pemda.agam@siagaops.local", kebAt: 18, kebNote: "Ditindaklanjuti lewat tugas pemasangan papan informasi.", created: 27 },
    { id: "lpr-sim-04", reporter: "usr-relawan-padang", name: "Relawan Koto Tangah", lembar: "lmb-gm-01", kab: "1371", kabName: "KOTA PADANG", kec: "1371110", kecName: "Koto Tangah", lat: -0.8532, lon: 100.3918, hazard: "GROUNDMOVE", summary: "Retakan tanah sekitar 10 cm di bahu lereng atas permukiman setelah hujan malam.", needs: ["Evaluasi teknis Badan Geologi", "Drainase sementara"], urgency: "tinggi", tek: "perlu_evaluasi_pvmbg", tekBy: "esdm.pvmbg@siagaops.local", tekAt: 9, tekNote: "Diteruskan ke tim teknis PVMBG.", keb: "belum", kebBy: null, kebAt: null, kebNote: null, created: 16 },
    { id: "lpr-sim-05", reporter: "usr-relawan-merapi", name: "Relawan Lereng Merapi", lembar: "lmb-mer-01", kab: "3404", kabName: "KABUPATEN SLEMAN", kec: "3404160", kecName: "Pakem", lat: -7.6467, lon: 110.4127, hazard: "VOLCANO", summary: "Hujan abu tipis terpantau di jalur utama Pakem; masker warga di barak siaga perlu ditambah.", needs: ["Masker", "Info ke warga"], urgency: "tinggi", tek: "terverifikasi", tekBy: "esdm.pvmbg@siagaops.local", tekAt: 28, tekNote: "Sesuai arah angin dominan ke selatan pada laporan VAR Merapi.", keb: "terverifikasi", kebBy: "pemda.merapi@siagaops.local", kebAt: 24, kebNote: "Distribusi masker tambahan disiapkan BPBD Sleman.", created: 35 },
    { id: "lpr-sim-06", reporter: "usr-relawan-semeru", name: "Relawan Siaga Semeru", lembar: "lmb-smr-01", kab: "3508", kabName: "KABUPATEN LUMAJANG", kec: "3508150", kecName: "Pasrujambe", lat: -8.1191, lon: 113.0802, hazard: "VOLCANO", summary: "Hujan lebat di lereng atas; debit sungai di hilir mulai naik, warga bantaran diminta menjauh.", needs: ["Pantau alur sungai", "Teks rekomendasi resmi"], urgency: "tinggi", tek: "terverifikasi", tekBy: "esdm.pvmbg@siagaops.local", tekAt: 17, tekNote: "Selaras dengan peringatan potensi lahar di alur sungai berhulu puncak Semeru.", keb: "belum", kebBy: null, kebAt: null, kebNote: null, created: 23 },
    { id: "lpr-sim-07", reporter: "usr-relawan-sangihe", name: "Relawan Siaga Sangihe", lembar: "lmb-awu-01", kab: "7103", kabName: "KABUPATEN KEPULAUAN SANGIHE", kec: "7103090", kecName: "Tahuna", lat: 3.6146, lon: 125.4836, hazard: "VOLCANO", summary: "Sosialisasi radius larangan 4 km G. Awu di pelabuhan dan pasar Tahuna membutuhkan papan ringkasan resmi.", needs: ["Teks rekomendasi resmi", "Info ke warga"], urgency: "sedang", tek: "belum", tekBy: null, tekAt: null, tekNote: null, keb: "terverifikasi", kebBy: "pemda.sangihe@siagaops.local", kebAt: 11, kebNote: "Papan informasi resmi dijadwalkan dipasang bersama BPBD Kep. Sangihe.", created: 19 },
  ];
  for (const r of reports) {
    await tx.execute(
      `
      INSERT INTO laporan_lapangan (
        id, reporter_id, reporter_name, lembar_id, penugasan_id, kab_code, kab_name, kec_code, kec_name,
        lat, lon, geom, hazard_type, condition_summary, needs_list, urgency, photo_consent,
        status_teknis, teknis_oleh, teknis_at, teknis_catatan,
        status_kebutuhan, kebutuhan_oleh, kebutuhan_at, kebutuhan_catatan, is_simulation, created_at
      ) VALUES (
        $1, $2, $3, $4, NULL, $5, $6, $7, $8,
        $9, $10, ST_SetSRID(ST_MakePoint($10::double precision, $9::double precision), 4326),
        $11, $12, $13::jsonb, $14, TRUE,
        $15, $16, $17, $18, $19, $20, $21, $22, TRUE, $23
      )
      ON CONFLICT (id) DO NOTHING
      `,
      [r.id, r.reporter, r.name, r.lembar, r.kab, r.kabName, r.kec, r.kecName, r.lat, r.lon,
        r.hazard, r.summary, JSON.stringify(r.needs), r.urgency,
        r.tek, r.tekBy, at(r.tekAt), r.tekNote, r.keb, r.kebBy, at(r.kebAt), r.kebNote, at(r.created)]
    );
  }

  // 6. Tugas relawan & penugasan (F5, SIMULASI; lokasi tugas di luar radius larangan 3 km)
  await tx.execute(
    `
    INSERT INTO tugas_relawan (
      id, lembar_id, laporan_id, kab_code, kab_name, kec_code, kec_name, lat, lon,
      judul, kategori, deskripsi_tugas, kebutuhan_relawan, zona_krb, zona_sumber, di_zona_larangan, alasan_larangan,
      dibuat_oleh, status, is_simulation, created_at, updated_at
    ) VALUES
    ('tgs-sim-01', 'lmb-mar-01', 'lpr-sim-01', '1307', 'KABUPATEN AGAM', '1307071', 'Canduang', -0.3462, 100.4321,
     'Bagikan teks rekomendasi resmi dan masker', 'Penyampaian informasi ke warga',
     'Dampingi aparat nagari membagikan teks rekomendasi resmi dan masker di titik kumpul Kantor Wali Nagari.',
     6, 'KRB II', 'estimasi', FALSE, NULL, 'pemda.agam@siagaops.local', 'berjalan', TRUE, $1, $2),
    ('tgs-sim-02', 'lmb-mar-01', 'lpr-sim-03', '1307', 'KABUPATEN AGAM', '1307062', 'Sungai Pua', -0.3518, 100.4092,
     'Pasang papan informasi di simpang jalur wisata', 'Kesiapsiagaan',
     'Pasang papan berisi teks rekomendasi resmi di simpang nagari, di luar radius larangan.',
     4, 'KRB II', 'estimasi', FALSE, NULL, 'pemda.agam@siagaops.local', 'dibuka', TRUE, $3, $3),
    ('tgs-sim-03', 'lmb-mer-01', 'lpr-sim-05', '3404', 'KABUPATEN SLEMAN', '3404160', 'Pakem', -7.6467, 110.4127,
     'Distribusi masker & teks resmi PVMBG di barak Pakem', 'Penyampaian informasi ke warga',
     'Bagikan masker dan lembar rekomendasi resmi G. Merapi di posko kalurahan Pakem, di luar alur bahaya.',
     6, 'KRB I', 'estimasi', FALSE, NULL, 'pemda.merapi@siagaops.local', 'berjalan', TRUE, $1, $2),
    ('tgs-sim-04', 'lmb-smr-01', 'lpr-sim-06', '3508', 'KABUPATEN LUMAJANG', '3508150', 'Pasrujambe', -8.1191, 113.0802,
     'Dampingi posko informasi jalur aman Pasrujambe', 'Dukungan posko',
     'Bantu pendataan warga rentan dan pasang salinan teks rekomendasi resmi G. Semeru di balai desa.',
     5, 'KRB I', 'estimasi', FALSE, NULL, 'pemda.lumajang@siagaops.local', 'dibuka', TRUE, $3, $3),
    ('tgs-sim-05', 'lmb-awu-01', 'lpr-sim-07', '7103', 'KABUPATEN KEPULAUAN SANGIHE', '7103090', 'Tahuna', 3.6146, 125.4836,
     'Pasang papan ringkasan resmi G. Awu di pusat Tahuna', 'Penyampaian informasi ke warga',
     'Pasang papan informasi teks resmi larangan radius 4 km dari kawah G. Awu di area pasar dan pelabuhan Tahuna.',
     4, 'KRB I', 'estimasi', FALSE, NULL, 'pemda.sangihe@siagaops.local', 'dibuka', TRUE, $3, $3)
    ON CONFLICT (id) DO NOTHING
    `,
    [minAgo(20), minAgo(12), minAgo(15)]
  );

  const assignments = [
    { id: "pgs-sim-01", tugas: "tgs-sim-01", relawan: "usr-relawan-agam", asal: "tawaran_relawan", status: "berjalan", catatan: "Tim 4 orang siap di Kantor Wali Nagari.", by: "pemda.agam@siagaops.local", byAt: 18, prog: "3 dari 5 jorong sudah menerima teks resmi.", progAt: 12, created: 19 },
    { id: "pgs-sim-02", tugas: "tgs-sim-01", relawan: "usr-relawan-sumbar", asal: "dipilih_pemda", status: "diminta", catatan: null, by: "pemda.agam@siagaops.local", byAt: 16, prog: null, progAt: null, created: 16 },
    { id: "pgs-sim-03", tugas: "tgs-sim-02", relawan: "usr-relawan-agam", asal: "tawaran_relawan", status: "ditawarkan", catatan: "Bisa pasang 2 papan sore ini.", by: null, byAt: null, prog: null, progAt: null, created: 10 },
    { id: "pgs-sim-04", tugas: "tgs-sim-03", relawan: "usr-relawan-merapi", asal: "dipilih_pemda", status: "berjalan", catatan: "Tim 5 relawan Pakem sudah di posko.", by: "pemda.merapi@siagaops.local", byAt: 16, prog: "Masker dibagikan ke 3 padukuhan terdampak abu tipis.", progAt: 9, created: 17 },
    { id: "pgs-sim-05", tugas: "tgs-sim-04", relawan: "usr-relawan-semeru", asal: "tawaran_relawan", status: "ditawarkan", catatan: "Tim siaga desa Pasrujambe siap bantu posko malam ini.", by: null, byAt: null, prog: null, progAt: null, created: 8 },
    { id: "pgs-sim-06", tugas: "tgs-sim-05", relawan: "usr-relawan-sangihe", asal: "dipilih_pemda", status: "diminta", catatan: null, by: "pemda.sangihe@siagaops.local", byAt: 7, prog: null, progAt: null, created: 7 },
  ];
  for (const p of assignments) {
    await tx.execute(
      `
      INSERT INTO penugasan (id, tugas_id, relawan_id, asal, status, catatan_relawan, diputuskan_oleh, diputuskan_at, progres_catatan, progres_at, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      ON CONFLICT (id) DO NOTHING
      `,
      [p.id, p.tugas, p.relawan, p.asal, p.status, p.catatan, p.by, at(p.byAt), p.prog, at(p.progAt), at(p.created)]
    );
  }

  // 7. Kejadian dari VEN Marapi nyata (tanpa target konflik: VEN ini bisa sudah tercatat oleh polling live,
  // dan (source_type, source_id) unik)
  if (marVen) {
    await tx.execute(
      `
      INSERT INTO alert_events (id, source_type, source_id, volcano_code, kab_name, title, summary, share_url, is_simulation, detected_at, lembar_id)
      VALUES ($1, 'VEN', $2, 'MAR', 'KABUPATEN AGAM', $3, $4, $5, FALSE, $6, 'lmb-mar-01')
      ON CONFLICT DO NOTHING
      `,
      [`evt-ven-${marVen.id}`, marVen.id, `Erupsi G. ${marVen.volcano_name} (${marVen.local_datetime || "-"})`,
        marVen.visual_desc || "Laporan kejadian letusan MAGMA.", marVen.share_url, minAgo(52)]
    );
  }

  // 8. Jejak awal
  await tx.execute(
    `
    INSERT INTO audit_logs (actor_email, actor_role, action, entity_type, entity_id, after_json, created_at)
    VALUES ('system@siagaops.local', 'admin', 'SEED_DEMO', 'lembar_rekomendasi', 'lmb-mar-01', $1::jsonb, $2)
    `,
    [JSON.stringify({ sumber: "snapshot MAGMA", status: "Waspada", catatan: "data alur berlabel SIMULASI" }), minAgo(52)]
  );
}

/**
 * Data M1 (uji mundur) dari data/ujimundur/gempa_flores_2026.json: satu baris per kabupaten per versi
 * kebenaran dasar BNPB. Berkas JSON tetap menjadi sumber utama (lengkap dengan URL tiap angka).
 */
async function seedUjiMundur(tx: DbExecutor): Promise<void> {
  let ds: ReturnType<typeof loadUjiMundurDataset>;
  try {
    ds = loadUjiMundurDataset();
  } catch {
    return; // berkas belum ada: tabel dibiarkan kosong, tab Bukti menulis "belum ada data"
  }
  const kejadian = `${ds.kejadian.nama} M${ds.kejadian.magnitudo} (${ds.kejadian.waktu_lokal})`;
  for (const kb of ds.kebenaran_dasar) {
    for (const k of ds.kabupaten) {
      const r = kb.baris[k.kode];
      if (!r) continue;
      await tx.execute(
        `INSERT INTO uji_mundur_dampak (
           kejadian, kab_name, rumah_rusak, penduduk, intensitas_guncangan, jarak_episentrum_km,
           skor_inarisk, sumber, tanggal_data, status_sumber
         ) VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, $8, $9)`,
        [
          kejadian,
          `KABUPATEN ${k.nama.toUpperCase()}`,
          r.rb + r.rs + r.rr,
          k.penduduk,
          k.mmi,
          Math.round(jarakKm(ds, k) * 10) / 10,
          `Rumah rusak: ${kb.sumber} (${kb.url}). Penduduk: ${ds.penduduk.label}. MMI: ${ds.guncangan.sumber}. Jarak: estimasi dari episentrum USGS.`,
          kb.tanggal_data,
          kb.status_sumber,
        ]
      );
    }
  }
}
