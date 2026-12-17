import type { DbExecutor } from '../config/database.js';

export interface AuditLogInput {
  userId: number | null;
  action: string;
  entityType: string;
  entityId: number | null;
  metadata?: Record<string, unknown> | null;
}

export async function recordAuditLog(
  db: DbExecutor,
  input: AuditLogInput,
): Promise<void> {
  const metadataJson = input.metadata ? JSON.stringify(input.metadata) : null;
  await db.execute(
    `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, metadata)
     VALUES (?, ?, ?, ?, ?)`,
    [input.userId, input.action, input.entityType, input.entityId, metadataJson],
  );
}
