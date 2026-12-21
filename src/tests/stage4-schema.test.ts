import { readFileSync } from "node:fs";
import path from "node:path";

import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import {
  cashTransactions,
  collectionAssignments,
  collectionSettlements,
  transactionAttachments,
} from "@/db/schema";
import { hasPermission, requirePermission } from "@/features/auth/roles";

function readProjectFile(...segments: string[]) {
  return readFileSync(path.join(process.cwd(), ...segments), "utf8");
}

describe("skema Tahap 4 — buku kas, penyelesaian, dan bukti", () => {
  it("mendefinisikan tabel penyelesaian, transaksi kas, dan bukti transaksi", () => {
    expect(getTableConfig(collectionSettlements).name).toBe("collection_settlements");
    expect(getTableConfig(cashTransactions).name).toBe("cash_transactions");
    expect(getTableConfig(transactionAttachments).name).toBe("transaction_attachments");
  });

  it("menyelesaikan paling banyak sekali per pengajuan dengan nominal positif", () => {
    const config = getTableConfig(collectionSettlements);
    expect(
      config.uniqueConstraints.some(
        (item) => item.columns.map((column) => column.name).join(",") === "submission_id",
      ),
    ).toBe(true);
    expect(config.checks.map((item) => item.name)).toContain(
      "collection_settlements_amount_positive",
    );
    expect(
      config.foreignKeys.some((key) => key.reference().foreignTable === cashTransactions),
    ).toBe(false);
  });

  it("menjaga integritas transaksi kas: tipe, kategori, nominal, void, dan tautan", () => {
    const config = getTableConfig(cashTransactions);
    const columnNames = config.columns.map((column) => column.name);
    expect(columnNames).toEqual(
      expect.arrayContaining([
        "type",
        "category",
        "amount",
        "transaction_date",
        "description",
        "settlement_id",
        "replaces_transaction_id",
        "is_public",
        "created_by",
        "voided_at",
        "voided_by",
        "void_reason",
      ]),
    );
    expect(config.checks.map((item) => item.name)).toEqual(
      expect.arrayContaining([
        "cash_transactions_type_valid",
        "cash_transactions_category_valid",
        "cash_transactions_category_type_consistent",
        "cash_transactions_settlement_link_consistent",
        "cash_transactions_amount_positive",
        "cash_transactions_description_not_blank",
        "cash_transactions_no_self_replace",
        "cash_transactions_void_consistent",
      ]),
    );
    const indexNames = config.indexes.map((item) => item.config.name);
    expect(indexNames).toEqual(
      expect.arrayContaining([
        "cash_transactions_active_settlement_unique",
        "cash_transactions_replaces_unique",
        "cash_transactions_public_date_idx",
      ]),
    );
    expect(
      config.foreignKeys.some(
        (key) => key.reference().foreignTable === collectionSettlements,
      ),
    ).toBe(true);
    expect(
      config.foreignKeys.some((key) => key.reference().foreignTable === cashTransactions),
    ).toBe(true);
  });

  it("menyimpan metadata bukti dengan tipe dan ukuran yang dibatasi", () => {
    const config = getTableConfig(transactionAttachments);
    const checkNames = config.checks.map((item) => item.name);
    expect(checkNames).toEqual(
      expect.arrayContaining([
        "transaction_attachments_size_valid",
        "transaction_attachments_content_type_valid",
        "transaction_attachments_storage_key_not_blank",
      ]),
    );
    expect(
      config.uniqueConstraints.some(
        (item) => item.columns.map((column) => column.name).join(",") === "storage_key",
      ),
    ).toBe(true);
    expect(
      config.foreignKeys.some((key) => key.reference().foreignTable === cashTransactions),
    ).toBe(true);
  });

  it("membatasi satu petugas aktif per periode lewat indeks unik parsial", () => {
    const config = getTableConfig(collectionAssignments);
    const index = config.indexes.find(
      (item) => item.config.name === "collection_assignments_one_active_per_period_unique",
    );
    expect(index).toBeDefined();
    expect(index?.config.columns.map((column) => (column as { name?: string }).name)).toEqual([
      "collection_period_id",
    ]);
    expect(index?.config.where).toBeDefined();
  });

  it("migrasi 0003 bersifat additive dan tidak memuat operasi destruktif", () => {
    const sql = readProjectFile(
      "src",
      "db",
      "migrations",
      "0003_tahap4_buku_kas.sql",
    );
    for (const table of [
      "collection_settlements",
      "cash_transactions",
      "transaction_attachments",
    ]) {
      expect(sql).toContain(`CREATE TABLE "${table}"`);
    }
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "collection_assignments_one_active_per_period_unique"',
    );
    expect(sql).toContain('CREATE UNIQUE INDEX "cash_transactions_active_settlement_unique"');
    expect(sql).not.toMatch(/\bDROP\s+(TABLE|COLUMN|CONSTRAINT|INDEX)\b/i);
    expect(sql).not.toMatch(/\bTRUNCATE\b/i);
    expect(sql).not.toMatch(/\bDELETE\s+FROM\b/i);
    expect(sql).not.toMatch(/\bALTER\s+TABLE\b[^;]*\bDROP\b/i);

    // Migrasi tahap sebelumnya tetap ada dan tidak diganti.
    for (const file of [
      "0000_fondasi_auth_rumah.sql",
      "0001_tahap2_data_dasar.sql",
      "0002_tahap3_pembayaran_pengajuan.sql",
    ]) {
      expect(() => readProjectFile("src", "db", "migrations", file)).not.toThrow();
    }
  });
});

