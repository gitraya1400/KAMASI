import crypto from "node:crypto";
import { ensureDatabaseReady, parseJsonField } from "@/lib/db";
import { emitPipelineEvent } from "@/lib/pipeline/bus";
import { extractRecommendationActions } from "@/lib/siagaops/extractor";

export interface AlertEventInput {
  sourceType: "VEN" | "VONA" | "LEVEL_CHANGE" | "QUAKE" | "GROUNDMOVE" | "SIMULATED";
  sourceId: string;
  volcanoCode?: string | null;
  kabName?: string | null;
  title: string;
  summary: string;
  officialText?: string | null;
  statusLabel?: string | null;
  statusLevel?: number | null;
  shareUrl?: string | null;
  isSimulation?: boolean;
  slaMinutes?: number;
}

export async function recordAndDispatchAlert(input: AlertEventInput): Promise<{
  created: boolean;
  eventId: string;
  lembarId: string | null;
  dispatchesCreated: number;
}> {
  const db = await ensureDatabaseReady();

  const existing = await db.queryOne<{ id: string }>(
    "SELECT id FROM alert_events WHERE source_type = $1 AND source_id = $2",
    [input.sourceType, input.sourceId]
  );

  if (existing) {
    return { created: false, eventId: existing.id, lembarId: null, dispatchesCreated: 0 };
  }

  const eventId = `evt-${crypto.randomBytes(6).toString("hex")}`;
  const now = new Date().toISOString();

  await db.execute(
    `
    INSERT INTO alert_events (
      id, source_type, source_id, volcano_code, kab_name, title, summary, share_url, is_simulation, detected_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    `,
    [
      eventId,
      input.sourceType,
      input.sourceId,
      input.volcanoCode ?? null,
      input.kabName ?? null,
      input.title,
      input.summary,
      input.shareUrl ?? null,
      Boolean(input.isSimulation),
      now,
    ]
  );

  // Jika ada teks rekomendasi resmi atau simulasi insiden, otomatis bentuk Lembar Rekomendasi (F1) & teruskan ke Kontak Daerah (F2)
  let lembarId: string | null = null;
  let dispatchesCreated = 0;

  const officialText = (input.officialText || input.summary || "").trim();
  const hazardType: "VOLCANO" | "GROUNDMOVE" | "QUAKE" =
    input.sourceType === "GROUNDMOVE"
      ? "GROUNDMOVE"
      : input.sourceType === "QUAKE"
      ? "QUAKE"
      : "VOLCANO";

  if (officialText.length > 0 && (input.isSimulation || input.sourceType !== "VONA")) {
    lembarId = `lmb-${crypto.randomBytes(4).toString("hex")}`;
    const ext = extractRecommendationActions(officialText, input.statusLevel ?? 2);
    const targetKab = input.kabName || (input.volcanoCode === "MAR" ? "KABUPATEN AGAM" : "KABUPATEN TANAH DATAR");
    const slaMinutes = input.slaMinutes ?? 30;

    const lembarSourceType =
      input.sourceType === "SIMULATED"
        ? "SIMULASI"
        : input.sourceType === "LEVEL_CHANGE"
        ? "VAR"
        : input.sourceType;

    await db.execute(
      `
      INSERT INTO lembar_rekomendasi (
        id, source_type, source_id, hazard_type, volcano_code, title, status_label, status_level,
        official_text, official_number, official_share_url, extracted_actions, affected_areas,
        t0_issued_at, sla_minutes, is_active, is_simulation
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12::jsonb, $13::jsonb,
        $14, $15, TRUE, $16
      )
      `,
      [
        lembarId,
        lembarSourceType,
        input.sourceId,
        hazardType,
        input.volcanoCode ?? null,
        input.title,
        input.statusLabel || (input.isSimulation ? "Simulasi Tindak Lanjut" : "Aktif dari MAGMA"),
        input.statusLevel ?? null,
        officialText,
        input.sourceId,
        input.shareUrl ?? null,
        JSON.stringify(ext.actions),
        JSON.stringify([{ kab_name: targetKab, kec_codes: [], krb_zones: ext.mentionedKrbZones }]),
        now,
        slaMinutes,
        Boolean(input.isSimulation),
      ]
    );

    const contacts = await db.query<{
      id: string;
      kab_name: string;
      kec_name: string | null;
      hazard_scope: unknown;
    }>(
      "SELECT id, kab_name, kec_name, hazard_scope FROM kontak_daerah WHERE active = TRUE AND escalation_level = 1"
    );

    for (const c of contacts) {
      const scopes = parseJsonField<string[]>(c.hazard_scope, []);
      if (!scopes.includes(hazardType)) continue;
      const matchesKab =
        c.kab_name.toUpperCase() === targetKab.toUpperCase() ||
        (input.volcanoCode === "MAR" &&
          ["KABUPATEN AGAM", "KABUPATEN TANAH DATAR", "KOTA BUKITTINGGI", "KOTA PADANG PANJANG"].includes(
            c.kab_name.toUpperCase()
          ));
      if (!matchesKab) continue;

      const dispatchId = `dsp-${crypto.randomBytes(5).toString("hex")}`;
      const inserted = await db.execute(
        `
        INSERT INTO pengiriman_konfirmasi (
          id, lembar_id, kontak_id, kab_name, kec_name, t0_at, sent_at,
          status, sla_minutes, is_simulation, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $6, 'terkirim', $7, TRUE, $6)
        ON CONFLICT (lembar_id, kontak_id) DO NOTHING
        `,
        [dispatchId, lembarId, c.id, c.kab_name, c.kec_name, now, slaMinutes]
      );
      if (inserted > 0) dispatchesCreated += 1;
    }

    emitPipelineEvent("lembar_created", {
      lembarId,
      title: input.title,
      volcanoCode: input.volcanoCode ?? null,
      dispatchesCreated,
      isSimulation: Boolean(input.isSimulation),
    });
  }

  emitPipelineEvent("new_alert", {
    eventId,
    lembarId,
    sourceType: input.sourceType,
    volcanoCode: input.volcanoCode ?? null,
    kabName: input.kabName ?? null,
    title: input.title,
    isSimulation: Boolean(input.isSimulation),
    dispatchesCreated,
  });

  return { created: true, eventId, lembarId, dispatchesCreated };
}

