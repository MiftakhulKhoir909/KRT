import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { collectionTypes } from "./collection-types";

export const COLLECTION_PERIOD_STATUSES = ["draft", "active", "closed"] as const;

export const collectionPeriods = pgTable(
  "collection_periods",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    collectionTypeId: uuid("collection_type_id")
      .notNull()
      .references(() => collectionTypes.id, { onDelete: "restrict" }),
    nama: varchar("nama", { length: 150 }).notNull(),
    tanggalMulai: date("tanggal_mulai", { mode: "string" }).notNull(),
    tanggalSelesai: date("tanggal_selesai", { mode: "string" }).notNull(),
    nominalKewajiban: bigint("nominal_kewajiban", { mode: "number" }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("collection_periods_type_name_unique").on(
      table.collectionTypeId,
      sql`lower(btrim(${table.nama}))`,
    ),
    index("collection_periods_type_status_idx").on(table.collectionTypeId, table.status),
    index("collection_periods_dates_idx").on(table.tanggalMulai, table.tanggalSelesai),
    index("collection_periods_monthly_range_idx").on(table.collectionTypeId, table.tanggalMulai, table.tanggalSelesai),
    check("collection_periods_nama_not_blank", sql`length(btrim(${table.nama})) > 0`),
    check(
      "collection_periods_tanggal_berurutan",
      sql`${table.tanggalSelesai} >= ${table.tanggalMulai}`,
    ),
    check(
      "collection_periods_nominal_non_negative",
      sql`${table.nominalKewajiban} between 0 and 9007199254740991`,
    ),
    check(
      "collection_periods_status_valid",
      sql`${table.status} in ('draft', 'active', 'closed')`,
    ),
  ],
);

export type CollectionPeriod = typeof collectionPeriods.$inferSelect;
export type NewCollectionPeriod = typeof collectionPeriods.$inferInsert;
