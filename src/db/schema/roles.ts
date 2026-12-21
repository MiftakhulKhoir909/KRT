import { sql } from "drizzle-orm";
import {
  check,
  pgTable,
  text,
  timestamp,
  varchar,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Daftar peran yang dikenal aplikasi. Kode dibatasi oleh constraint agar
 * peran tidak bisa ditambahkan sembarangan lewat jalur data mentah.
 */
export const roles = pgTable(
  "roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kode: varchar("kode", { length: 50 }).notNull().unique(),
    nama: varchar("nama", { length: 100 }).notNull(),
    deskripsi: text("deskripsi"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("roles_kode_not_blank", sql`length(btrim(${table.kode})) > 0`),
    check(
      "roles_kode_terdaftar",
      sql`${table.kode} in ('SUPER_ADMIN', 'KETUA_RT', 'BENDAHARA', 'PETUGAS_PUNGUTAN')`,
    ),
  ],
);

export type Role = typeof roles.$inferSelect;
export type NewRole = typeof roles.$inferInsert;
