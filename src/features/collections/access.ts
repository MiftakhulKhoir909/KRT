import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import type { Database } from "@/db";
import { collectionAssignments } from "@/db/schema";

type DbExecutor = Pick<Database, "select">;

export interface PeriodActor {
  userId: string;
  roles: readonly string[];
}

/**
 * Super Admin memiliki akses penuh; petugas lain hanya boleh memproses periode
 * yang masih memiliki penugasan aktif atas namanya.
 */
export async function canProcessCollectionPeriod(
  db: DbExecutor,
  actor: PeriodActor,
  periodId: string,
): Promise<boolean> {
  if (actor.roles.includes("SUPER_ADMIN")) return true;

  const [assignment] = await db
    .select({ id: collectionAssignments.id })
    .from(collectionAssignments)
    .where(
      and(
        eq(collectionAssignments.collectionPeriodId, periodId),
        eq(collectionAssignments.userId, actor.userId),
        isNull(collectionAssignments.revokedAt),
      ),
    )
    .limit(1);

  return Boolean(assignment);
}
