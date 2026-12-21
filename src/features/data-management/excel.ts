import ExcelJS from "exceljs";

import { APP_TIMEZONE } from "@/lib/constants";

import {
  EXCEL_MIME_TYPE,
  getImportDefinition,
  IMPORT_TYPE_IDS,
  MAX_IMPORT_ROWS,
  type ExportType,
  type ImportType,
} from "./catalog";
import type { ExportColumn, ExportColumnType } from "./export-columns";

export { EXCEL_MIME_TYPE };

export const CURRENCY_NUMBER_FORMAT = '"Rp"#,##0';
export const DATE_NUMBER_FORMAT = "dd/mm/yyyy";
export const DATETIME_NUMBER_FORMAT = "dd/mm/yyyy hh:mm";

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF166534" },
};
const HEADER_FONT: Partial<ExcelJS.Font> = {
  bold: true,
  color: { argb: "FFFFFFFF" },
};

/** Tanggal ISO YYYY-MM-DD menjadi Date yang ditampilkan tepat di Excel. */
export function toExcelDateOnly(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error("Tanggal harus menggunakan format YYYY-MM-DD.");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("Tanggal tidak valid.");
  }
  return date;
}

/**
 * Timestamp disimpan sebagai Date UTC; ExcelJS menampilkan komponen UTC.
 * Nilai dikonversi lebih dulu ke jam dinding Asia/Jakarta agar tampilan Excel
 * konsisten dengan tampilan aplikasi.
 */
export function toExcelWallClock(value: Date): Date {
  if (Number.isNaN(value.getTime())) throw new Error("Waktu tidak valid.");
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  return new Date(
    Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour"),
      get("minute"),
      get("second"),
    ),
  );
}

export function coerceExportCell(
  value: unknown,
  type: ExportColumnType,
): ExcelJS.CellValue {
  if (value === null || value === undefined || value === "") return null;

  if (type === "currency" || type === "integer") {
    const amount = typeof value === "number" ? value : Number(value);
    if (!Number.isSafeInteger(amount)) {
      throw new Error("Nilai angka ekspor harus bilangan bulat yang aman.");
    }
    return amount;
  }

  if (type === "date") {
    if (value instanceof Date) {
      const wall = toExcelWallClock(value);
      return new Date(
        Date.UTC(
          wall.getUTCFullYear(),
          wall.getUTCMonth(),
          wall.getUTCDate(),
        ),
      );
    }
    return toExcelDateOnly(String(value));
  }

  if (type === "datetime") {
    if (value instanceof Date) return toExcelWallClock(value);
    const parsed = new Date(String(value));
    if (Number.isNaN(parsed.getTime())) {
      throw new Error("Waktu ekspor tidak valid.");
    }
    return toExcelWallClock(parsed);
  }

  return String(value);
}

function numberFormatFor(type: ExportColumnType): string | undefined {
  if (type === "currency") return CURRENCY_NUMBER_FORMAT;
  if (type === "date") return DATE_NUMBER_FORMAT;
  if (type === "datetime") return DATETIME_NUMBER_FORMAT;
  return undefined;
}

function styleHeaderRow(sheet: ExcelJS.Worksheet, columnCount: number): void {
  const headerRow = sheet.getRow(1);
  headerRow.height = 22;
  for (let column = 1; column <= columnCount; column += 1) {
    const cell = headerRow.getCell(column);
    cell.font = { ...HEADER_FONT };
    cell.fill = { ...HEADER_FILL };
    cell.alignment = { vertical: "middle", horizontal: "left" };
  }
}

export interface DataSheetOptions {
  name: string;
  columns: readonly Pick<ExportColumn, "key" | "header" | "type" | "width">[];
  rows: readonly Record<string, unknown>[];
}

/**
 * Menambahkan sheet tabel dengan header tebal, baris beku, autofilter,
 * format Rupiah angka (bukan teks), dan format tanggal konsisten.
 */
