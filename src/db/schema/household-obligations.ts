import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  index,
  pgTable,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { collectionPeriods } from "./collection-periods";
import { households } from "./households";
import { users } from "./users";

export const HOUSEHOLD_OBLIGATION_STATUSES = ["included", "exempt"] as const;

export const householdObligations = pgTable(
  "household_obligations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    householdId: uuid("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "restrict" }),
    collectionPeriodId: uuid("collection_period_id")
      .notNull()
      .references(() => collectionPeriods.id, { onDelete: "restrict" }),
    nominalKewajiban: bigint("nominal_kewajiban", { mode: "number" }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("included"),
    catatan: varchar("catatan", { length: 500 }),
    alasanPengecualian: varchar("alasan_pengecualian", { length: 500 }),
    dibuatOleh: uuid("dibuat_oleh")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique("household_obligations_household_period_unique").on(
      table.householdId,
      table.collectionPeriodId,
    ),
    index("household_obligations_period_status_idx").on(
      table.collectionPeriodId,
      table.status,
    ),
    index("household_obligations_household_idx").on(table.householdId),
    index("household_obligations_period_household_idx").on(table.collectionPeriodId, table.householdId),
    check(
      "household_obligations_nominal_non_negative",
      sql`${table.nominalKewajiban} between 0 and 9007199254740991`,
    ),
    check(
      "household_obligations_status_valid",
      sql`${table.status} in ('included', 'exempt')`,
    ),
    check(
      "household_obligations_exemption_reason_required",
      sql`(${table.status} = 'exempt' and length(btrim(coalesce(${table.alasanPengecualian}, ''))) > 0) or (${table.status} = 'included' and ${table.alasanPengecualian} is null)`,
    ),
    check(
      "household_obligations_note_not_blank",
      sql`${table.catatan} is null or length(btrim(${table.catatan})) > 0`,
    ),
  ],
);

export type HouseholdObligation = typeof householdObligations.$inferSelect;
export type NewHouseholdObligation = typeof householdObligations.$inferInsert;