describe("otorisasi Tahap 4 — pemisahan hak keuangan", () => {
  it("memberikan hak sesuai matriks yang disetujui", () => {
    expect(hasPermission(["SUPER_ADMIN"], "finance:settle")).toBe(true);
    expect(hasPermission(["SUPER_ADMIN"], "finance:manage")).toBe(true);

    expect(hasPermission(["KETUA_RT"], "finance:view")).toBe(true);
    expect(hasPermission(["KETUA_RT"], "finance:settle")).toBe(true);
    expect(hasPermission(["KETUA_RT"], "finance:manage")).toBe(false);

    expect(hasPermission(["BENDAHARA"], "finance:view")).toBe(true);
    expect(hasPermission(["BENDAHARA"], "finance:settle")).toBe(true);
    expect(hasPermission(["BENDAHARA"], "finance:manage")).toBe(true);

    expect(hasPermission(["PETUGAS_PUNGUTAN"], "finance:view")).toBe(false);
    expect(hasPermission(["PETUGAS_PUNGUTAN"], "finance:manage")).toBe(false);
    expect(hasPermission(["PETUGAS_PUNGUTAN"], "finance:settle")).toBe(false);
    expect(hasPermission([], "finance:view")).toBe(false);
  });

  it("menolak default dan melempar error untuk akses tanpa izin", () => {
    expect(() => requirePermission(["PETUGAS_PUNGUTAN"], "finance:view")).toThrow(
      "Akses ditolak.",
    );
    expect(() => requirePermission(["BENDAHARA"], "finance:settle")).not.toThrow();
  });
});

describe("bentuk data publik terpisah dan terbatas", () => {
  it("query publik hanya memilih kolom allowlist dan menyaring publik serta sah", () => {
    const source = readProjectFile(
      "src",
      "features",
      "finance",
      "public-queries.ts",
    );
    expect(source).toContain("eq(cashTransactions.isPublic, true)");
    expect(source).toContain("isNull(cashTransactions.voidedAt)");
    for (const forbidden of [
      "createdBy",
      "settlementId",
      "replacesTransactionId",
      "voidReason",
      "collectionSettlements",
      "householdObligations",
      "users",
      "fileName",
    ]) {
      expect(source).not.toContain(forbidden);
    }
  });

  it("rute bukti memakai pemeriksaan akses publik dan izin finance:view", () => {
    const source = readProjectFile(
      "src",
      "app",
      "api",
      "bukti",
      "[attachmentId]",
      "route.ts",
    );
    expect(source).toContain("canPubliclyAccessAttachment");
    expect(source).toContain('hasPermission(roles, "finance:view")');
    expect(source).toContain("downloadPrivateObject");
    expect(source).not.toMatch(/getSignedUrl|publicUrl|ACL/i);
  });
});
