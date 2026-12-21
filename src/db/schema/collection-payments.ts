import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  index,
  pgTable,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { collectionPeriods } from "./collection-periods";
import { householdObligations } from "./household-obligations";
import { users } from "./users";

/**
 * Satu kali aksi "Simpan Semua". Kombinasi perekam + kunci idempotensi unik
 * mencegah batch yang sama tersimpan dua kali oleh klik ganda atau retry.
 */
export const collectionPaymentBatches = pgTable(
  "collection_payment_batches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    collectionPeriodId: uuid("collection_period_id")
      .notNull()
      .references(() => collectionPeriods.id, { onDelete: "restrict" }),
    recordedBy: uuid("recorded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    idempotencyKey: varchar("idempotency_key", { length: 100 }).notNull(),
    payloadHash: varchar("payload_hash", { length: 64 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("collection_payment_batches_actor_key_unique").on(
      table.recordedBy,
      table.idempotencyKey,
    ),
    index("collection_payment_batches_period_idx").on(table.collectionPeriodId),
    index("collection_payment_batches_actor_idx").on(table.recordedBy),
    index("collection_payment_batches_created_at_idx").on(table.createdAt),
    check(
      "collection_payment_batches_idempotency_key_not_blank",
      sql`length(btrim(${table.idempotencyKey})) > 0`,
    ),
    check(
      "collection_payment_batches_payload_hash_not_blank",
      sql`length(btrim(${table.payloadHash})) > 0`,
    ),
  ],
);

/**
 * Catatan pembayaran penuh. Record tidak pernah dihapus permanen; koreksi
 * dilakukan dengan pembatalan (void) beralasan lalu membuat catatan baru.
 */
export const collectionPayments = pgTable(
  "collection_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    obligationId: uuid("obligation_id")
      .notNull()
      .references(() => householdObligations.id, { onDelete: "restrict" }),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => collectionPaymentBatches.id, {
        onDelete: "restrict",
      }),
    recordedBy: uuid("recorded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    nominal: bigint("nominal", { mode: "number" }).notNull(),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedBy: uuid("voided_by").references(() => users.id, {
      onDelete: "restrict",
    }),
    alasanPembatalan: varchar("alasan_pembatalan", { length: 500 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("collection_payments_one_active_per_obligation")
      .on(table.obligationId)
      .where(sql`${table.voidedAt} is null`),
    index("collection_payments_obligation_idx").on(table.obligationId),
    index("collection_payments_batch_idx").on(table.batchId),
    index("collection_payments_recorded_by_idx").on(table.recordedBy),
    index("collection_payments_voided_by_idx").on(table.voidedBy),
    index("collection_payments_created_at_idx").on(table.createdAt),
    check(
      "collection_payments_nominal_positive",
      sql`${table.nominal} between 1 and 9007199254740991`,
    ),
    check(
      "collection_payments_void_consistent",
      sql`(${table.voidedAt} is null and ${table.voidedBy} is null and ${table.alasanPembatalan} is null) or (${table.voidedAt} is not null and ${table.voidedBy} is not null and ${table.alasanPembatalan} is not null and length(btrim(${table.alasanPembatalan})) > 0)`,
    ),
  ],
);

export type CollectionPaymentBatch = typeof collectionPaymentBatches.$inferSelect;
export type NewCollectionPaymentBatch = typeof collectionPaymentBatches.$inferInsert;
export type CollectionPayment = typeof collectionPayments.$inferSelect;
export type NewCollectionPayment = typeof collectionPayments.$inferInsert;
