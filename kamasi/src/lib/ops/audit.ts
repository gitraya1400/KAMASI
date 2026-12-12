import type { DbExecutor } from "@/lib/db";
import type { OpsSession } from "@/lib/auth";

/** Menulis jejak audit append-only (trigger DB menolak UPDATE/DELETE). */
export async function writeAudit(
  db: DbExecutor,
  actor: Pick<OpsSession, "email" | "role"> | { email: string; role: string },
  action: string,
  entityType: string,
  entityId: string,
  before: unknown = null,
  after: unknown = null
): Promise<void> {
  await db.execute(
    `INSERT INTO audit_logs (actor_email, actor_role, action, entity_type, entity_id, before_json, after_json, created_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, NOW())`,
    [
      actor.email,
      actor.role,
      action,
      entityType,
      entityId,
      before === null ? null : JSON.stringify(before),
      after === null ? null : JSON.stringify(after),
    ]
  );
}
