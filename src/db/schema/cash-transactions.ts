import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

import { collectionSettlements } from "./collection-settlements";
import { users } from "./users";

export const CASH_TRANSACTION_TYPES = ["income", "expense"] as const;
export type CashTransactionType = (typeof CASH_TRANSACTION_TYPES)[number];

export const CASH_TRANSACTION_CATEGORIES = [
  "pungutan_rt",
  "pemasukan_lain",
  "pengeluaran_operasional",
  "pengeluaran_kegiatan_rt",
] as const;
export type CashTransactionCategory =
  (typeof CASH_TRANSACTION_CATEGORIES)[number];

/**
 * Buku kas append-only. Saldo tidak disimpan di tabel mana pun dan selalu
 * diturunkan dari transaksi sah (voided_at is null). Koreksi dilakukan dengan
 * void beralasan lalu transaksi pengganti yang tertaut lewat
 * replaces_transaction_id; tidak ada penghapusan permanen.
 */
export const cashTransactions = pgTable(
  "cash_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: varchar("type", { length: 10 }).notNull(),
    category: varchar("category", { length: 40 }).notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    transactionDate: date("transaction_date").notNull(),
    description: varchar("description", { length: 500 }).notNull(),
    settlementId: uuid("settlement_id").references(
      () => collectionSettlements.id,
      { onDelete: "restrict" },
    ),
    replacesTransactionId: uuid("replaces_transaction_id").references(
      (): AnyPgColumn => cashTransactions.id,
      { onDelete: "restrict" },
    ),
    isPublic: boolean("is_public").notNull().default(false),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedBy: uuid("voided_by").references(() => users.id, {
      onDelete: "restrict",
    }),
    voidReason: varchar("void_reason", { length: 500 }),
  },
  (table) => [
    // Maksimal satu pemasukan sah per settlement, termasuk setelah koreksi.
    uniqueIndex("cash_transactions_active_settlement_unique")
      .on(table.settlementId)
      .where(
        sql`${table.settlementId} is not null and ${table.voidedAt} is null`,
      ),
    // Satu transaksi lama hanya dapat digantikan satu kali.
    uniqueIndex("cash_transactions_replaces_unique")
      .on(table.replacesTransactionId)
      .where(sql`${table.replacesTransactionId} is not null`),
    index("cash_transactions_type_date_idx").on(
      table.type,
      table.transactionDate,
    ),
    index("cash_transactions_date_idx").on(table.transactionDate),
    index("cash_transactions_category_idx").on(table.category),
    index("cash_transactions_settlement_idx").on(table.settlementId),
    index("cash_transactions_replaces_idx").on(table.replacesTransactionId),
    index("cash_transactions_created_by_idx").on(table.createdBy),
    index("cash_transactions_voided_by_idx").on(table.voidedBy),
    index("cash_transactions_public_date_idx")
      .on(table.isPublic, table.transactionDate)
      .where(sql`${table.isPublic} = true and ${table.voidedAt} is null`),
    check(
      "cash_transactions_type_valid",
      sql`${table.type} in ('income', 'expense')`,
    ),
    check(
      "cash_transactions_category_valid",
      sql`${table.category} in ('pungutan_rt', 'pemasukan_lain', 'pengeluaran_operasional', 'pengeluaran_kegiatan_rt')`,
    ),
    check(
      "cash_transactions_category_type_consistent",
      sql`(${table.type} = 'income' and ${table.category} in ('pungutan_rt', 'pemasukan_lain')) or (${table.type} = 'expense' and ${table.category} in ('pengeluaran_operasional', 'pengeluaran_kegiatan_rt'))`,
    ),
    check(
      "cash_transactions_settlement_link_consistent",
      sql`(${table.category} = 'pungutan_rt' and ${table.settlementId} is not null) or (${table.category} <> 'pungutan_rt' and ${table.settlementId} is null)`,
    ),
    check(
      "cash_transactions_amount_positive",
      sql`${table.amount} between 1 and 9007199254740991`,
    ),
    check(
      "cash_transactions_description_not_blank",
      sql`length(btrim(${table.description})) > 0`,
    ),
    check(
      "cash_transactions_no_self_replace",
      sql`${table.replacesTransactionId} is null or ${table.replacesTransactionId} <> ${table.id}`,
    ),
    check(
      "cash_transactions_void_consistent",
      sql`(${table.voidedAt} is null and ${table.voidedBy} is null and ${table.voidReason} is null) or (${table.voidedAt} is not null and ${table.voidedBy} is not null and ${table.voidReason} is not null and length(btrim(${table.voidReason})) > 0)`,
    ),
  ],
);

export type CashTransaction = typeof cashTransactions.$inferSelect;
export type NewCashTransaction = typeof cashTransactions.$inferInsert;
