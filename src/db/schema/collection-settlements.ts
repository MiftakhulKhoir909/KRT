import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  index,
  pgTable,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { collectionPeriods } from "./collection-periods";
import { collectionSubmissions } from "./collection-submissions";
import { users } from "./users";

/**
 * Penyelesaian satu pengajuan approved. Unik per pengajuan untuk mencegah
 * pemrosesan ganda; nominal bruto dihitung server dari pembayaran sah.
 * Nilai bersih sama dengan bruto karena biaya operasional dicatat sebagai
 * pengeluaran kas terpisah (B28).
 */
export const collectionSettlements = pgTable(
  "collection_settlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => collectionSubmissions.id, { onDelete: "restrict" }),
    collectionPeriodId: uuid("collection_period_id")
      .notNull()
      .references(() => collectionPeriods.id, { onDelete: "restrict" }),
    amount: bigint("amount", { mode: "number" }).notNull(),
    settledBy: uuid("settled_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    settledAt: timestamp("settled_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("collection_settlements_submission_unique").on(table.submissionId),
    index("collection_settlements_period_idx").on(table.collectionPeriodId),
    index("collection_settlements_settled_by_idx").on(table.settledBy),
    index("collection_settlements_settled_at_idx").on(table.settledAt),
    check(
      "collection_settlements_amount_positive",
      sql`${table.amount} between 1 and 9007199254740991`,
    ),
  ],
);

export type CollectionSettlement = typeof collectionSettlements.$inferSelect;
export type NewCollectionSettlement = typeof collectionSettlements.$inferInsert;
