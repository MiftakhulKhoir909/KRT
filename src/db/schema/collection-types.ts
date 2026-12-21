import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./users";

export const collectionTypes = pgTable(
  "collection_types",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nama: varchar("nama", { length: 150 }).notNull(),
    deskripsi: varchar("deskripsi", { length: 500 }),
    nominalStandar: bigint("nominal_standar", { mode: "number" }),
    aturanFrekuensi: varchar("aturan_frekuensi", { length: 200 }),
    ketentuanPembayaran: varchar("ketentuan_pembayaran", { length: 500 }),
    monthlyMode: boolean("monthly_mode").notNull().default(false),
    monthlyNominal: bigint("monthly_nominal", { mode: "number" }),
    startMonth: varchar("start_month", { length: 7 }),
    endMonth: varchar("end_month", { length: 7 }),
    defaultCollectorId: uuid("default_collector_id").references(() => users.id, { onDelete: "restrict" }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("collection_types_is_active_idx").on(table.isActive),
    check("collection_types_monthly_nominal_non_negative", sql`${table.monthlyNominal} is null or ${table.monthlyNominal} between 0 and 9007199254740991`),
    check("collection_types_monthly_range_valid", sql`(not ${table.monthlyMode}) or (${table.monthlyNominal} is not null and ${table.startMonth} is not null and ${table.endMonth} is not null and ${table.startMonth} ~ '^\\d{4}-\\d{2}$' and ${table.endMonth} ~ '^\\d{4}-\\d{2}$' and ${table.endMonth} >= ${table.startMonth})`),
    check("collection_types_nama_not_blank", sql`length(btrim(${table.nama})) > 0`),
    check(
      "collection_types_nominal_non_negative",
      sql`${table.nominalStandar} is null or ${table.nominalStandar} between 0 and 9007199254740991`,
    ),
    check(
      "collection_types_deskripsi_not_blank",
      sql`${table.deskripsi} is null or length(btrim(${table.deskripsi})) > 0`,
    ),
    check(
      "collection_types_aturan_not_blank",
      sql`${table.aturanFrekuensi} is null or length(btrim(${table.aturanFrekuensi})) > 0`,
    ),
    check(
      "collection_types_ketentuan_not_blank",
      sql`${table.ketentuanPembayaran} is null or length(btrim(${table.ketentuanPembayaran})) > 0`,
    ),
  ],
);

export type CollectionType = typeof collectionTypes.$inferSelect;
export type NewCollectionType = typeof collectionTypes.$inferInsert;
