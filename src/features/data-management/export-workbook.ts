import ExcelJS from "exceljs";

import type { ExportType } from "./catalog";
import {
  addDataSheet,
  addInformationSheet,
  addSummarySheet,
  workbookToBuffer,
} from "./excel";
import type { ExportColumn } from "./export-columns";

export interface ExportBreakdownRow {
  category: string;
  label: string;
  type: "income" | "expense";
  total: number;
}

export interface FinanceReportExportData {
  periodLabel: string;
  totalIncome: number;
  totalExpense: number;
  balance: number;
  breakdown: readonly ExportBreakdownRow[];
}

export interface CashBookReportExportData {
  periodLabel: string;
  allTime: {
    totalIncome: number;
    totalExpense: number;
    balance: number;
  };
  periodTotals: {
    totalIncome: number;
    totalExpense: number;
    balance: number;
  };
  monthly: readonly {
    month: string;
    label: string;
    income: number;
    expense: number;
  }[];
  breakdown: readonly ExportBreakdownRow[];
}

export interface ExportWorkbookInput {
  jenis: ExportType;
  sheetName: string;
  jenisLabel: string;
  columns: readonly ExportColumn[];
  rows: readonly Record<string, unknown>[];
  generatedAt: Date;
  generatedBy: string;
  filterDescription: string;
  financeReport?: FinanceReportExportData;
  cashBook?: CashBookReportExportData;
}

const BREAKDOWN_COLUMNS: readonly ExportColumn[] = [
  { key: "kategori", header: "Kategori", type: "text", width: 30 },
  { key: "jenis", header: "Jenis", type: "text", width: 16 },
  { key: "total", header: "Total", type: "currency", width: 20 },
];

const MONTHLY_COLUMNS: readonly ExportColumn[] = [
  { key: "bulan", header: "Bulan", type: "text", width: 20 },
  { key: "pemasukan", header: "Pemasukan", type: "currency", width: 18 },
  { key: "pengeluaran", header: "Pengeluaran", type: "currency", width: 18 },
  { key: "selisih", header: "Selisih", type: "currency", width: 18 },
];

function breakdownRows(rows: readonly ExportBreakdownRow[]) {
  return rows.map((row) => ({
    kategori: row.label,
    jenis: row.type === "income" ? "Pemasukan" : "Pengeluaran",
    total: row.total,
  }));
}

export async function buildExportWorkbook(
  input: ExportWorkbookInput,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "KasRT";
  workbook.title = `Ekspor ${input.jenisLabel}`;
  workbook.created = input.generatedAt;

  if (input.jenis === "buku_kas") {
    const cashBook = input.cashBook;
    if (!cashBook) throw new Error("Data ringkasan Buku Kas tidak tersedia.");

    addSummarySheet(workbook, "Ringkasan", [
      { label: "Periode Laporan", value: cashBook.periodLabel },
      {
        label: "Saldo Kas Terkini (semua transaksi sah)",
        value: cashBook.allTime.balance,
        currency: true,
      },
      {
        label: "Total Pemasukan Sah (semua transaksi)",
        value: cashBook.allTime.totalIncome,
        currency: true,
      },
      {
        label: "Total Pengeluaran Sah (semua transaksi)",
        value: cashBook.allTime.totalExpense,
        currency: true,
      },
      {
        label: "Pemasukan Periode",
        value: cashBook.periodTotals.totalIncome,
        currency: true,
      },
      {
        label: "Pengeluaran Periode",
        value: cashBook.periodTotals.totalExpense,
        currency: true,
      },
      {
        label: "Saldo Periode",
        value: cashBook.periodTotals.balance,
        currency: true,
      },
    ]);

    addDataSheet(workbook, {
      name: "Arus Kas Bulanan",
      columns: MONTHLY_COLUMNS,
      rows: cashBook.monthly.map((item) => ({
        bulan: item.label,
        pemasukan: item.income,
        pengeluaran: item.expense,
        selisih: item.income - item.expense,
      })),
    });

    addDataSheet(workbook, {
      name: "Per Kategori",
      columns: BREAKDOWN_COLUMNS,
      rows: breakdownRows(cashBook.breakdown),
    });
  } else if (input.jenis === "laporan_keuangan") {
    const report = input.financeReport;
    if (!report) throw new Error("Data laporan keuangan tidak tersedia.");

    addDataSheet(workbook, {
      name: input.sheetName,
      columns: input.columns,
      rows: input.rows,
    });

    addSummarySheet(workbook, "Ringkasan", [
      { label: "Periode Laporan", value: report.periodLabel },
      {
        label: "Total Pemasukan Sah",
        value: report.totalIncome,
        currency: true,
      },
      {
        label: "Total Pengeluaran Sah",
        value: report.totalExpense,
        currency: true,
      },
      { label: "Saldo Periode", value: report.balance, currency: true },
    ]);

    addDataSheet(workbook, {
      name: "Per Kategori",
      columns: BREAKDOWN_COLUMNS,
      rows: breakdownRows(report.breakdown),
    });
  } else {
    addDataSheet(workbook, {
      name: input.sheetName,
      columns: input.columns,
      rows: input.rows,
    });
  }

  addInformationSheet(workbook, {
    jenisLabel: input.jenisLabel,
    filterDescription: input.filterDescription,
    generatedBy: input.generatedBy,
    generatedAt: input.generatedAt,
  });

  return workbookToBuffer(workbook);
}
