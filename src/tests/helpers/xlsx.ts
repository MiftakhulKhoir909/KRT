import ExcelJS from "exceljs";

export type TestCellValue =
  | string
  | number
  | boolean
  | Date
  | null
  | undefined
  | { formula: string; result?: string | number };

export async function createWorkbookBytes(options: {
  sheetName: string;
  headers?: string[];
  rows: TestCellValue[][];
}): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(options.sheetName);
  if (options.headers) {
    sheet.addRow(options.headers);
  }
  for (const row of options.rows) {
    sheet.addRow(row as ExcelJS.CellValue[]);
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

export async function loadWorkbook(
  bytes: Uint8Array,
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(
    Buffer.from(bytes) as unknown as ExcelJS.Buffer,
  );
  return workbook;
}
