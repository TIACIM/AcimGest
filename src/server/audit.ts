import { getDb } from "@/db";
import { auditLog } from "@/db/schema";

export async function writeAudit(userId: number, action: string, entity: string, entityId?: number, details = "") {
  await getDb().insert(auditLog).values({ userId, action, entity, entityId, details: details.slice(0, 500) });
}
