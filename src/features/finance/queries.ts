import "server-only";

import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  isNotNull,
  isNull,
  lte,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { getDb } from "@/db";
import {
  CASH_TRANSACTION_CATEGORIES,
  cashTransactions,
  collectionPeriods,
  collectionSettlements,
  transactionAttachments,
  users,
} from "@/db/schema";
import { requireServerPermission } from "@/server/authorization";

import {
  cashCategoryLabel,
  deriveCashBalance,
  isCashCategory,
  isCashType,
  type CashBalanceTotals,
  type CashType,
} from "./logic";

const UUID_PATTERN =
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PAGE_SIZE = 25;

const creator = alias(users, "transaction_creator");
const voider = alias(users, "transaction_voider");
const uploader = alias(users, "attachment_uploader");
const settler = alias(users, "settlement_settler");

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function monthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat("id-ID", {
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(Date.UTC(year, month - 1, 15)));
}

export interface MonthlyCashTotal {
  month: string;
  label: string;
  income: number;
  expense: number;
}

async function fetchMonthlyTotals(year: number): Promise<MonthlyCashTotal[]> {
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

export async function getCashBalance(): Promise<CashBalanceTotals> {
  await requireServerPermission("finance:view");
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

export async function listFinanceTransactions(options: {
  type?: string;
  category?: string;
  status?: string;
  from?: string;
  to?: string;
  page?: number;
}) {
  await requireServerPermission("finance:view");
  const page =
    Number.isSafeInteger(options.page) && (options.page ?? 0) > 0
      ? options.page!
      : 1;
  const filters = [];

  if (isCashType(options.type)) {
    filters.push(eq(cashTransactions.type, options.type));
  }
  if (isCashCategory(options.category)) {
    filters.push(eq(cashTransactions.category, options.category));
  }

  const status = options.status ?? "valid";
  if (status === "voided") {
    filters.push(isNotNull(cashTransactions.voidedAt));
  } else if (status !== "all") {
    filters.push(isNull(cashTransactions.voidedAt));
  }

  if (options.from && DATE_PATTERN.test(options.from)) {
    filters.push(gte(cashTransactions.transactionDate, options.from));
  }
  if (options.to && DATE_PATTERN.test(options.to)) {
    filters.push(lte(cashTransactions.transactionDate, options.to));
  }

  const where = filters.length > 0 ? and(...filters) : undefined;

  const [rows, totalRows] = await Promise.all([
    getDb()
      .select({
        id: cashTransactions.id,
        type: cashTransactions.type,
        category: cashTransactions.category,
        amount: cashTransactions.amount,
        transactionDate: cashTransactions.transactionDate,
        description: cashTransactions.description,
        isPublic: cashTransactions.isPublic,
        createdAt: cashTransactions.createdAt,
        voidedAt: cashTransactions.voidedAt,
        voidReason: cashTransactions.voidReason,
        createdByNama: creator.nama,
        voidedByNama: voider.nama,
      })
      .from(cashTransactions)
      .innerJoin(creator, eq(cashTransactions.createdBy, creator.id))
      .leftJoin(voider, eq(cashTransactions.voidedBy, voider.id))
      .where(where)
      .orderBy(
        desc(cashTransactions.transactionDate),
        desc(cashTransactions.createdAt),
      )
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    getDb()
      .select({ total: count() })
      .from(cashTransactions)
      .where(where),
  ]);

  const total = totalRows[0]?.total ?? 0;
  return {
    rows,
    page,
    pageSize: PAGE_SIZE,
    total,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function listMonthlyCashTotals(
  year: number,
): Promise<MonthlyCashTotal[]> {
  await requireServerPermission("finance:view");
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new Error("Tahun laporan tidak valid.");
  }
  return fetchMonthlyTotals(year);
}

function monthEndDate(year: number, month: number): string {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad2(month)}-${pad2(lastDay)}`;
}

export async function getFinanceReport(input: {
  year: number;
  month?: number | null;
}) {
  await requireServerPermission("finance:view");
  const { year } = input;
  const month = input.month ?? null;
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new Error("Tahun laporan tidak valid.");
  }
  if (month !== null && (!Number.isInteger(month) || month < 1 || month > 12)) {
    throw new Error("Bulan laporan tidak valid.");
  }

  const startDate =
    month === null ? `${year}-01-01` : `${year}-${pad2(month)}-01`;
  const endDate = month === null ? `${year}-12-31` : monthEndDate(year, month);

  const [totalsRow, breakdownRows, monthly] = await Promise.all([
    getDb()
      .select({
        totalIncome: sql<string>`coalesce(sum(case when ${cashTransactions.type} = 'income' then ${cashTransactions.amount} else 0 end), 0)::text`,
        totalExpense: sql<string>`coalesce(sum(case when ${cashTransactions.type} = 'expense' then ${cashTransactions.amount} else 0 end), 0)::text`,
      })
      .from(cashTransactions)
      .where(
        and(
          isNull(cashTransactions.voidedAt),
          gte(cashTransactions.transactionDate, startDate),
          lte(cashTransactions.transactionDate, endDate),
        ),
      ),
    getDb()
      .select({
        category: cashTransactions.category,
        type: cashTransactions.type,
        total: sql<string>`sum(${cashTransactions.amount})::text`,
      })
      .from(cashTransactions)
      .where(
        and(
          isNull(cashTransactions.voidedAt),
          gte(cashTransactions.transactionDate, startDate),
          lte(cashTransactions.transactionDate, endDate),
        ),
      )
      .groupBy(cashTransactions.category, cashTransactions.type),
    fetchMonthlyTotals(year),
  ]);

  const breakdownMap = new Map(
    breakdownRows.map((row) => [row.category, Number(row.total)]),
  );
  const breakdown = CASH_TRANSACTION_CATEGORIES.map((category) => ({
    category,
    label: cashCategoryLabel(category),
    type:
      category === "pungutan_rt" || category === "pemasukan_lain"
        ? ("income" as CashType)
        : ("expense" as CashType),
    total: breakdownMap.get(category) ?? 0,
  }));

  return {
    year,
    month,
    startDate,
    endDate,
    totals: deriveCashBalance({
      totalIncome: Number(totalsRow?.[0]?.totalIncome ?? "0"),
      totalExpense: Number(totalsRow?.[0]?.totalExpense ?? "0"),
    }),
    breakdown,
    monthly,
  };
}

export async function getCashTransactionDetail(id: string) {
  await requireServerPermission("finance:view");
  if (!UUID_PATTERN.test(id)) return null;

  const [transaction] = await getDb()
    .select({
      id: cashTransactions.id,
      type: cashTransactions.type,
      category: cashTransactions.category,
      amount: cashTransactions.amount,
      transactionDate: cashTransactions.transactionDate,
      description: cashTransactions.description,
      settlementId: cashTransactions.settlementId,
      replacesTransactionId: cashTransactions.replacesTransactionId,
      isPublic: cashTransactions.isPublic,
      createdBy: cashTransactions.createdBy,
      createdAt: cashTransactions.createdAt,
      voidedAt: cashTransactions.voidedAt,
      voidReason: cashTransactions.voidReason,
      createdByNama: creator.nama,
      voidedByNama: voider.nama,
      settlementSubmissionId: collectionSettlements.submissionId,
      settlementAmount: collectionSettlements.amount,
      settlementSettledAt: collectionSettlements.settledAt,
      settlementSettledByNama: settler.nama,
      settlementPeriodNama: collectionPeriods.nama,
    })
    .from(cashTransactions)
    .innerJoin(creator, eq(cashTransactions.createdBy, creator.id))
    .leftJoin(voider, eq(cashTransactions.voidedBy, voider.id))
    .leftJoin(
      collectionSettlements,
      eq(cashTransactions.settlementId, collectionSettlements.id),
    )
    .leftJoin(
      collectionPeriods,
      eq(collectionSettlements.collectionPeriodId, collectionPeriods.id),
    )
    .leftJoin(settler, eq(collectionSettlements.settledBy, settler.id))
    .where(eq(cashTransactions.id, id))
    .limit(1);

  if (!transaction) return null;

  const [attachments, replacedRows, replacementRows] = await Promise.all([
    getDb()
      .select({
        id: transactionAttachments.id,
        fileName: transactionAttachments.fileName,
        contentType: transactionAttachments.contentType,
        sizeBytes: transactionAttachments.sizeBytes,
        createdAt: transactionAttachments.createdAt,
        uploadedByNama: uploader.nama,
      })
      .from(transactionAttachments)
      .innerJoin(uploader, eq(transactionAttachments.uploadedBy, uploader.id))
      .where(eq(transactionAttachments.transactionId, transaction.id))
      .orderBy(desc(transactionAttachments.createdAt)),
    transaction.replacesTransactionId
      ? getDb()
          .select({
            id: cashTransactions.id,
            transactionDate: cashTransactions.transactionDate,
            amount: cashTransactions.amount,
            description: cashTransactions.description,
          })
          .from(cashTransactions)
          .where(eq(cashTransactions.id, transaction.replacesTransactionId))
          .limit(1)
      : Promise.resolve([]),
    getDb()
      .select({
        id: cashTransactions.id,
        transactionDate: cashTransactions.transactionDate,
        amount: cashTransactions.amount,
        description: cashTransactions.description,
        voidedAt: cashTransactions.voidedAt,
      })
      .from(cashTransactions)
      .where(eq(cashTransactions.replacesTransactionId, transaction.id))
      .limit(1),
  ]);

  return {
    transaction,
    attachments,
    replaced: replacedRows[0] ?? null,
    replacement: replacementRows[0] ?? null,
  };
}

export { PAGE_SIZE as FINANCE_PAGE_SIZE };
