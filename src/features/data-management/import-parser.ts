import ExcelJS from "exceljs";

import {
  ALLOWED_IMPORT_EXTENSION,
  getImportDefinition,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
  type ImportType,
} from "./catalog";

export type ImportFileIssueCode =
  | "NAMA_FILE"
  | "EKSTENSI"
  | "FILE_KOSONG"
  | "UKURAN_TERLALU_BESAR"
  | "BUKAN_XLSX"
  | "MAKRO_DITOLAK"
  | "WORKBOOK_TIDAK_VALID"
  | "SHEET_TIDAK_DITEMUKAN"
  | "KOLOM_TIDAK_SESUAI"
  | "FORMULA_DITOLAK"
  | "BARIS_TERLALU_BANYAK"
  | "TIDAK_ADA_DATA";

export interface ImportFileIssue {
  code: ImportFileIssueCode;
  message: string;
}

export class ImportFileError extends Error {
  readonly code: ImportFileIssueCode;

  constructor(issue: ImportFileIssue) {
    super(issue.message);
    this.name = "ImportFileError";
    this.code = issue.code;
  }
}

export function sanitizeImportFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? "";
  return base.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 180);
}

/** Validasi nama/ekstensi dan ukuran berkas sebelum diproses lebih lanjut. */
export function validateImportFileMeta(
  fileName: string,
  size: number,
): ImportFileIssue | null {
  const base = sanitizeImportFileName(fileName);
  if (!base) {
    return { code: "NAMA_FILE", message: "Nama berkas tidak valid." };
  }
  if (!base.toLowerCase().endsWith(ALLOWED_IMPORT_EXTENSION)) {
    return {
      code: "EKSTENSI",
      message: "Format berkas harus .xlsx. Berkas .xls, .xlsm, .csv, dan format lain ditolak.",
    };
  }
  if (!Number.isFinite(size) || size <= 0) {
    return { code: "FILE_KOSONG", message: "Berkas kosong atau tidak dapat dibaca." };
  }
  if (size > MAX_IMPORT_BYTES) {
    return {
      code: "UKURAN_TERLALU_BESAR",
      message: "Ukuran berkas melebihi batas 2 MB.",
    };
  }
  return null;
}

