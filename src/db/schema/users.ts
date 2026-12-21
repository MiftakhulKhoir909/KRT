import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Akun pengguna. Tidak menyimpan NIK, tanggal lahir, nomor telepon,
 * atau alamat detail sesuai batasan privasi KasRT.
 */
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nama: varchar("nama", { length: 120 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    passwordHash: text("password_hash").notNull(),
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
    unique("users_email_unique").on(table.email),
    check("users_nama_not_blank", sql`length(btrim(${table.nama})) > 0`),
    check("users_email_not_blank", sql`length(btrim(${table.email})) > 0`),
    check("users_email_huruf_kecil", sql`${table.email} = lower(${table.email})`),
    check(
      "users_password_hash_not_blank",
      sql`length(btrim(${table.passwordHash})) > 0`,
    ),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