export async function recordVolcanoLevelChanges(
  previousLevels: Map<string, number>,
  nextVolcanoes: Array<{
    code: string;
    name: string;
    statusLevel: number;
    statusText: string;
    sinceDate: string | null;
    kab: string | null;
  }>
): Promise<number> {
  const db = await ensureDatabaseReady();
  const now = new Date().toISOString();
  let changes = 0;

  for (const v of nextVolcanoes) {
    const prev = previousLevels.get(v.code);
    if (prev !== undefined && prev !== v.statusLevel) {
      changes += 1;
      await db.execute(
        `
        INSERT INTO volcano_status_history (volcano_code, old_level, new_level, status_text, since_date, detected_at)
        VALUES ($1, $2, $3, $4, $5, $6)
        `,
        [v.code, prev, v.statusLevel, v.statusText, v.sinceDate, now]
      );
      await recordAndDispatchAlert({
        sourceType: "LEVEL_CHANGE",
        sourceId: `${v.code}-${v.statusLevel}-${v.sinceDate || now.slice(0, 10)}`,
        volcanoCode: v.code,
        kabName: v.kab,
        statusLabel: v.statusText,
        statusLevel: v.statusLevel,
        title: `Perubahan Status G. ${v.name}: ${v.statusText}`,
        summary: `Tingkat aktivitas G. ${v.name} di MAGMA berubah dari Level ${prev} menjadi ${v.statusText}.`,
        isSimulation: false,
      });
    }
  }

  return changes;
}

export async function triggerSimulatedLembarDispatch(params: {
  volcanoCode: string;
  kabName: string;
  title: string;
  officialText: string;
  slaMinutes?: number;
}): Promise<{
  eventId: string;
  lembarId: string | null;
  dispatchesCreated: number;
}> {
  const sourceId = `sim-${Date.now()}`;
  const res = await recordAndDispatchAlert({
    sourceType: "SIMULATED",
    sourceId,
    volcanoCode: params.volcanoCode,
    kabName: params.kabName,
    statusLabel: "Simulasi Rekomendasi Aktif",
    statusLevel: 2,
    title: `[SIMULASI] ${params.title}`,
    summary: params.officialText.slice(0, 220),
    officialText: params.officialText,
    slaMinutes: params.slaMinutes ?? 30,
    isSimulation: true,
  });

  return {
    eventId: res.eventId,
    lembarId: res.lembarId,
    dispatchesCreated: res.dispatchesCreated,
  };
}
