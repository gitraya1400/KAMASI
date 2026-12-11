import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DbExecutor, KamasiDb } from "@/lib/db";
import { getServerConfig } from "@/lib/env";
import { stripHtmlToText } from "@/lib/security";
import { extractRecommendationActions } from "@/lib/siagaops/extractor";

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

export async function seedDatabaseIfEmpty(db: KamasiDb): Promise<void> {
  await db.withTransaction(async (tx) => {
    await tx.execute("SELECT pg_advisory_xact_lock(72617370)");

    const volcanoRow = await tx.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM volcanoes");
    if ((volcanoRow?.cnt ?? 0) === 0) {
      await seedMagmaSnapshot(tx);
    }

    const userRow = await tx.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM ops_users");
    if ((userRow?.cnt ?? 0) === 0) {
      await seedOpsUsers(tx);
    }

    const expRow = await tx.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM wilayah_paparan");
    if ((expRow?.cnt ?? 0) === 0) {
      await seedWilayahPaparan(tx);
    }

    const lembarRow = await tx.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM lembar_rekomendasi");
    if ((lembarRow?.cnt ?? 0) === 0) {
      await seedSiagaOpsWorkflow(tx);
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
    VALUES ('/api/v2/snapshot-bundle', 'initial_postman_snapshot', 200, $1, $2, $3)
    `,
    [sha, JSON.stringify({ note: "Snapshot Postman resmi MAGMA v2", bytes: buf.length }), fetchedAt]
  );

  await tx.execute(
    `
    INSERT INTO sync_state (
      job_name, last_success_at, last_attempt_at, status, message, consecutive_errors
    ) VALUES ('snapshot_seed', $1, $2, 'ok', 'Dimuat dari data snapshot resmi Postman MAGMA', 0)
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

  const users = [
    {
      id: "usr-esdm-pvmbg",
      email: "esdm.pvmbg@siagaops.local",
      name: "Tim Mitigasi & Pos PGA (ESDM/PVMBG)",
      role: "esdm",
      institution: "Pos PGA / PVMBG (Simulasi Akun Demo)",
      scopeKab: ["ALL"],
    },
    {
      id: "usr-pemda-agam",
      email: "pemda.agam@siagaops.local",
      name: "Koordinator Pemda Kab. Agam & Bukittinggi",
      role: "pemda",
      institution: "BPBD & Pemda Kab. Agam (Simulasi)",
      scopeKab: ["KABUPATEN AGAM", "KOTA BUKITTINGGI", "KOTA PADANG PANJANG"],
    },
    {
      id: "usr-pemda-td",
      email: "pemda.tanahdatar@siagaops.local",
      name: "Koordinator Pemda Tanah Datar & Padang",
      role: "pemda",
      institution: "BPBD & Pemda Tanah Datar / Padang (Simulasi)",
      scopeKab: ["KABUPATEN TANAH DATAR", "KOTA PADANG", "KABUPATEN SOLOK"],
    },
    {
      id: "usr-relawan-sumbar",
      email: "relawan.sumbar@siagaops.local",
      name: "Relawan & Komunitas Siaga Sumbar",
      role: "relawan",
      institution: "Jaringan Komunitas Relawan Sumbar (Simulasi)",
      scopeKab: [
        "KABUPATEN AGAM",
        "KABUPATEN TANAH DATAR",
        "KOTA BUKITTINGGI",
        "KOTA PADANG PANJANG",
        "KOTA PADANG",
        "KABUPATEN SOLOK",
      ],
    },
  ];

  for (const u of users) {
    await tx.execute(
      `
      INSERT INTO ops_users (id, email, name, role, institution, scope_kab, password_hash, created_at)
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
      ON CONFLICT (id) DO NOTHING
      `,
      [u.id, u.email, u.name, u.role, u.institution, JSON.stringify(u.scopeKab), pwHash, now]
    );
  }
}

async function seedWilayahPaparan(tx: DbExecutor): Promise<void> {
  const areaPath = path.resolve(process.cwd(), "data", "gazetteer", "sumbar_areas.json");
  if (!fs.existsSync(areaPath)) return;

  const raw = JSON.parse(fs.readFileSync(areaPath, "utf8")) as {
    areas: Array<{
      kec_code: string;
      kec_name: string;
      kab_id: string;
      kab_name: string;
      lat: number;
      lng: number;
      nearest_volcano_code: string;
      pop_total: number;
      sample_zone_frac: number;
      fallback_zones: {
        volcano?: { namobj?: string } | null;
        ground_movement?: { unsur?: string } | null;
        earthquake?: { kelas?: string } | null;
        tsunami?: { kelas?: string } | null;
      };
    }>;
  };

  const now = "2026-12-05T12:45:00+07:00";

  const insertArea = async (
    code: string,
    level: string,
    name: string,
    parentCode: string | null,
    lat: number,
    lon: number
  ) => {
    await tx.execute(
      `
      INSERT INTO admin_areas (code, level, name, parent_code, lat, lon, geom, fetched_at)
      VALUES (
        $1, $2, $3, $4, $5, $6,
        ST_SetSRID(ST_MakePoint($6::double precision, $5::double precision), 4326),
        $7
      )
      ON CONFLICT (code) DO NOTHING
      `,
      [code, level, name, parentCode, lat, lon, now]
    );
  };

  await insertArea("13", "province", "SUMATERA BARAT", null, -0.75, 100.45);

  for (const a of raw.areas) {
    await insertArea(a.kab_id, "city", a.kab_name, "13", a.lat, a.lng);
    await insertArea(a.kec_code, "district", a.kec_name, a.kab_id, a.lat, a.lng);

    // Estimasi distribusi penduduk per kelas zona KRB III / II / I (ESTIMASI — WorldPop constrained R2024B baseline demo)
    const volZone = (a.fallback_zones.volcano?.namobj || "").toUpperCase();
    let krb3Frac = 0;
    let krb2Frac = 0;
    let krb1Frac = 0;
    if (volZone.includes("KRB III")) {
      krb3Frac = 0.14;
      krb2Frac = 0.34;
      krb1Frac = 0.37;
    } else if (volZone.includes("KRB II")) {
      krb3Frac = 0.05;
      krb2Frac = 0.28;
      krb1Frac = 0.42;
    } else if (volZone.includes("KRB I")) {
      krb3Frac = 0;
      krb2Frac = 0.08;
      krb1Frac = 0.48;
    } else {
      // Wilayah tanpa KRB gunung api aktif (misal pesisir Padang: fokus gempa/gerakan tanah)
      krb3Frac = 0;
      krb2Frac = 0;
      krb1Frac = a.sample_zone_frac >= 0.6 ? 0.15 : 0.05;
    }

    const popKrb3 = Math.round(a.pop_total * krb3Frac);
    const popKrb2 = Math.round(a.pop_total * krb2Frac);
    const popKrb1 = Math.round(a.pop_total * krb1Frac);

    await tx.execute(
      `
      INSERT INTO wilayah_paparan (
        kec_code, kec_name, kab_name, volcano_code, lat, lon, geom,
        pop_total, pop_krb_iii, pop_krb_ii, pop_krb_i,
        exposure_source, exposure_version, is_estimate
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        ST_SetSRID(ST_MakePoint($6::double precision, $5::double precision), 4326),
        $7, $8, $9, $10,
        'Estimasi Model Baseline WorldPop Constrained Indonesia (CC BY 4.0)',
        'R2024B-demo-sumbar',
        TRUE
      )
      ON CONFLICT (kec_code) DO UPDATE SET
        pop_total = EXCLUDED.pop_total,
        pop_krb_iii = EXCLUDED.pop_krb_iii,
        pop_krb_ii = EXCLUDED.pop_krb_ii,
        pop_krb_i = EXCLUDED.pop_krb_i,
        geom = EXCLUDED.geom
      `,
      [
        a.kec_code,
        a.kec_name,
        a.kab_name,
        a.nearest_volcano_code,
        a.lat,
        a.lng,
        a.pop_total,
        popKrb3,
        popKrb2,
        popKrb1,
      ]
    );

    // Grid 3x3 sampel zona L1 untuk transparansi titik my-location
    const totalSamples = 9;
    const inZoneCount = Math.max(
      0,
      Math.min(totalSamples, Math.round(a.sample_zone_frac * totalSamples))
    );
    for (let i = 0; i < totalSamples; i++) {
      const dx = ((i % 3) - 1) * 0.012;
      const dy = (Math.floor(i / 3) - 1) * 0.012;
      const active = i < inZoneCount;
      const latS = Number((a.lat + dy).toFixed(4));
      const lonS = Number((a.lng + dx).toFixed(4));
      await tx.execute(
        `
        INSERT INTO zone_samples (
          kec_code, sample_no, lat, lon, geom, volcano_zone, gm_zone, eq_zone, tsunami_zone, source_mode, sampled_at
        ) VALUES (
          $1, $2, $3, $4,
          ST_SetSRID(ST_MakePoint($4::double precision, $3::double precision), 4326),
          $5, $6, $7, $8, 'snapshot_baseline', $9
        )
        ON CONFLICT (kec_code, sample_no) DO NOTHING
        `,
        [
          a.kec_code,
          i + 1,
          latS,
          lonS,
          active ? a.fallback_zones.volcano?.namobj ?? null : null,
          active ? a.fallback_zones.ground_movement?.unsur ?? null : null,
          active ? a.fallback_zones.earthquake?.kelas ?? null : null,
          active ? a.fallback_zones.tsunami?.kelas ?? null : null,
          now,
        ]
      );
    }
  }
}

async function seedSiagaOpsWorkflow(tx: DbExecutor): Promise<void> {
  // 1. Kontak Daerah Terdaftar (SIMULASI — tanpa nama atau nomor sungguhan, Bagian 6 & 12.E1)
  const contacts = [
    {
      id: "ktk-agam-01",
      kab: "KABUPATEN AGAM",
      kec: "Candung",
      jabatan: "Pusdalops BPBD Kab. Agam (Kontak Contoh 1)",
      instansi: "BPBD Kabupaten Agam [SIMULASI]",
      level: 1,
      hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"],
    },
    {
      id: "ktk-agam-02",
      kab: "KABUPATEN AGAM",
      kec: "Sungai Pua",
      jabatan: "Sekretariat Kecamatan Sungai Pua (Kontak Contoh 2)",
      instansi: "Kecamatan Sungai Pua, Kab. Agam [SIMULASI]",
      level: 1,
      hazards: ["VOLCANO", "GROUNDMOVE"],
    },
    {
      id: "ktk-td-01",
      kab: "KABUPATEN TANAH DATAR",
      kec: "X Koto",
      jabatan: "Pusdalops BPBD Kab. Tanah Datar (Kontak Contoh 3)",
      instansi: "BPBD Kabupaten Tanah Datar [SIMULASI]",
      level: 1,
      hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"],
    },
    {
      id: "ktk-bkt-01",
      kab: "KOTA BUKITTINGGI",
      kec: "Mandiangin Koto Selayan",
      jabatan: "Kalaksa BPBD Kota Bukittinggi (Kontak Contoh 4)",
      instansi: "BPBD Kota Bukittinggi [SIMULASI]",
      level: 1,
      hazards: ["VOLCANO", "QUAKE"],
    },
    {
      id: "ktk-pp-01",
      kab: "KOTA PADANG PANJANG",
      kec: "Padang Panjang Timur",
      jabatan: "Pusdalops BPBD Kota Padang Panjang (Kontak Contoh 5)",
      instansi: "BPBD Kota Padang Panjang [SIMULASI]",
      level: 1,
      hazards: ["VOLCANO", "GROUNDMOVE"],
    },
    {
      id: "ktk-pdg-01",
      kab: "KOTA PADANG",
      kec: "Lubuk Kilangan",
      jabatan: "Pusdalops BPBD Kota Padang (Kontak Contoh 6)",
      instansi: "BPBD Kota Padang [SIMULASI]",
      level: 1,
      hazards: ["GROUNDMOVE", "QUAKE"],
    },
    {
      id: "ktk-solok-01",
      kab: "KABUPATEN SOLOK",
      kec: "Lembang Jaya",
      jabatan: "Pusdalops BPBD Kab. Solok (Kontak Contoh 7)",
      instansi: "BPBD Kabupaten Solok [SIMULASI]",
      level: 1,
      hazards: ["VOLCANO", "GROUNDMOVE"],
    },
    {
      id: "ktk-prov-01",
      kab: "PROVINSI SUMATERA BARAT",
      kec: null,
      jabatan: "Eskalasi Tingkat Provinsi — Pusdalops BPBD Sumbar",
      instansi: "BPBD Provinsi Sumatera Barat [SIMULASI]",
      level: 2,
      hazards: ["VOLCANO", "GROUNDMOVE", "QUAKE"],
    },
  ];

  for (const c of contacts) {
    await tx.execute(
      `
      INSERT INTO kontak_daerah (
        id, kab_name, kec_name, jabatan, instansi, channel, escalation_level, hazard_scope, active, is_simulation
      ) VALUES ($1, $2, $3, $4, $5, 'in_app', $6, $7::jsonb, TRUE, TRUE)
      ON CONFLICT (id) DO NOTHING
      `,
      [c.id, c.kab, c.kec, c.jabatan, c.instansi, c.level, JSON.stringify(c.hazards)]
    );
  }

  // 2. Bentuk Lembar Rekomendasi Otomatis (F1) dari data NYATA snapshot MAGMA (Marapi, Kerinci, Gerakan Tanah)
  const marVar = await tx.queryOne<{
    noticenumber: string;
    tanggal: string | null;
    rekomendasi: string | null;
    share_url: string | null;
    fetched_at: string;
  }>("SELECT noticenumber, tanggal, rekomendasi, share_url, fetched_at FROM var_reports WHERE volcano_code = 'MAR' ORDER BY tanggal DESC LIMIT 1");

  const marVen = await tx.queryOne<{
    id: string;
    volcano_name: string;
    occurred_at: string;
    local_datetime: string | null;
    tingkat_aktivitas: string | null;
    rekomendasi: string | null;
    visual_desc: string | null;
    share_url: string | null;
  }>("SELECT id, volcano_name, occurred_at, local_datetime, tingkat_aktivitas, rekomendasi, visual_desc, share_url FROM vens WHERE volcano_code = 'MAR' ORDER BY occurred_at DESC LIMIT 1");

  const kerVar = await tx.queryOne<{
    noticenumber: string;
    tanggal: string | null;
    rekomendasi: string | null;
    share_url: string | null;
    fetched_at: string;
  }>("SELECT noticenumber, tanggal, rekomendasi, share_url, fetched_at FROM var_reports WHERE volcano_code = 'KER' ORDER BY tanggal DESC LIMIT 1");

  const latestGm = await tx.queryOne<{
    id: string;
    judul: string;
    local_datetime: string | null;
    provinsi: string | null;
    kabupaten_kota: string | null;
    rekomendasi: string | null;
    share_url: string | null;
    fetched_at: string;
  }>("SELECT id, judul, local_datetime, provinsi, kabupaten_kota, rekomendasi, share_url, fetched_at FROM ground_movements ORDER BY local_datetime DESC LIMIT 1");

  // Gunakan waktu T0 relatif terhadap sekarang agar SLA/durasi T0-T3 realistis & informatif saat demo
  const nowMs = Date.now();
  const minAgo = (mins: number) => new Date(nowMs - mins * 60_000).toISOString();

  const marText =
    marVen?.rekomendasi ||
    marVar?.rekomendasi ||
    "Masyarakat di sekitar Gunungapi Marapi dan pendaki/pengunjung/wisatawan agar tidak memasuki dan tidak melakukan kegiatan di dalam wilayah radius 3 km dari pusat aktivitas (Kawah Verbeek) Gunungapi Marapi. Masyarakat yang bermukim di sekitar lembah/aliran/bantaran sungai-sungai yang berhulu di puncak Gunungapi Marapi agar selalu mewaspadai potensi ancaman bahaya lahar yang dapat terjadi terutama di saat musim hujan.";

  const marExt = extractRecommendationActions(marText, 2);

  await tx.execute(
    `
    INSERT INTO lembar_rekomendasi (
      id, source_type, source_id, hazard_type, volcano_code, title, status_label, status_level,
      official_text, official_number, official_share_url, extracted_actions, affected_areas,
      t0_issued_at, sla_minutes, is_active, is_simulation
    ) VALUES (
      'lmb-mar-01', 'VEN', $1, 'VOLCANO', 'MAR',
      $2, 'Level II (Waspada)', 2,
      $3, $4, $5, $6::jsonb, $7::jsonb,
      $8, 30, TRUE, FALSE
    )
    ON CONFLICT (id) DO NOTHING
    `,
    [
      marVen?.id || marVar?.noticenumber || "MAR-2026-12",
      `Lembar Rekomendasi G. Marapi — Aktivitas Erupsi & Level II (Waspada)`,
      marText,
      marVar?.noticenumber || "VAR/VEN MAGMA MAR",
      marVen?.share_url || marVar?.share_url || "https://magma.esdm.go.id",
      JSON.stringify(marExt.actions),
      JSON.stringify([
        { kab_name: "KABUPATEN AGAM", kec_codes: ["1306070", "1306060", "1306050"], krb_zones: ["KRB III", "KRB II"] },
        { kab_name: "KABUPATEN TANAH DATAR", kec_codes: ["1304010", "1304060"], krb_zones: ["KRB III", "KRB II"] },
        { kab_name: "KOTA BUKITTINGGI", kec_codes: ["1375010"], krb_zones: ["KRB I"] },
        { kab_name: "KOTA PADANG PANJANG", kec_codes: ["1374010"], krb_zones: ["KRB II", "KRB I"] },
      ]),
      minAgo(52),
    ]
  );

  const kerText =
    kerVar?.rekomendasi ||
    "Masyarakat di sekitar Gunungapi Kerinci dan pengunjung/wisatawan tidak diperbolehkan mendaki kawah yang ada di puncak Gunungapi Kerinci di dalam radius 3 km dari kawah aktif. Sebaiknya jalur penerbangan di sekitar Gunungapi Kerinci dihindari karena sewaktu-waktu masih memiliki potensi letusan abu.";
  const kerExt = extractRecommendationActions(kerText, 2);

  await tx.execute(
    `
    INSERT INTO lembar_rekomendasi (
      id, source_type, source_id, hazard_type, volcano_code, title, status_label, status_level,
      official_text, official_number, official_share_url, extracted_actions, affected_areas,
      t0_issued_at, sla_minutes, is_active, is_simulation
    ) VALUES (
      'lmb-ker-01', 'VAR', $1, 'VOLCANO', 'KER',
      'Lembar Rekomendasi G. Kerinci — Status Level II (Waspada)', 'Level II (Waspada)', 2,
      $2, $3, $4, $5::jsonb, $6::jsonb,
      $7, 45, TRUE, FALSE
    )
    ON CONFLICT (id) DO NOTHING
    `,
    [
      kerVar?.noticenumber || "VAR-KER-2026",
      kerText,
      kerVar?.noticenumber || "VAR MAGMA KER",
      kerVar?.share_url || "https://magma.esdm.go.id",
      JSON.stringify(kerExt.actions),
      JSON.stringify([
        { kab_name: "KABUPATEN SOLOK", kec_codes: ["1302080"], krb_zones: ["KRB II", "KRB I"] },
      ]),
      minAgo(38),
    ]
  );

  const gmText =
    latestGm?.rekomendasi ||
    "Masyarakat yang bermukim di sekitar lereng terjal dan tebing jalan diminta meningkatkan kewaspadaan saat hujan intensitas tinggi, menutup retakan tanah dengan tanah lempung dipadatkan, serta menata saluran drainase permukaan agar tidak meresap ke bidang gelincir.";
  const gmExt = extractRecommendationActions(gmText, null);

  await tx.execute(
    `
    INSERT INTO lembar_rekomendasi (
      id, source_type, source_id, hazard_type, volcano_code, title, status_label, status_level,
      official_text, official_number, official_share_url, extracted_actions, affected_areas,
      t0_issued_at, sla_minutes, is_active, is_simulation
    ) VALUES (
      'lmb-gm-01', 'GROUNDMOVE', $1, 'GROUNDMOVE', NULL,
      $2, 'Rekomendasi Teknis Gerakan Tanah', NULL,
      $3, $4, $5, $6::jsonb, $7::jsonb,
      $8, 60, TRUE, FALSE
    )
    ON CONFLICT (id) DO NOTHING
    `,
    [
      latestGm?.id || "GM-2026-01",
      `Lembar Rekomendasi Gerakan Tanah — ${latestGm?.judul || "Kajian Lereng & Jalur Sitinjau Lauik"}`,
      gmText,
      latestGm?.local_datetime || "Laporan Tanggapan PVMBG",
      latestGm?.share_url || "https://magma.esdm.go.id",
      JSON.stringify(gmExt.actions),
      JSON.stringify([
        { kab_name: "KOTA PADANG", kec_codes: ["1371070", "1371110"], krb_zones: ["Menengah-Tinggi"] },
      ]),
      minAgo(24),
    ]
  );

  // 3. Pengiriman & Konfirmasi T0-T3 (SIMULASI — menunjukkan variasi: Selesai T3, Tindak Lanjut T2, Diterima T1, & Lewat Batas Eskalasi!)
  const dispatches = [
    {
      id: "dsp-mar-agam-01",
      lembarId: "lmb-mar-01",
      kontakId: "ktk-agam-01",
      kab: "KABUPATEN AGAM",
      kecCode: "1306070",
      kecName: "Canduang",
      t0: minAgo(52),
      sent: minAgo(51),
      t1: minAgo(47),
      t1Ok: true,
      t2: minAgo(35),
      t2Note: "Rambu batas radius 3 km dan koordinasi wali nagari di Candung & Sungai Pua sudah diaktifkan.",
      t3: null,
      t3Note: null,
      kendala: null,
      status: "ditindaklanjuti",
      sla: 30,
      escAt: null,
      escTo: null,
      by: "pemda.agam@siagaops.local",
    },
    {
      id: "dsp-mar-agam-02",
      lembarId: "lmb-mar-01",
      kontakId: "ktk-agam-02",
      kab: "KABUPATEN AGAM",
      kecCode: "1306060",
      kecName: "Sungai Pua",
      t0: minAgo(52),
      sent: minAgo(51),
      t1: minAgo(44),
      t1Ok: true,
      t2: null,
      t2Note: null,
      t3: null,
      t3Note: null,
      kendala: "Menunggu konfirmasi penutupan portal akses ladang atas di Batu Palano.",
      status: "diterima",
      sla: 30,
      escAt: null,
      escTo: null,
      by: "pemda.agam@siagaops.local",
    },
    {
      id: "dsp-mar-td-01",
      lembarId: "lmb-mar-01",
      kontakId: "ktk-td-01",
      kab: "KABUPATEN TANAH DATAR",
      kecCode: "1304010",
      kecName: "X Koto",
      t0: minAgo(52),
      sent: minAgo(51),
      t1: null,
      t1Ok: false,
      t2: null,
      t2Note: null,
      t3: null,
      t3Note: null,
      kendala: null,
      status: "eskalasi",
      sla: 30,
      escAt: minAgo(18),
      escTo: "BPBD Provinsi Sumatera Barat [SIMULASI]",
      by: null,
    },
    {
      id: "dsp-mar-bkt-01",
      lembarId: "lmb-mar-01",
      kontakId: "ktk-bkt-01",
      kab: "KOTA BUKITTINGGI",
      kecCode: "1375010",
      kecName: "Guguk Panjang",
      t0: minAgo(52),
      sent: minAgo(51),
      t1: minAgo(48),
      t1Ok: true,
      t2: minAgo(39),
      t2Note: "Surat edaran resmi PVMBG diteruskan ke seluruh kelurahan dan puskesmas untuk kesiapan masker.",
      t3: minAgo(14),
      t3Note: "Sosialisasi selesai pada 9 kelurahan; posko siaga abu vulkanik siap.",
      kendala: null,
      status: "selesai",
      sla: 30,
      escAt: null,
      escTo: null,
      by: "pemda.agam@siagaops.local",
    },
    {
      id: "dsp-ker-solok-01",
      lembarId: "lmb-ker-01",
      kontakId: "ktk-solok-01",
      kab: "KABUPATEN SOLOK",
      kecCode: "1302080",
      kecName: "Gunung Talang",
      t0: minAgo(38),
      sent: minAgo(37),
      t1: minAgo(31),
      t1Ok: true,
      t2: null,
      t2Note: null,
      t3: null,
      t3Note: null,
      kendala: null,
      status: "diterima",
      sla: 45,
      escAt: null,
      escTo: null,
      by: "pemda.tanahdatar@siagaops.local",
    },
    {
      id: "dsp-gm-pdg-01",
      lembarId: "lmb-gm-01",
      kontakId: "ktk-pdg-01",
      kab: "KOTA PADANG",
      kecCode: "1371110",
      kecName: "Koto Tangah",
      t0: minAgo(24),
      sent: minAgo(23),
      t1: minAgo(19),
      t1Ok: true,
      t2: minAgo(11),
      t2Note: "Tim BPBD & PU meninjau drainase tebing di jalur Indarung - Sitinjau Lauik.",
      t3: null,
      t3Note: null,
      kendala: null,
      status: "ditindaklanjuti",
      sla: 60,
      escAt: null,
      escTo: null,
      by: "pemda.tanahdatar@siagaops.local",
    },
  ];

  for (const d of dispatches) {
    await tx.execute(
      `
      INSERT INTO pengiriman_konfirmasi (
        id, lembar_id, kontak_id, kab_name, kec_code, kec_name,
        t0_at, sent_at, t1_received_at, t1_understood, t2_action_at, t2_action_note,
        t3_completed_at, t3_completion_note, kendala_note, status, sla_minutes,
        escalated_at, escalated_to, confirmed_by, is_simulation, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11, $12,
        $13, $14, $15, $16, $17,
        $18, $19, $20, TRUE, $21
      )
      ON CONFLICT (id) DO NOTHING
      `,
      [
        d.id,
        d.lembarId,
        d.kontakId,
        d.kab,
        d.kecCode,
        d.kecName,
        d.t0,
        d.sent,
        d.t1,
        d.t1Ok,
        d.t2,
        d.t2Note,
        d.t3,
        d.t3Note,
        d.kendala,
        d.status,
        d.sla,
        d.escAt,
        d.escTo,
        d.by,
        d.t3 || d.t2 || d.t1 || d.escAt || d.sent,
      ]
    );
  }

  // 4. Laporan Lapangan Terstruktur Relawan (F3 — SIMULASI)
  const reports = [
    {
      id: "lpr-sim-01",
      lembarId: "lmb-mar-01",
      email: "relawan.sumbar@siagaops.local",
      name: "Relawan Nagari Bukik Batabuah [SIMULASI]",
      kab: "KABUPATEN AGAM",
      kecCode: "1306070",
      kecName: "Canduang",
      lat: -0.3462,
      lon: 100.4321,
      hazard: "VOLCANO",
      summary: "Hujan abu tipis teramati di halaman sekolah dan ruas jalan utama Nagari Bukik Batabuah (di luar radius 3 km). Warga membutuhkan masker tambahan dan informasi resmi terkait aliran sungai berhulu Marapi.",
      needs: ["Masker medis", "Penerusan teks rekomendasi resmi", "Papan informasi nagari"],
      urgency: "tinggi",
      verif: "terverifikasi",
      vBy: "esdm.pvmbg@siagaops.local",
      vRole: "esdm",
      vNote: "Dikonfirmasi selaras arah sebaran abu VAR terbaru. Di luar radius larangan 3 km.",
      vAt: minAgo(22),
      created: minAgo(30),
    },
    {
      id: "lpr-sim-02",
      lembarId: "lmb-mar-01",
      email: "relawan.sumbar@siagaops.local",
      name: "Komunitas Siaga X Koto [SIMULASI]",
      kab: "KABUPATEN TANAH DATAR",
      kecCode: "1304010",
      kecName: "X Koto",
      lat: -0.4255,
      lon: 100.4285,
      hazard: "VOLCANO",
      summary: "Debit air sungai berhulu puncak mulai keruh disertai hujan deras di hulu sejak 25 menit lalu. Belum ada rambu peringatan baru di jembatan utama.",
      needs: ["Pemantauan alur sungai oleh BPBD", "Penerusan informasi ke warga bantaran"],
      urgency: "tinggi",
      verif: "belum_terverifikasi",
      vBy: null,
      vRole: null,
      vNote: null,
      vAt: null,
      created: minAgo(14),
    },
    {
      id: "lpr-sim-03",
      lembarId: "lmb-mar-01",
      email: "relawan.sumbar@siagaops.local",
      name: "Relawan Sungai Pua [SIMULASI]",
      kab: "KABUPATEN AGAM",
      kecCode: "1306060",
      kecName: "Sungai Pua",
      lat: -0.3518,
      lon: 100.4092,
      hazard: "VOLCANO",
      summary: "Sejumlah pengunjung terlihat masih menanyakan akses jalur pendakian dekat batas kawasan. Diperlukan papan pengumuman teks rekomendasi resmi di simpang nagari.",
      needs: ["Sosialisasi pembatasan radius 3 km", "Koordinasi pengelola wisata"],
      urgency: "sedang",
      verif: "terverifikasi",
      vBy: "pemda.agam@siagaops.local",
      vRole: "pemda",
      vNote: "Terverifikasi oleh BPBD Kab. Agam; ditindaklanjuti pada kolaborasi sosialisasi simpang nagari.",
      vAt: minAgo(18),
      created: minAgo(27),
    },
    {
      id: "lpr-sim-04",
      lembarId: "lmb-gm-01",
      email: "relawan.sumbar@siagaops.local",
      name: "Relawan Jalur Sitinjau [SIMULASI]",
      kab: "KOTA PADANG",
      kecCode: "1371110",
      kecName: "Koto Tangah",
      lat: -0.9532,
      lon: 100.4518,
      hazard: "GROUNDMOVE",
      summary: "Muncul retakan tanah selebar ±10 cm di bahu lereng atas permukiman dekat saluran air setelah hujan malam.",
      needs: ["Evaluasi teknis Badan Geologi", "Penataan drainase sementara"],
      urgency: "tinggi",
      verif: "butuh_evaluasi_pvmbg",
      vBy: "pemda.tanahdatar@siagaops.local",
      vRole: "pemda",
      vNote: "Diteruskan ke tim teknis PVMBG untuk evaluasi gerakan tanah.",
      vAt: minAgo(9),
      created: minAgo(16),
    },
  ];

  for (const r of reports) {
    await tx.execute(
      `
      INSERT INTO laporan_lapangan (
        id, lembar_id, reporter_email, reporter_name, kab_name, kec_code, kec_name,
        lat, lon, geom, hazard_type, condition_summary, needs_list, urgency,
        photo_consent, verification_status, verified_by, verified_role, verification_note,
        verified_at, needs_action, is_simulation, created_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, ST_SetSRID(ST_MakePoint($9::double precision, $8::double precision), 4326),
        $10, $11, $12::jsonb, $13,
        TRUE, $14, $15, $16, $17,
        $18, TRUE, TRUE, $19
      )
      ON CONFLICT (id) DO NOTHING
      `,
      [
        r.id,
        r.lembarId,
        r.email,
        r.name,
        r.kab,
        r.kecCode,
        r.kecName,
        r.lat,
        r.lon,
        r.hazard,
        r.summary,
        JSON.stringify(r.needs),
        r.urgency,
        r.verif,
        r.vBy,
        r.vRole,
        r.vNote,
        r.vAt,
        r.created,
      ]
    );
  }

  // 5. Kolaborasi Pemda-Relawan (F5 — SIMULASI, dengan guard tegas anti zona terlarang)
  await tx.execute(
    `
    INSERT INTO kolaborasi_tugas (
      id, lembar_id, laporan_id, kab_name, kec_name, title, action_category, description,
      needed_volunteers, prohibited_zone_guard, opened_by, status, offers, is_simulation, created_at, updated_at
    ) VALUES
    (
      'kol-sim-01', 'lmb-mar-01', 'lpr-sim-01', 'KABUPATEN AGAM', 'Candung',
      'Penyampaian Teks Rekomendasi Resmi & Pembagian Masker di Luar Radius 3 km',
      'Penyampaian informasi ke warga',
      'Mendampingi aparat nagari menyebarkan lembar rekomendasi resmi PVMBG (teks utuh) dan masker ke titik kumpul aman di Bukik Batabuah.',
      6,
      'DILARANG keras memasuki radius 3 km dari Kawah Verbeek G. Marapi atau alur sungai saat hujan lebat.',
      'pemda.agam@siagaops.local',
      'berjalan',
      $1::jsonb,
      TRUE, $2, $3
    ),
    (
      'kol-sim-02', 'lmb-mar-01', 'lpr-sim-03', 'KABUPATEN AGAM', 'Sungai Pua',
      'Pemasangan Papan Informasi Status & Rekomendasi Resmi di Simpang Jalur Wisata',
      'Kesiapsiagaan',
      'Membantu pemasangan spanduk cetak teks rekomendasi resmi PVMBG di simpang nagari (zona aman di luar KRB III).',
      4,
      'Seluruh kegiatan hanya dilakukan pada titik aman di luar radius larangan 3 km sesuai rekomendasi PVMBG.',
      'pemda.agam@siagaops.local',
      'dibuka',
      $4::jsonb,
      TRUE, $3, $3
    )
    ON CONFLICT (id) DO NOTHING
    `,
    [
      JSON.stringify([
        {
          email: "relawan.sumbar@siagaops.local",
          name: "Relawan & Komunitas Siaga Sumbar",
          status: "diterima",
          note: "Tim 4 relawan siap di Kantor Wali Nagari Bukik Batabuah.",
          progressNote: "3 dari 5 jorong sudah menerima lembaran rekomendasi resmi.",
          updatedAt: minAgo(12),
        },
      ]),
      minAgo(20),
      minAgo(12),
      JSON.stringify([]),
    ]
  );

  // 6. Seed alert_events dari VEN Marapi nyata
  if (marVen) {
    await tx.execute(
      `
      INSERT INTO alert_events (
        id, source_type, source_id, volcano_code, kab_name, title, summary, share_url, is_simulation, detected_at
      ) VALUES ($1, 'VEN', $2, 'MAR', 'KABUPATEN AGAM', $3, $4, $5, FALSE, $6)
      ON CONFLICT (id) DO NOTHING
      `,
      [
        `evt-ven-${marVen.id}`,
        marVen.id,
        `Erupsi G. ${marVen.volcano_name} (${marVen.local_datetime || "-"})`,
        marVen.visual_desc || "Laporan kejadian letusan resmi MAGMA PVMBG.",
        marVen.share_url,
        minAgo(52),
      ]
    );
  }

  // 7. Seed awal audit_logs
  await tx.execute(
    `
    INSERT INTO audit_logs (actor_email, actor_role, action, entity_type, entity_id, after_json, created_at)
    VALUES ('system@siagaops.local', 'admin', 'SEED_INITIAL_LEMBAR', 'lembar_rekomendasi', 'lmb-mar-01', $1::jsonb, $2)
    `,
    [JSON.stringify({ source: "MAGMA snapshot", status: "Level II (Waspada)" }), minAgo(52)]
  );
}
