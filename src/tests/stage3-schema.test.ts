import { readFileSync } from "node:fs";
import path from "node:path";

import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import {
  auditLogs,
  collectionPaymentBatches,
  collectionPayments,
  collectionSubmissions,
} from "@/db/schema";

describe("skema Stage 3 — pembayaran, pengajuan, dan audit", () => {
  it("mendefinisikan empat tabel baru tanpa menggabungkan audit ke tabel ganda", () => {
    expect(getTableConfig(auditLogs).name).toBe("audit_logs");
    expect(getTableConfig(collectionPaymentBatches).name).toBe(
      "collection_payment_batches",
    );
    expect(getTableConfig(collectionPayments).name).toBe("collection_payments");
    expect(getTableConfig(collectionSubmissions).name).toBe(
      "collection_submissions",
    );
  });

  it("menjaga idempotensi batch per perekam dan kunci unik", () => {
    const batches = getTableConfig(collectionPaymentBatches);
    expect(
      batches.uniqueConstraints.some(
        (item) =>
          item.columns.map((column) => column.name).join(",") ===
          "recorded_by,idempotency_key",
      ),
    ).toBe(true);
    expect(
      batches.foreignKeys.some(
        (key) => key.reference().foreignTable === collectionPayments ||
          key.reference().foreignTable === collectionPaymentBatches,
      ),
    ).toBe(false);
  });

  it("menyimpan pembayaran sebagai catatan terpisah dengan void beralasan dan nominal positif", () => {
    const payments = getTableConfig(collectionPayments);
    const checkNames = payments.checks.map((item) => item.name);
    expect(checkNames).toContain("collection_payments_nominal_positive");
    expect(checkNames).toContain("collection_payments_void_consistent");
    expect(
      payments.columns.some(
        (column) => column.name === "alasan_pembatalan",
      ),
    ).toBe(true);
    expect(payments.columns.some((column) => column.name === "voided_at")).toBe(
      true,
    );
    expect(
      payments.foreignKeys.some(
        (key) => key.reference().foreignTable === collectionPaymentBatches,
      ),
    ).toBe(true);
  });

  it("membatasi satu pengajuan per periode dan melarang pengaju memeriksa dirinya sendiri", () => {
    const submissions = getTableConfig(collectionSubmissions);
    expect(
      submissions.uniqueConstraints.some(
        (item) =>
          item.columns.map((column) => column.name).join(",") ===
          "collection_period_id",
      ),
    ).toBe(true);
    const checkNames = submissions.checks.map((item) => item.name);
    expect(checkNames).toContain("collection_submissions_status_valid");
    expect(checkNames).toContain("collection_submissions_state_consistent");
    expect(checkNames).toContain("collection_submissions_no_self_review");
    expect(checkNames).toContain(
      "collection_submissions_rejection_reason_not_blank",
    );
  });

  it("mewajibkan aktor, aksi, entitas, dan waktu pada audit log", () => {
    const logs = getTableConfig(auditLogs);
    const columns = logs.columns.map((column) => column.name);
    expect(columns).toEqual(
      expect.arrayContaining([
        "actor_id",
        "action",
        "entity_type",
        "entity_id",
        "metadata",
        "reason",
        "created_at",
      ]),
    );
    expect(logs.checks.map((item) => item.name)).toContain(
      "audit_logs_action_not_blank",
    );
  });

  it("migrasi 0002 bersifat additive dan tidak memuat operasi destruktif", () => {
    const sqlPath = path.join(
      process.cwd(),
      "src",
      "db",
      "migrations",
      "0002_tahap3_pembayaran_pengajuan.sql",
    );
    const sql = readFileSync(sqlPath, "utf8");
    for (const table of [
      "audit_logs",
      "collection_payment_batches",
      "collection_payments",
      "collection_submissions",
    ]) {
      expect(sql).toContain(`CREATE TABLE "${table}"`);
    }
    expect(sql).not.toMatch(/\bDROP\s+(TABLE|COLUMN|CONSTRAINT)\b/i);
    expect(sql).not.toMatch(/\bTRUNCATE\b/i);
    expect(sql).not.toMatch(/\bDELETE\s+FROM\b/i);
  });
});
