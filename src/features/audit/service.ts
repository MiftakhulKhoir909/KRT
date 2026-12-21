import "server-only";

import type { Database } from "@/db";
import { auditLogs, type NewAuditLog } from "@/db/schema";

export type AuditWriter = Pick<Database, "insert">;

/**
 * Menulis satu baris audit di dalam transaksi pemanggil. Jangan pernah mengirim
 * kata sandi, hash, token, atau rahasia lain melalui metadata/alasan.
 */
export async function writeAuditLog(
  db: AuditWriter,
  entry: Omit<NewAuditLog, "id" | "createdAt">,
): Promise<void> {
  await db.insert(auditLogs).values(entry);
}
