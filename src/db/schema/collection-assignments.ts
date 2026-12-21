import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { collectionPeriods } from "./collection-periods";
import { users } from "./users";

/**
 * Penugasan disimpan sebagai riwayat. Pencabutan tidak menghapus record;
 * unique partial index hanya mencegah duplikasi penugasan yang masih aktif.
 */
export const collectionAssignments = pgTable(
  "collection_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    collectionPeriodId: uuid("collection_period_id")
      .notNull()
      .references(() => collectionPeriods.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    assignedBy: uuid("assigned_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by").references(() => users.id, {
      onDelete: "restrict",
    }),
  },
  (table) => [
    uniqueIndex("collection_assignments_active_unique")
      .on(table.collectionPeriodId, table.userId)
      .where(sql`${table.revokedAt} is null`),
    // Keputusan Tahap 4 (B19 diganti): paling banyak satu petugas aktif per periode.
    uniqueIndex("collection_assignments_one_active_per_period_unique")
      .on(table.collectionPeriodId)
      .where(sql`${table.revokedAt} is null`),
    index("collection_assignments_period_idx").on(table.collectionPeriodId),
    index("collection_assignments_user_idx").on(table.userId),
    index("collection_assignments_revoked_by_idx").on(table.revokedBy),
    check(
      "collection_assignments_revocation_consistent",
      sql`(${table.revokedAt} is null and ${table.revokedBy} is null) or (${table.revokedAt} is not null and ${table.revokedBy} is not null)`,
    ),
  ],
);

export type CollectionAssignment = typeof collectionAssignments.$inferSelect;
export type NewCollectionAssignment = typeof collectionAssignments.$inferInsert;
