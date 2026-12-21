import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";

const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ getDb: mocks.getDb }));

import {
  getPublicFinanceSummary,
  getPublicMonthlyTotals,
  getPublicTransactions,
} from "@/features/finance/public-queries";

interface SelectCapture {
  fields: Record<string, unknown>;
  where?: unknown;
}

function createFakeDb(queue: unknown[]) {
  const captures: SelectCapture[] = [];
  const db = {
    select(fields: Record<string, unknown>) {
      const capture: SelectCapture = { fields };
      captures.push(capture);
      const result = queue.shift() ?? [];
      const chain = {
        from: () => chain,
        where: (where: unknown) => {
          capture.where = where;
          return chain;
        },
        groupBy: () => chain,
        orderBy: () => chain,
        limit: () => chain,
        then: (
          resolve: (value: unknown) => unknown,
          reject?: (reason: unknown) => unknown,
        ) => Promise.resolve(result).then(resolve, reject),
      };
      return chain;
    },
  };
  return { db, captures };
}

function whereSql(where: unknown) {
  return new PgDialect().sqlToQuery(where as never);
}

describe("query publik allowlist", () => {
  beforeEach(() => {
    mocks.getDb.mockReset();
  });

  it("ringkasan publik hanya menjumlah transaksi sah yang belum dibatalkan", async () => {
    const { db, captures } = createFakeDb([
      [{ totalIncome: "150000", totalExpense: "50000" }],
    ]);
    mocks.getDb.mockReturnValue(db);

    const summary = await getPublicFinanceSummary();
    expect(summary).toEqual({
      totalIncome: 150_000,
      totalExpense: 50_000,
      balance: 100_000,
    });
    const query = whereSql(captures[0]?.where);
    expect(query.sql).toContain('"voided_at" is null');
    expect(Object.keys(captures[0]?.fields ?? {}).sort()).toEqual([
      "totalExpense",
      "totalIncome",
    ]);
  });

  it("transaksi publik hanya memilih kolom allowlist dan memfilter is_public serta void", async () => {
    const { db, captures } = createFakeDb([
      [
        {
          id: "tx-1",
          transactionDate: "2026-12-01",
          type: "income",
          category: "pemasukan_lain",
          amount: 25_000,
          description: "Iuran kebersihan",
        },
      ],
      [],
    ]);
    mocks.getDb.mockReturnValue(db);

    const rows = await getPublicTransactions();
    expect(rows).toEqual([
      {
        key: "0-2026-12-01",
        transactionDate: "2026-12-01",
        type: "income",
        category: "pemasukan_lain",
        amount: 25_000,
        description: "Iuran kebersihan",
        proofAttachmentId: null,
      },
    ]);

    const first = captures[0]!;
    expect(Object.keys(first.fields).sort()).toEqual([
      "amount",
      "category",
      "description",
      "id",
      "transactionDate",
      "type",
    ]);
    const query = whereSql(first.where);
    expect(query.sql).toContain('"is_public" = $1');
    expect(query.sql).toContain('"voided_at" is null');
    expect(query.params).toEqual([true]);
    // Data internal seperti nama pembuat/rumah tidak pernah dipilih.
    const keys = Object.keys(first.fields).join(",");
    expect(keys).not.toMatch(/household|kode|createdBy|user|voidReason/i);
  });

  it("ringkasan bulanan hanya memakai transaksi sah pada rentang tahun", async () => {
    const { db, captures } = createFakeDb([[]]);
    mocks.getDb.mockReturnValue(db);

    const monthly = await getPublicMonthlyTotals(2026);
    expect(monthly).toHaveLength(12);
    const query = whereSql(captures[0]?.where);
    expect(query.sql).toContain('"voided_at" is null');
    expect(query.params).toEqual(["2026-01-01", "2026-12-31"]);
  });
});
