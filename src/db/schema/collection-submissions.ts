import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { collectionPeriods } from "./collection-periods";
import { users } from "./users";

export const COLLECTION_SUBMISSION_STATUSES = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "settled",
] as const;

/**
 * Satu pengajuan gabungan per periode. Transisi status memakai record yang
 * sama; riwayat lengkapnya disimpan di audit_logs. Database menolak pengaju
 * dan pemeriksa yang sama.
 */
export const collectionSubmissions = pgTable(
  "collection_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    collectionPeriodId: uuid("collection_period_id")
      .notNull()
      .references(() => collectionPeriods.id, { onDelete: "restrict" }),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    submittedBy: uuid("submitted_by").references(() => users.id, {
      onDelete: "restrict",
    }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    reviewedBy: uuid("reviewed_by").references(() => users.id, {
      onDelete: "restrict",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectionReason: varchar("rejection_reason", { length: 500 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique("collection_submissions_period_unique").on(
      table.collectionPeriodId,
    ),
    index("collection_submissions_status_idx").on(table.status),
    index("collection_submissions_submitted_by_idx").on(table.submittedBy),
    index("collection_submissions_reviewed_by_idx").on(table.reviewedBy),
    index("collection_submissions_created_at_idx").on(table.createdAt),
    check(
      "collection_submissions_status_valid",
      sql`${table.status} in ('draft', 'submitted', 'approved', 'rejected', 'settled')`,
    ),
    check(
      "collection_submissions_state_consistent",
      sql`(${table.status} = 'draft' and ${table.submittedBy} is null and ${table.submittedAt} is null and ${table.reviewedBy} is null and ${table.reviewedAt} is null and ${table.rejectionReason} is null) or (${table.status} = 'submitted' and ${table.submittedBy} is not null and ${table.submittedAt} is not null and ${table.reviewedBy} is null and ${table.reviewedAt} is null and ${table.rejectionReason} is null) or (${table.status} in ('approved', 'settled') and ${table.submittedBy} is not null and ${table.submittedAt} is not null and ${table.reviewedBy} is not null and ${table.reviewedAt} is not null and ${table.rejectionReason} is null) or (${table.status} = 'rejected' and ${table.submittedBy} is not null and ${table.submittedAt} is not null and ${table.reviewedBy} is not null and ${table.reviewedAt} is not null and ${table.rejectionReason} is not null and length(btrim(${table.rejectionReason})) > 0)`,
    ),
    check(
      "collection_submissions_no_self_review",
      sql`${table.reviewedBy} is null or ${table.submittedBy} is null or ${table.reviewedBy} <> ${table.submittedBy}`,
    ),
    check(
      "collection_submissions_rejection_reason_not_blank",
      sql`${table.rejectionReason} is null or length(btrim(${table.rejectionReason})) > 0`,
    ),
  ],
);

export type CollectionSubmission = typeof collectionSubmissions.$inferSelect;
export type NewCollectionSubmission = typeof collectionSubmissions.$inferInsert;
export type CollectionSubmissionStatus =
  (typeof COLLECTION_SUBMISSION_STATUSES)[number];