export function addDataSheet(
  workbook: ExcelJS.Workbook,
  options: DataSheetOptions,
): ExcelJS.Worksheet {
  const sheet = workbook.addWorksheet(options.name, {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = options.columns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.width ?? 20,
  }));

  for (const row of options.rows) {
    const values: Record<string, ExcelJS.CellValue> = {};
    for (const column of options.columns) {
      values[column.key] = coerceExportCell(row[column.key], column.type);
    }
    sheet.addRow(values);
  }

  styleHeaderRow(sheet, options.columns.length);

  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    options.columns.forEach((column, index) => {
      const cell = row.getCell(index + 1);
      const format = numberFormatFor(column.type);
      if (format) cell.numFmt = format;
      if (column.type === "text") cell.alignment = { vertical: "top", wrapText: false };
    });
  }

  const lastRow = Math.max(1, options.rows.length + 1);
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: lastRow, column: Math.max(1, options.columns.length) },
  };
  sheet.getRow(1).alignment = { vertical: "middle" };

  return sheet;
}

export interface SummaryRow {
  label: string;
  value: string | number;
  currency?: boolean;
}

export function addSummarySheet(
  workbook: ExcelJS.Workbook,
  name: string,
  rows: readonly SummaryRow[],
): ExcelJS.Worksheet {
  const sheet = workbook.addWorksheet(name, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = [
    { header: "Keterangan", key: "label", width: 42 },
    { header: "Nilai", key: "value", width: 26 },
  ];
  for (const row of rows) {
    sheet.addRow({
      label: row.label,
      value: row.value,
    });
  }
  styleHeaderRow(sheet, 2);
  rows.forEach((row, index) => {
    const excelRow = sheet.getRow(index + 2);
    const labelCell = excelRow.getCell(1);
    labelCell.font = { bold: true };
    const valueCell = excelRow.getCell(2);
    if (row.currency) {
      if (!Number.isSafeInteger(row.value)) {
        throw new Error("Nilai ringkasan harus bilangan bulat yang aman.");
      }
      valueCell.numFmt = CURRENCY_NUMBER_FORMAT;
      valueCell.alignment = { horizontal: "right" };
    }
  });
  return sheet;
}

export function addInformationSheet(
  workbook: ExcelJS.Workbook,
  input: {
    jenisLabel: string;
    filterDescription: string;
    generatedBy: string;
    generatedAt: Date;
  },
): ExcelJS.Worksheet {
  return addSummarySheet(workbook, "Informasi", [
    { label: "Jenis Data", value: input.jenisLabel },
    { label: "Filter", value: input.filterDescription || "Tanpa filter" },
    { label: "Diunduh Oleh", value: input.generatedBy },
    {
      label: "Waktu Diunduh (WIB)",
      value: new Intl.DateTimeFormat("id-ID", {
        timeZone: APP_TIMEZONE,
        dateStyle: "medium",
        timeStyle: "short",
      }).format(input.generatedAt),
    },
  ]);
}

export async function workbookToBuffer(
  workbook: ExcelJS.Workbook,
): Promise<Buffer> {
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function addInstructionSheet(
  workbook: ExcelJS.Workbook,
  jenis: ImportType,
): void {
  const definition = getImportDefinition(jenis);
  if (!definition) throw new Error("Jenis template tidak dikenal.");

  const sheet = workbook.addWorksheet("Petunjuk", {
    views: [{ state: "frozen", ySplit: 4 }],
  });
  sheet.columns = [
    { width: 24 },
    { width: 12 },
    { width: 72 },
    { width: 30 },
  ];

  sheet.mergeCells("A1:D1");
  const title = sheet.getCell("A1");
  title.value = `Petunjuk Pengisian Template — ${definition.label} (KasRT)`;
  title.font = { bold: true, size: 14, color: { argb: "FF166534" } };

  sheet.mergeCells("A2:D2");
  const subtitle = sheet.getCell("A2");
  subtitle.value = `Isi data pada sheet "${definition.sheetName}". Jangan mengubah nama kolom atau nama sheet tersebut. Baris data dimulai pada baris ke-2.`;
  subtitle.alignment = { wrapText: true, vertical: "top" };
  sheet.getRow(2).height = 32;

  const headerRow = sheet.getRow(4);
  headerRow.values = ["Kolom", "Wajib", "Keterangan", "Contoh"];
  for (let column = 1; column <= 4; column += 1) {
    const cell = headerRow.getCell(column);
    cell.font = { ...HEADER_FONT };
    cell.fill = { ...HEADER_FILL };
  }

  let rowNumber = 5;
  for (const instruction of definition.instructions) {
    const row = sheet.getRow(rowNumber);
    row.getCell(1).value = instruction.kolom;
    row.getCell(2).value = instruction.wajib;
    row.getCell(3).value = instruction.keterangan;
    row.getCell(3).alignment = { wrapText: true, vertical: "top" };
    row.getCell(4).value = instruction.contoh;
    rowNumber += 1;
  }

  rowNumber += 1;
  const notesTitle = sheet.getRow(rowNumber);
  notesTitle.getCell(1).value = "Catatan Penting";
  notesTitle.getCell(1).font = { bold: true };
  rowNumber += 1;

  for (const note of definition.notes) {
    sheet.mergeCells(rowNumber, 1, rowNumber, 4);
    const cell = sheet.getCell(rowNumber, 1);
    cell.value = `• ${note}`;
    cell.alignment = { wrapText: true, vertical: "top" };
    sheet.getRow(rowNumber).height = 18;
    rowNumber += 1;
  }

  rowNumber += 1;
  const limitNote = sheet.getRow(rowNumber);
  sheet.mergeCells(rowNumber, 1, rowNumber, 4);
  limitNote.getCell(1).value =
    "Batas impor: berkas .xlsx maksimal 2 MB dan maksimal 1.000 baris data. Formula Excel dan makro ditolak.";
  limitNote.getCell(1).font = { italic: true };
  limitNote.getCell(1).alignment = { wrapText: true, vertical: "top" };
}

function addExampleSheet(
  workbook: ExcelJS.Workbook,
  jenis: ImportType,
): void {
  const definition = getImportDefinition(jenis);
  if (!definition) throw new Error("Jenis template tidak dikenal.");
  const sheet = workbook.addWorksheet(definition.exampleSheetName);
  sheet.columns = definition.headers.map((header, index) => ({
    header,
    key: `col_${index}`,
    width: index === 0 ? 26 : 22,
  }));
  for (const example of definition.exampleRows) {
    const values: Record<string, string> = {};
    example.forEach((value, index) => {
      values[`col_${index}`] = value;
    });
    sheet.addRow(values);
  }
  styleHeaderRow(sheet, definition.headers.length);
}

/**
 * Template resmi KasRT: sheet data kosong dengan header resmi, sheet Petunjuk,
 * dan sheet Contoh terpisah agar contoh tidak ikut terbaca sebagai data.
 */
export async function buildTemplateWorkbook(
  jenis: ImportType,
): Promise<Buffer> {
  const definition = getImportDefinition(jenis);
  if (!definition) throw new Error("Jenis template tidak dikenal.");

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "KasRT";
  workbook.title = `Template Impor ${definition.label}`;
  workbook.created = new Date();

  const dataSheet = workbook.addWorksheet(definition.sheetName, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  dataSheet.columns = definition.headers.map((header, index) => ({
    header,
    key: `col_${index}`,
    width:
      index === 0
        ? 26
        : index === 1
          ? 26
          : index === 2
            ? 22
            : 24,
  }));
  styleHeaderRow(dataSheet, definition.headers.length);

  if (jenis === "rumah_tangga") {
    // Dropdown status pada kolom C (Status) untuk membantu pengisian.
    for (let row = 2; row <= MAX_IMPORT_ROWS + 1; row += 1) {
      dataSheet.getCell(`C${row}`).dataValidation = {
        type: "list",
        allowBlank: false,
        formulae: ['"Aktif,Nonaktif"'],
      };
    }
  }

  addInstructionSheet(workbook, jenis);
  addExampleSheet(workbook, jenis);

  return workbookToBuffer(workbook);
}

export function isImportType(value: string): value is ImportType {
  return (IMPORT_TYPE_IDS as readonly string[]).includes(value);
}

export type { ExportType };
