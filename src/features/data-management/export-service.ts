import "server-only";

import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { getDb } from "@/db";
import {
  CASH_TRANSACTION_CATEGORIES,
  cashTransactions,
  collectionPayments,
  collectionPeriods,
  collectionSettlements,
  collectionSubmissions,
  collectionTypes,
  householdObligations,
  households,
  users,
} from "@/db/schema";
import { writeAuditLog } from "@/features/audit/service";
import { hasPermission, type RoleCode } from "@/features/auth/roles";
import {
  cashCategoryLabel,
  deriveCashBalance,
  isCashCategory,
  type CashType,
} from "@/features/finance/logic";
import {
  derivePaymentStatus,
  deriveRemainingAmount,
  PAYMENT_STATUS_LABELS,
  parseObligationStatus,
} from "@/features/payments/logic";

import {
  getExportDefinition,
  type ExportDefinition,
  type ExportType,
} from "./catalog";
import { getExportColumns } from "./export-columns";
import {
  buildExportFileName,
  filterDateRangeToJakartaInstants,
  periodRangeForYearMonth,
  resolveExportFilters,
  type ExportFilters,
} from "./export-filters";
import {
  buildExportWorkbook,
  type CashBookReportExportData,
  type ExportBreakdownRow,
  type FinanceReportExportData,
} from "./export-workbook";

export type DataExportErrorCode = "JENIS_TIDAK_DIKENAL" | "AKSES_DITOLAK" | "FILTER_TIDAK_VALID";

export class DataExportError extends Error {
  readonly code: DataExportErrorCode;

  constructor(code: DataExportErrorCode, message: string) {
    super(message);
    this.name = "DataExportError";
    this.code = code;
  }
}

export interface DataExportActor {
  userId: string;
  roles: readonly RoleCode[];
  name: string;
}

export interface DataExportResult {
  fileName: string;
  buffer: Buffer;
  rowCount: number;
  jenis: ExportType;
}

const SUBMISSION_STATUS_LABELS: Record<string, string> = {
  draft: "Draf",
  submitted: "Diajukan",
  approved: "Disetujui",
  rejected: "Ditolak",
  settled: "Selesai",
};

const OBLIGATION_STATUS_LABELS: Record<string, string> = {
  included: "Termasuk",
  exempt: "Dikecualikan",
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function shortMonthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat("id-ID", {
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(Date.UTC(year, month - 1, 15)));
}

function buildBreakdown(
  rows: readonly { category: string; type: string; total: string }[],
): ExportBreakdownRow[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    totals.set(row.category, Number(row.total));
  }
  return CASH_TRANSACTION_CATEGORIES.map((category) => {
    const meta = isCashCategory(category)
      ? { label: cashCategoryLabel(category), type: (category === "pungutan_rt" || category === "pemasukan_lain" ? "income" : "expense") as CashType }
      : { label: category, type: "income" as CashType };
    return {
      category,
      label: meta.label,
      type: meta.type,
      total: totals.get(category) ?? 0,
    };
  });
}