function containsAsciiCaseInsensitive(
  bytes: Uint8Array,
  needle: string,
): boolean {
  if (needle.length === 0 || bytes.length < needle.length) return false;
  const target = new Array<number>(needle.length);
  for (let index = 0; index < needle.length; index += 1) {
    const code = needle.charCodeAt(index);
    target[index] = code >= 65 && code <= 90 ? code + 32 : code;
  }

  const limit = bytes.length - needle.length;
  for (let start = 0; start <= limit; start += 1) {
    let matched = true;
    for (let offset = 0; offset < needle.length; offset += 1) {
      let current = bytes[start + offset] ?? 0;
      if (current >= 65 && current <= 90) current += 32;
      if (current !== target[offset]) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return false;
}

/** Menolak berkas yang bukan ZIP .xlsx atau mengandung proyek makro VBA. */
export function validateXlsxBytes(bytes: Uint8Array): ImportFileIssue | null {
  if (
    bytes.length < 4 ||
    bytes[0] !== 0x50 ||
    bytes[1] !== 0x4b ||
    bytes[2] !== 0x03 ||
    bytes[3] !== 0x04
  ) {
    return {
      code: "BUKAN_XLSX",
      message: "Berkas bukan workbook .xlsx yang valid.",
    };
  }
  if (containsAsciiCaseInsensitive(bytes, "vbaproject.bin")) {
    return {
      code: "MAKRO_DITOLAK",
      message: "Berkas mengandung makro VBA yang tidak diizinkan.",
    };
  }
  return null;
}

export type RawCellKind =
  | "empty"
  | "text"
  | "number"
  | "boolean"
  | "date"
  | "error"
  | "unsupported";

export interface RawImportCell {
  kind: RawCellKind;
  text: string;
  number: number | null;
}

export interface RawImportRow {
  rowNumber: number;
  cells: RawImportCell[];
  extraColumns: boolean;
}

export interface ParsedImportWorkbook {
  headers: string[];
  rows: RawImportRow[];
}

function isFormulaCell(cell: ExcelJS.Cell): boolean {
  if (cell.type === ExcelJS.ValueType.Formula) return true;
  const value: unknown = cell.value;
  return (
    typeof value === "object" &&
    value !== null &&
    ("formula" in value || "sharedFormula" in value)
  );
}

function toRawCell(cell: ExcelJS.Cell): RawImportCell {
  const value: unknown = cell.value;
  if (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "")
  ) {
    return { kind: "empty", text: "", number: null };
  }
  if (typeof value === "string") {
    return { kind: "text", text: value, number: null };
  }
  if (typeof value === "number") {
    return {
      kind: Number.isFinite(value) ? "number" : "error",
      text: Number.isFinite(value) ? String(value) : "",
      number: Number.isFinite(value) ? value : null,
    };
  }
  if (typeof value === "boolean") {
    return { kind: "boolean", text: value ? "TRUE" : "FALSE", number: null };
  }
  if (value instanceof Date) {
    return {
      kind: "date",
      text: Number.isNaN(value.getTime()) ? "" : value.toISOString(),
      number: null,
    };
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (Array.isArray(record.richText)) {
      const text = record.richText
        .map((part) =>
          typeof part === "object" && part !== null && "text" in part
            ? String((part as { text?: unknown }).text ?? "")
            : "",
        )
        .join("");
      return text.trim() === ""
        ? { kind: "empty", text: "", number: null }
        : { kind: "text", text, number: null };
    }
    if (typeof record.text === "string") {
      return record.text.trim() === ""
        ? { kind: "empty", text: "", number: null }
        : { kind: "text", text: record.text, number: null };
    }
    if ("error" in record) {
      return { kind: "error", text: String(record.error ?? ""), number: null };
    }
  }
  return { kind: "unsupported", text: "", number: null };
}

function isBlankRow(cells: readonly RawImportCell[]): boolean {
  return cells.every((cell) => cell.kind === "empty");
}

function assertNoFormula(
  sheet: ExcelJS.Worksheet,
  rowNumber: number,
  cells: ExcelJS.Cell[],
): void {
  for (const cell of cells) {
    if (isFormulaCell(cell)) {
      throw new ImportFileError({
        code: "FORMULA_DITOLAK",
        message: `Formula Excel tidak diizinkan (sheet "${sheet.name}", sel ${cell.address ?? `baris ${rowNumber}`}). Gunakan nilai biasa.`,
      });
    }
  }
}

/**
 * Membaca workbook .xlsx sesuai template resmi. Semua pemeriksaan struktur
 * dilakukan di sini: nama sheet, urutan/nama kolom, formula, dan batas baris.
 */
export async function parseImportWorkbook(
  bytes: Uint8Array,
  jenis: ImportType,
): Promise<ParsedImportWorkbook> {
  const definition = getImportDefinition(jenis);
  if (!definition) {
    throw new ImportFileError({
      code: "WORKBOOK_TIDAK_VALID",
      message: "Jenis impor tidak dikenal.",
    });
  }

  const signatureIssue = validateXlsxBytes(bytes);
  if (signatureIssue) throw new ImportFileError(signatureIssue);

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as ExcelJS.Buffer);
  } catch {
    throw new ImportFileError({
      code: "WORKBOOK_TIDAK_VALID",
      message: "Berkas Excel tidak dapat dibaca atau rusak.",
    });
  }

  const sheet = workbook.getWorksheet(definition.sheetName);
  if (!sheet) {
    throw new ImportFileError({
      code: "SHEET_TIDAK_DITEMUKAN",
      message: `Sheet "${definition.sheetName}" tidak ditemukan. Gunakan template resmi KasRT.`,
    });
  }

  const expectedCount = definition.headers.length;
  const headerRow = sheet.getRow(1);

  // Periksa formula pada header dan seluruh baris yang memiliki nilai.
  const rowCellsToCheck: ExcelJS.Cell[] = [];
  for (let column = 1; column <= Math.max(headerRow.cellCount, expectedCount + 10); column += 1) {
    rowCellsToCheck.push(headerRow.getCell(column));
  }
  assertNoFormula(sheet, 1, rowCellsToCheck);

  const headers: string[] = [];
  for (let index = 0; index < expectedCount; index += 1) {
    headers.push(toRawCell(headerRow.getCell(index + 1)).text.trim());
  }
  const extraHeaderValues: string[] = [];
  for (let column = expectedCount + 1; column <= Math.max(headerRow.cellCount, expectedCount + 10); column += 1) {
    const raw = toRawCell(headerRow.getCell(column));
    if (raw.kind !== "empty" && raw.text.trim() !== "") {
      extraHeaderValues.push(raw.text.trim());
    }
  }

  const headerMismatch =
    extraHeaderValues.length > 0 ||
    definition.headers.some((expected, index) => headers[index] !== expected);
  if (headerMismatch) {
    const found = [...headers, ...extraHeaderValues].filter((value) => value !== "");
    throw new ImportFileError({
      code: "KOLOM_TIDAK_SESUAI",
      message: `Nama/urutan kolom pada sheet "${definition.sheetName}" tidak sesuai template. Kolom yang diharapkan: ${definition.headers.join(", ")}. Kolom ditemukan: ${found.join(", ") || "(kosong)"}.`,
    });
  }

  const rows: RawImportRow[] = [];
  let scanError: ImportFileError | null = null;

  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (scanError) return;
    if (rowNumber === 1) return;

    const cells: RawImportCell[] = [];
    const rawCells: ExcelJS.Cell[] = [];
    for (let column = 1; column <= expectedCount; column += 1) {
      const cell = row.getCell(column);
      rawCells.push(cell);
      cells.push(toRawCell(cell));
    }

    const extraCells: ExcelJS.Cell[] = [];
    for (let column = expectedCount + 1; column <= Math.max(row.cellCount, expectedCount + 5); column += 1) {
      extraCells.push(row.getCell(column));
    }

    try {
      assertNoFormula(sheet, rowNumber, [...rawCells, ...extraCells]);
    } catch (error) {
      if (error instanceof ImportFileError) {
        scanError = error;
        return;
      }
      throw error;
    }

    if (isBlankRow(cells)) {
      // Baris dengan data hanya di kolom di luar template tetap dianggap bermasalah.
      const hasExtra = extraCells.some((cell) => toRawCell(cell).kind !== "empty");
      if (!hasExtra) return;
    }

    if (rows.length >= MAX_IMPORT_ROWS) {
      scanError = new ImportFileError({
        code: "BARIS_TERLALU_BANYAK",
        message: `Jumlah baris data melebihi batas ${MAX_IMPORT_ROWS} baris.`,
      });
      return;
    }

    const extraColumns = extraCells.some((cell) => {
      const raw = toRawCell(cell);
      return raw.kind !== "empty" && raw.text.trim() !== "";
    });

    rows.push({ rowNumber, cells, extraColumns });
  });

  if (scanError) throw scanError;

  if (rows.length === 0) {
    throw new ImportFileError({
      code: "TIDAK_ADA_DATA",
      message: `Sheet "${definition.sheetName}" tidak memiliki baris data. Isi data mulai baris ke-2.`,
    });
  }

  return { headers, rows };
}
