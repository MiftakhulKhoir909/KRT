import { sql } from "drizzle-orm";
import { check, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";

export const applicationSettings = pgTable("application_settings", {
  key: varchar("key", { length: 100 }).primaryKey(),
  value: varchar("value", { length: 500 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  check("application_settings_key_not_blank", sql`length(btrim(${table.key})) > 0`),
  check("application_settings_value_not_blank", sql`length(btrim(${table.value})) > 0`),
]);