async function buildHouseholdRows(
  roles: readonly RoleCode[],
): Promise<{ rows: Record<string, unknown>[] }> {
  const db = getDb();
  const canSeeNotes = hasPermission(roles, "households:manage");
  if (canSeeNotes) {
    const data = await db
      .select({
        kode: households.kode,
        namaKepalaKeluarga: households.namaKepalaKeluarga,
        isActive: households.isActive,
        catatan: households.catatan,
        createdAt: households.createdAt,
        updatedAt: households.updatedAt,
      })
      .from(households)
      .orderBy(asc(households.kode));
    return {
      rows: data.map((row) => ({
        kode: row.kode,
        namaKepalaKeluarga: row.namaKepalaKeluarga ?? "",
        status: row.isActive ? "Aktif" : "Nonaktif",
        catatan: row.catatan ?? "",
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })),
    };
  }

  // Peran tanpa households:manage tidak pernah mengambil kolom catatan internal.
  const data = await db
    .select({
      kode: households.kode,
      namaKepalaKeluarga: households.namaKepalaKeluarga,
      isActive: households.isActive,
      createdAt: households.createdAt,
      updatedAt: households.updatedAt,
    })
    .from(households)
    .orderBy(asc(households.kode));
  return {
    rows: data.map((row) => ({
      kode: row.kode,
      namaKepalaKeluarga: row.namaKepalaKeluarga ?? "",
      status: row.isActive ? "Aktif" : "Nonaktif",
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
  };
}

async function buildMonthlyTypeRows(): Promise<{
  rows: Record<string, unknown>[];
}> {
  const db = getDb();
  const collector = alias(users, "monthly_export_collector");
  const data = await db
    .select({
      nama: collectionTypes.nama,
      monthlyNominal: collectionTypes.monthlyNominal,
      nominalStandar: collectionTypes.nominalStandar,
      startMonth: collectionTypes.startMonth,
      endMonth: collectionTypes.endMonth,
      isActive: collectionTypes.isActive,
      createdAt: collectionTypes.createdAt,
      collectorNama: collector.nama,
      jumlahPeriode: sql<string>`(select count(*) from collection_periods cp where cp.collection_type_id = ${collectionTypes.id})::text`,
    })
    .from(collectionTypes)
    .leftJoin(collector, eq(collectionTypes.defaultCollectorId, collector.id))
    .where(eq(collectionTypes.monthlyMode, true))
    .orderBy(asc(collectionTypes.nama));

  return {
    rows: data.map((row) => ({
      nama: row.nama,
      nominalPerBulan: row.monthlyNominal ?? row.nominalStandar ?? 0,
      bulanMulai: row.startMonth ?? "",
      bulanSelesai: row.endMonth ?? "",
      petugas: row.collectorNama ?? "",
      jumlahPeriode: Number(row.jumlahPeriode ?? "0"),
      status: row.isActive ? "Aktif" : "Nonaktif",
      createdAt: row.createdAt,
    })),
  };
}

async function buildObligationRows(filters: ExportFilters): Promise<{
  rows: Record<string, unknown>[];
}> {
  const db = getDb();
  const conditions = [];
  if (filters.tahun !== null) {
    conditions.push(
      gte(collectionPeriods.tanggalMulai, `${filters.tahun}-01-01`),
      lte(collectionPeriods.tanggalMulai, `${filters.tahun}-12-31`),
    );
  }
  const data = await db
    .select({
      kodeRumah: households.kode,
      namaKepalaKeluarga: households.namaKepalaKeluarga,
      jenisIuran: collectionTypes.nama,
      periode: collectionPeriods.nama,
      tanggalMulai: collectionPeriods.tanggalMulai,
      tanggalSelesai: collectionPeriods.tanggalSelesai,
      statusKewajiban: householdObligations.status,
      nominalKewajiban: householdObligations.nominalKewajiban,
      alasanPengecualian: householdObligations.alasanPengecualian,
      totalDibayar: sql<string>`(select coalesce(sum(${collectionPayments.nominal}), 0) from ${collectionPayments} where ${collectionPayments.obligationId} = ${householdObligations.id} and ${collectionPayments.voidedAt} is null)::text`,
    })
    .from(householdObligations)
    .innerJoin(households, eq(householdObligations.householdId, households.id))
    .innerJoin(
      collectionPeriods,
      eq(householdObligations.collectionPeriodId, collectionPeriods.id),
    )
    .innerJoin(
      collectionTypes,
      eq(collectionPeriods.collectionTypeId, collectionTypes.id),
    )
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(collectionPeriods.tanggalMulai), asc(households.kode));

  return {
    rows: data.map((row) => {
      const obligationStatus = parseObligationStatus(row.statusKewajiban);
      const totalDibayar = Number(row.totalDibayar ?? "0");
      const derivation = {
        status: obligationStatus,
        nominalKewajiban: row.nominalKewajiban,
        totalDibayar,
      };
      return {
        kodeRumah: row.kodeRumah,
        namaKepalaKeluarga: row.namaKepalaKeluarga ?? "",
        jenisIuran: row.jenisIuran,
        periode: row.periode,
        tanggalMulai: row.tanggalMulai,
        tanggalSelesai: row.tanggalSelesai,
        statusKewajiban:
          OBLIGATION_STATUS_LABELS[obligationStatus] ?? obligationStatus,
        nominalKewajiban: row.nominalKewajiban,
        totalDibayar,
        sisa: deriveRemainingAmount(derivation),
        statusPembayaran: PAYMENT_STATUS_LABELS[derivePaymentStatus(derivation)],
        alasanPengecualian: row.alasanPengecualian ?? "",
      };
    }),
  };
}

async function buildPaymentRows(filters: ExportFilters): Promise<{
  rows: Record<string, unknown>[];
}> {
  const db = getDb();
  const recorder = alias(users, "payment_export_recorder");
  const voider = alias(users, "payment_export_voider");
  const conditions = [];
  const range = filterDateRangeToJakartaInstants(filters.dari, filters.sampai);
  if (range.from) conditions.push(gte(collectionPayments.createdAt, range.from));
  if (range.toExclusive) {
    conditions.push(sql`${collectionPayments.createdAt} < ${range.toExclusive}`);
  }

  const data = await db
    .select({
      createdAt: collectionPayments.createdAt,
      jenisIuran: collectionTypes.nama,
      periode: collectionPeriods.nama,
      kodeRumah: households.kode,
      namaKepalaKeluarga: households.namaKepalaKeluarga,
      nominal: collectionPayments.nominal,
      voidedAt: collectionPayments.voidedAt,
      alasanPembatalan: collectionPayments.alasanPembatalan,
      dicatatOleh: recorder.nama,
      dibatalkanOleh: voider.nama,
    })
    .from(collectionPayments)
    .innerJoin(
      householdObligations,
      eq(collectionPayments.obligationId, householdObligations.id),
    )
    .innerJoin(households, eq(householdObligations.householdId, households.id))
    .innerJoin(
      collectionPeriods,
      eq(householdObligations.collectionPeriodId, collectionPeriods.id),
    )
    .innerJoin(
      collectionTypes,
      eq(collectionPeriods.collectionTypeId, collectionTypes.id),
    )
    .innerJoin(recorder, eq(collectionPayments.recordedBy, recorder.id))
    .leftJoin(voider, eq(collectionPayments.voidedBy, voider.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(collectionPayments.createdAt));

  return {
    rows: data.map((row) => ({
      tanggalBayar: row.createdAt,
      jenisIuran: row.jenisIuran,
      periode: row.periode,
      kodeRumah: row.kodeRumah,
      namaKepalaKeluarga: row.namaKepalaKeluarga ?? "",
      nominal: row.nominal,
      status: row.voidedAt ? "Dibatalkan" : "Sah",
      dicatatOleh: row.dicatatOleh,
      dibatalkanOleh: row.dibatalkanOleh ?? "",
      tanggalPembatalan: row.voidedAt,
      alasanPembatalan: row.alasanPembatalan ?? "",
    })),
  };
}

async function buildSubmissionRows(filters: ExportFilters): Promise<{
  rows: Record<string, unknown>[];
}> {
  const db = getDb();
  const submitter = alias(users, "submission_export_submitter");
  const reviewer = alias(users, "submission_export_reviewer");
  const settler = alias(users, "submission_export_settler");
  const conditions = [];
  if (filters.dari) {
    conditions.push(gte(collectionPeriods.tanggalMulai, filters.dari));
  }
  if (filters.sampai) {
    conditions.push(lte(collectionPeriods.tanggalMulai, filters.sampai));
  }

  const data = await db
    .select({
      jenisIuran: collectionTypes.nama,
      periode: collectionPeriods.nama,
      tanggalMulai: collectionPeriods.tanggalMulai,
      tanggalSelesai: collectionPeriods.tanggalSelesai,
      status: collectionSubmissions.status,
      diajukanOleh: submitter.nama,
      tanggalDiajukan: collectionSubmissions.submittedAt,
      diperiksaOleh: reviewer.nama,
      tanggalDiperiksa: collectionSubmissions.reviewedAt,
      alasanPenolakan: collectionSubmissions.rejectionReason,
      nominalPenyelesaian: collectionSettlements.amount,
      tanggalPenyelesaian: collectionSettlements.settledAt,
      diselesaikanOleh: settler.nama,
    })
    .from(collectionSubmissions)
    .innerJoin(
      collectionPeriods,
      eq(collectionSubmissions.collectionPeriodId, collectionPeriods.id),
    )
    .innerJoin(
      collectionTypes,
      eq(collectionPeriods.collectionTypeId, collectionTypes.id),
    )
    .leftJoin(submitter, eq(collectionSubmissions.submittedBy, submitter.id))
    .leftJoin(reviewer, eq(collectionSubmissions.reviewedBy, reviewer.id))
    .leftJoin(
      collectionSettlements,
      eq(collectionSettlements.submissionId, collectionSubmissions.id),
    )
    .leftJoin(settler, eq(collectionSettlements.settledBy, settler.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(collectionPeriods.tanggalMulai), asc(collectionTypes.nama));

  return {
    rows: data.map((row) => ({
      jenisIuran: row.jenisIuran,
      periode: row.periode,
      tanggalMulai: row.tanggalMulai,
      tanggalSelesai: row.tanggalSelesai,
      status: SUBMISSION_STATUS_LABELS[row.status] ?? row.status,
      diajukanOleh: row.diajukanOleh ?? "",
      tanggalDiajukan: row.tanggalDiajukan,
      diperiksaOleh: row.diperiksaOleh ?? "",
      tanggalDiperiksa: row.tanggalDiperiksa,
      alasanPenolakan: row.alasanPenolakan ?? "",
      tanggalPenyelesaian: row.tanggalPenyelesaian,
      diselesaikanOleh: row.diselesaikanOleh ?? "",
      nominalPenyelesaian: row.nominalPenyelesaian ?? null,
    })),
  };
}

async function buildFinanceReportRows(filters: ExportFilters): Promise<{
  rows: Record<string, unknown>[];
  financeReport: FinanceReportExportData;
}> {
  const db = getDb();
  const year = filters.tahun ?? Number(new Date().toISOString().slice(0, 4));
  const range = periodRangeForYearMonth({ tahun: year, bulan: filters.bulan });

  const [data, breakdownData] = await Promise.all([
    db
      .select({
        tanggal: cashTransactions.transactionDate,
        jenis: cashTransactions.type,
        kategori: cashTransactions.category,
        keterangan: cashTransactions.description,
        nominal: cashTransactions.amount,
        isPublic: cashTransactions.isPublic,
      })
      .from(cashTransactions)
      .where(
        and(
          isNull(cashTransactions.voidedAt),
          gte(cashTransactions.transactionDate, range.startDate),
          lte(cashTransactions.transactionDate, range.endDate),
        ),
      )
      .orderBy(
        asc(cashTransactions.transactionDate),
        asc(cashTransactions.createdAt),
      ),
    db
      .select({
        category: cashTransactions.category,
        type: cashTransactions.type,
        total: sql<string>`sum(${cashTransactions.amount})::text`,
      })
      .from(cashTransactions)
      .where(
        and(
          isNull(cashTransactions.voidedAt),
          gte(cashTransactions.transactionDate, range.startDate),
          lte(cashTransactions.transactionDate, range.endDate),
        ),
      )
      .groupBy(cashTransactions.category, cashTransactions.type),
  ]);

  const breakdown = buildBreakdown(breakdownData);
  let totalIncome = 0;
  let totalExpense = 0;
  for (const item of breakdown) {
    if (item.type === "income") totalIncome += item.total;
    else totalExpense += item.total;
  }
  const totals = deriveCashBalance({ totalIncome, totalExpense });

  return {
    rows: data.map((row) => ({
      tanggal: row.tanggal,
      jenis: row.jenis === "income" ? "Pemasukan" : "Pengeluaran",
      kategori: cashCategoryLabel(row.kategori),
      keterangan: row.keterangan,
      nominal: row.nominal,
      statusPublikasi: row.isPublic ? "Publik" : "Internal",
    })),
    financeReport: {
      periodLabel: range.label,
      totalIncome: totals.totalIncome,
      totalExpense: totals.totalExpense,
      balance: totals.balance,
      breakdown,
    },
  };
}

async function buildCashBookData(filters: ExportFilters): Promise<{
  rows: Record<string, unknown>[];
  cashBook: CashBookReportExportData;
}> {
  const db = getDb();
  const year = filters.tahun ?? Number(new Date().toISOString().slice(0, 4));
  const range = periodRangeForYearMonth({ tahun: year, bulan: filters.bulan });

  const [allTimeRows, periodRows, breakdownRows, monthlyRows] = await Promise.all([
    db
      .select({
        totalIncome: sql<string>`coalesce(sum(case when ${cashTransactions.type} = 'income' then ${cashTransactions.amount} else 0 end), 0)::text`,
        totalExpense: sql<string>`coalesce(sum(case when ${cashTransactions.type} = 'expense' then ${cashTransactions.amount} else 0 end), 0)::text`,
      })
      .from(cashTransactions)
      .where(isNull(cashTransactions.voidedAt)),
    db
      .select({
        totalIncome: sql<string>`coalesce(sum(case when ${cashTransactions.type} = 'income' then ${cashTransactions.amount} else 0 end), 0)::text`,
        totalExpense: sql<string>`coalesce(sum(case when ${cashTransactions.type} = 'expense' then ${cashTransactions.amount} else 0 end), 0)::text`,
      })
      .from(cashTransactions)
      .where(
        and(
          isNull(cashTransactions.voidedAt),
          gte(cashTransactions.transactionDate, range.startDate),
          lte(cashTransactions.transactionDate, range.endDate),
        ),
      ),
    db
      .select({
        category: cashTransactions.category,
        type: cashTransactions.type,
        total: sql<string>`sum(${cashTransactions.amount})::text`,
      })
      .from(cashTransactions)
      .where(
        and(
          isNull(cashTransactions.voidedAt),
          gte(cashTransactions.transactionDate, range.startDate),
          lte(cashTransactions.transactionDate, range.endDate),
        ),
      )
      .groupBy(cashTransactions.category, cashTransactions.type),
    db
      .select({
        month: sql<string>`to_char(${cashTransactions.transactionDate}, 'YYYY-MM')`,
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
      .groupBy(sql`to_char(${cashTransactions.transactionDate}, 'YYYY-MM')`)
      .orderBy(asc(sql`to_char(${cashTransactions.transactionDate}, 'YYYY-MM')`)),
  ]);

  const allTime = deriveCashBalance({
    totalIncome: Number(allTimeRows[0]?.totalIncome ?? "0"),
    totalExpense: Number(allTimeRows[0]?.totalExpense ?? "0"),
  });
  const periodTotals = deriveCashBalance({
    totalIncome: Number(periodRows[0]?.totalIncome ?? "0"),
    totalExpense: Number(periodRows[0]?.totalExpense ?? "0"),
  });

  const byMonth = new Map(monthlyRows.map((row) => [row.month, row]));
  const monthly = Array.from({ length: 12 }, (_, index) => {
    const monthNumber = index + 1;
    const key = `${year}-${pad2(monthNumber)}`;
    const row = byMonth.get(key);
    return {
      month: key,
      label: shortMonthLabel(year, monthNumber),
      income: Number(row?.income ?? "0"),
      expense: Number(row?.expense ?? "0"),
    };
  });

  return {
    rows: [],
    cashBook: {
      periodLabel: range.label,
      allTime,
      periodTotals,
      monthly,
      breakdown: buildBreakdown(breakdownRows),
    },
  };
}

/**
 * Membangun berkas ekspor resmi untuk aktor yang sudah terautentikasi.
 * Pemeriksaan izin dilakukan lagi di sini (deny-by-default) selain di route.
 */
export async function buildExportForActor(input: {
  actor: DataExportActor;
  jenis: string;
  rawFilters: Record<string, string | string[] | undefined>;
  now?: Date;
}): Promise<DataExportResult> {
  const definition: ExportDefinition | undefined = getExportDefinition(input.jenis);
  if (!definition) {
    throw new DataExportError("JENIS_TIDAK_DIKENAL", "Jenis data ekspor tidak dikenal.");
  }
  if (!hasPermission(input.actor.roles, definition.permission)) {
    throw new DataExportError("AKSES_DITOLAK", "Anda tidak memiliki akses untuk mengekspor data ini.");
  }

  const now = input.now ?? new Date();
  const filterResult = resolveExportFilters(
    definition.id,
    input.rawFilters,
    now,
  );
  if (!filterResult.ok) {
    throw new DataExportError("FILTER_TIDAK_VALID", filterResult.message);
  }

  const columns = getExportColumns(definition.id, input.actor.roles);
  let rows: Record<string, unknown>[] = [];
  let financeReport: FinanceReportExportData | undefined;
  let cashBook: CashBookReportExportData | undefined;

  switch (definition.id) {
    case "rumah_tangga":
      rows = (await buildHouseholdRows(input.actor.roles)).rows;
      break;
    case "iuran_bulanan":
      rows = (await buildMonthlyTypeRows()).rows;
      break;
    case "kewajiban_iuran":
      rows = (await buildObligationRows(filterResult.filters)).rows;
      break;
    case "pembayaran":
      rows = (await buildPaymentRows(filterResult.filters)).rows;
      break;
    case "pengajuan":
      rows = (await buildSubmissionRows(filterResult.filters)).rows;
      break;
    case "laporan_keuangan": {
      const result = await buildFinanceReportRows(filterResult.filters);
      rows = result.rows;
      financeReport = result.financeReport;
      break;
    }
    case "buku_kas": {
      const result = await buildCashBookData(filterResult.filters);
      cashBook = result.cashBook;
      break;
    }
  }

  const buffer = await buildExportWorkbook({
    jenis: definition.id,
    sheetName: definition.sheetName,
    jenisLabel: definition.label,
    columns,
    rows,
    generatedAt: now,
    generatedBy: input.actor.name,
    filterDescription: filterResult.description,
    financeReport,
    cashBook,
  });

  const fileName = buildExportFileName(definition.id, now);
  await writeAuditLog(getDb(), {
    actorId: input.actor.userId,
    action: "data_export.downloaded",
    entityType: "data_export",
    entityId: randomUUID(),
    metadata: {
      jenis: definition.id,
      filter: filterResult.description,
      rowCount: rows.length,
      fileName,
    },
  });

  return {
    fileName,
    buffer,
    rowCount: rows.length,
    jenis: definition.id,
  };
}
