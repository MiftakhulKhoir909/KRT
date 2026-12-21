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

import { cashTransactions } from "./cash-transactions";
import { users } from "./users";

/**
 * Metadata bukti transaksi yang disimpan di bucket privat Neon Object Storage.
 * Berkas hanya dialirkan melalui endpoint server yang memeriksa izin atau
 * status publik transaksi. Baris bukti tidak dihapus permanen.
 */
export const transactionAttachments = pgTable(
  "transaction_attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => cashTransactions.id, { onDelete: "restrict" }),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    contentType: varchar("content_type", { length: 100 }).notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    storageKey: varchar("storage_key", { length: 500 }).notNull(),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("transaction_attachments_storage_key_unique").on(table.storageKey),
    index("transaction_attachments_transaction_idx").on(table.transactionId),
    index("transaction_attachments_uploaded_by_idx").on(table.uploadedBy),
    check(
      "transaction_attachments_size_valid",
      sql`${table.sizeBytes} between 1 and 5242880`,
    ),
    check(
      "transaction_attachments_content_type_valid",
      sql`${table.contentType} in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')`,
    ),
    check(
      "transaction_attachments_file_name_not_blank",
      sql`length(btrim(${table.fileName})) > 0`,
    ),
    check(
      "transaction_attachments_storage_key_not_blank",
      sql`length(btrim(${table.storageKey})) > 0`,
    ),
  ],
);

export type TransactionAttachment = typeof transactionAttachments.$inferSelect;
export type NewTransactionAttachment =
  typeof transactionAttachments.$inferInsert;
