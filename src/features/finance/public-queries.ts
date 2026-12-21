import "server-only";

import { and, asc, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { cashTransactions, transactionAttachments } from "@/db/schema";

import { deriveCashBalance, type CashBalanceTotals } from "./logic";

const PUBLIC_TRANSACTION_LIMIT = 100;

export interface PublicTransaction {
  key: string;
  transactionDate: string;
  type: string;
  category: string;
  amount: number;
  description: string;
  proofAttachmentId: string | null;
}

export interface PublicMonthlyTotal {
  month: string;
  label: string;
  income: number;
  expense: number;
}

function monthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat("id-ID", {
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(Date.UTC(year, month - 1, 15)));
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Ringkasan agregat publik: hanya total sah keseluruhan tanpa rincian rumah,
 * nama, atau catatan internal.
 */
export async function getPublicFinanceSummary(): Promise<CashBalanceTotals> {
  const [row] = await getDb()
    .select({
      totalIncome: sql<string>`coalesce(sum(case when ${cashTransactions.type} = 'income' then ${cashTransactions.amount} else 0 end), 0)::text`,
      totalExpense: sql<string>`coalesce(sum(case when ${cashTransactions.type} = 'expense' then ${cashTransactions.amount} else 0 end), 0)::text`,
    })
    .from(cashTransactions)
    .where(isNull(cashTransactions.voidedAt));

  return deriveCashBalance({
    totalIncome: Number(row?.totalIncome ?? "0"),
    totalExpense: Number(row?.totalExpense ?? "0"),
  });
}

/**
 * Hanya mengambil kolom yang boleh tampil publik dari transaksi yang secara
 * eksplisit ditandai publik dan belum dibatalkan. Nama pembuat, tautan
 * penyelesaian, dan data internal lain tidak pernah dipilih.
 */
export async function getPublicTransactions(): Promise<PublicTransaction[]> {
  const rows = await getDb()
    .select({
      id: cashTransactions.id,
      transactionDate: cashTransactions.transactionDate,
      type: cashTransactions.type,
      category: cashTransactions.category,
      amount: cashTransactions.amount,
      description: cashTransactions.description,
    })
    .from(cashTransactions)
    .where(
      and(
        eq(cashTransactions.isPublic, true),
        isNull(cashTransactions.voidedAt),
      ),
    )
    .orderBy(
      desc(cashTransactions.transactionDate),
      desc(cashTransactions.createdAt),
    )
    .limit(PUBLIC_TRANSACTION_LIMIT);

  if (rows.length === 0) return [];

  const attachments = await getDb()
    .select({
      id: transactionAttachments.id,
      transactionId: transactionAttachments.transactionId,
    })
    .from(transactionAttachments)
    .where(
      inArray(
        transactionAttachments.transactionId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(transactionAttachments.createdAt));

  const proofByTransaction = new Map<string, string>();
  for (const attachment of attachments) {
    if (!proofByTransaction.has(attachment.transactionId)) {
      proofByTransaction.set(attachment.transactionId, attachment.id);
    }
  }

  return rows.map((row, index) => ({
    key: `${index}-${row.transactionDate}`,
    transactionDate: row.transactionDate,
    type: row.type,
    category: row.category,
    amount: row.amount,
    description: row.description,
    proofAttachmentId: proofByTransaction.get(row.id) ?? null,
  }));
}

/** Ringkasan bulanan agregat dari transaksi sah untuk grafik publik. */
export async function getPublicMonthlyTotals(
  year: number,
): Promise<PublicMonthlyTotal[]> {
  const monthExpr = sql<string>`to_char(${cashTransactions.transactionDate}, 'YYYY-MM')`;
  const rows = await getDb()
    .select({
      month: monthExpr,
      income: sql<string>`coalesce(sum(case when ${cashTransactions.type} = 'income' then ${cashTransactions.amount} else 0 end), 0)::text`,
      expense: sql<string>`coalesce(sum(case when ${cashTransactions.type} = 'expense' then ${cashTransactions.amount} else 0 end), 0)::text`,
    })
    .from(cashTransactions)
    .where(
      and(
        isNull(cashTransactions.voidedAt),
        gte(cashTransactions.transactionDate, `${year}-01-01`),
        lte(cashTransactions.transactionDate, `${year}-12-31`),
      ),
    )
    .groupBy(monthExpr)
    .orderBy(asc(monthExpr));

  const byMonth = new Map(rows.map((row) => [row.month, row]));
  return Array.from({ length: 12 }, (_, index) => {
    const monthNumber = index + 1;
    const key = `${year}-${pad2(monthNumber)}`;
    const row = byMonth.get(key);
    return {
      month: key,
      label: monthLabel(year, monthNumber),
      income: Number(row?.income ?? "0"),
      expense: Number(row?.expense ?? "0"),
    };
  });
}
