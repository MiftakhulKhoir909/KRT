import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgTable,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Unit pencatatan KasRT adalah rumah/keluarga. Data yang disimpan sengaja
 * minimum: kode rumah, nama kepala keluarga opsional, status, dan catatan
 * internal singkat.
 */
export const households = pgTable(
  "households",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kode: varchar("kode", { length: 50 }).notNull(),
    namaKepalaKeluarga: varchar("nama_kepala_keluarga", { length: 150 }),
    isActive: boolean("is_active").notNull().default(true),
    catatan: varchar("catatan", { length: 500 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique("households_kode_unique").on(table.kode),
    index("households_is_active_idx").on(table.isActive),
    check("households_kode_not_blank", sql`length(btrim(${table.kode})) > 0`),
    check(
      "households_catatan_not_blank",
      sql`${table.catatan} is null or length(btrim(${table.catatan})) > 0`,
    ),
  ],
);

export type Household = typeof households.$inferSelect;
export type NewHousehold = typeof households.$inferInsert;
