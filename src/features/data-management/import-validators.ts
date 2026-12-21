import { MAX_MONTHS_PER_IMPORT_ROW } from "./catalog";
import type { RawImportCell, RawImportRow } from "./import-parser";

export type ImportRowStatus = "valid" | "invalid" | "duplicate";

export interface HouseholdImportData {
  kode: string;
  namaKepalaKeluarga: string | null;
  isActive: boolean;
  catatan: string | null;
}

export interface MonthlyImportData {
  nama: string;
  nominalPerBulan: number;
  bulanMulai: string;
  bulanSelesai: string;
  collectorId: string;
  collectorNama: string;
}

export type ImportRowData = HouseholdImportData | MonthlyImportData;

export interface ImportRowResult<T extends ImportRowData = ImportRowData> {
  rowNumber: number;
  status: ImportRowStatus;
  label: string;
  messages: string[];
  data?: T;
}

export interface CollectorOption {
  id: string;
  nama: string;
  email: string;
}

export function normalizeImportKey(value: string): string {
  return value.trim().toLowerCase();
}

export function isHouseholdImportData(
  data: ImportRowData | undefined,
): data is HouseholdImportData {
  return data !== undefined && "kode" in data;
}

export function isMonthlyImportData(
  data: ImportRowData | undefined,
): data is MonthlyImportData {
  return data !== undefined && "nominalPerBulan" in data;
}

function isUnsupportedTextKind(cell: RawImportCell): boolean {
  return (
    cell.kind === "date" ||
    cell.kind === "boolean" ||
    cell.kind === "error" ||
    cell.kind === "unsupported"
  );
}

interface RequiredTextOptions {
  required: boolean;
  max: number;
  label: string;
}

function readText(
  cell: RawImportCell,
  options: RequiredTextOptions,
): { value: string | null; error: string | null } {
  if (cell.kind === "empty") {
    if (options.required) {
      return { value: null, error: `${options.label} wajib diisi.` };
    }
    return { value: null, error: null };
  }
  if (isUnsupportedTextKind(cell)) {
    return {
      value: null,
      error: `${options.label} harus berupa teks biasa.`,
    };
  }
  const value = cell.text.trim();
  if (value === "") {
    if (options.required) {
      return { value: null, error: `${options.label} wajib diisi.` };
    }
    return { value: null, error: null };
  }
  if (value.length > options.max) {
    return {
      value: null,
      error: `${options.label} maksimal ${options.max} karakter.`,
    };
  }
  return { value, error: null };
}

function readPositiveRupiah(
  cell: RawImportCell,
  label: string,
): { value: number | null; error: string | null } {
  if (cell.kind === "empty") {
    return { value: null, error: `${label} wajib diisi.` };
  }
  if (cell.kind === "number") {
    if (
      cell.number === null ||
      !Number.isSafeInteger(cell.number) ||
      cell.number <= 0
    ) {
      return {
        value: null,
        error: `${label} harus berupa angka bulat Rupiah lebih dari 0 (tanpa titik/koma).`,
      };
    }
    return { value: cell.number, error: null };
  }
  if (cell.kind === "text") {
    const text = cell.text.trim();
    if (!/^\d+$/.test(text)) {
      return {
        value: null,
        error: `${label} harus berupa angka bulat Rupiah lebih dari 0 (tanpa titik/koma).`,
      };
    }
    const value = Number(text);
    if (!Number.isSafeInteger(value) || value <= 0 || value > 9_007_199_254_740_991) {
      return {
        value: null,
        error: `${label} di luar batas nominal Rupiah yang aman.`,
      };
    }
    return { value, error: null };
  }
  return {
    value: null,
    error: `${label} harus berupa angka bulat Rupiah lebih dari 0 (tanpa titik/koma).`,
  };
}

function readMonth(
  cell: RawImportCell,
  label: string,
): { value: string | null; error: string | null } {
  if (cell.kind === "empty") {
    return { value: null, error: `${label} wajib diisi.` };
  }
  if (cell.kind !== "text" && cell.kind !== "number") {
    return {
      value: null,
      error: `${label} harus menggunakan format YYYY-MM (contoh 2027-01).`,
    };
  }
  const text = cell.text.trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(text)) {
    return {
      value: null,
      error: `${label} harus menggunakan format YYYY-MM (contoh 2027-01).`,
    };
  }
  const year = Number(text.slice(0, 4));
  if (year < 2000 || year > 2100) {
    return { value: null, error: `${label} berada di luar rentang tahun yang didukung.` };
  }
  return { value: text, error: null };
}

export function inclusiveMonthCount(start: string, end: string): number {
  const startYear = Number(start.slice(0, 4));
  const startMonth = Number(start.slice(5, 7));
  const endYear = Number(end.slice(0, 4));
  const endMonth = Number(end.slice(5, 7));
  return (endYear - startYear) * 12 + (endMonth - startMonth) + 1;
}

function readStatus(
  cell: RawImportCell,
): { value: boolean | null; error: string | null } {
  if (cell.kind === "empty") {
    return { value: null, error: 'Status wajib diisi ("Aktif" atau "Nonaktif").' };
  }
  if (isUnsupportedTextKind(cell)) {
    return { value: null, error: 'Status harus berupa teks "Aktif" atau "Nonaktif".' };
  }
  const normalized = cell.text.trim().toLowerCase();
  if (normalized === "aktif") return { value: true, error: null };
  if (normalized === "nonaktif") return { value: false, error: null };
  return { value: null, error: 'Status harus "Aktif" atau "Nonaktif".' };
}

export function summarizeImportRows(
  rows: readonly ImportRowResult[],
): {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
} {
  let validRows = 0;
  let invalidRows = 0;
  let duplicateRows = 0;
  for (const row of rows) {
    if (row.status === "valid") validRows += 1;
    else if (row.status === "duplicate") duplicateRows += 1;
    else invalidRows += 1;
  }
  return {
    totalRows: rows.length,
    validRows,
    invalidRows,
    duplicateRows,
  };
}

/**
 * Validasi baris data rumah tangga. Kode rumah yang muncul lebih dari sekali
 * dalam berkas atau sudah ada di database ditandai duplikat dan tidak
 * menimpa data lama.
 */
export function validateHouseholdRows(
  rawRows: readonly RawImportRow[],
  context: { existingCodes: ReadonlySet<string> },
): ImportRowResult<HouseholdImportData>[] {
  const firstRowByCode = new Map<string, number>();
  for (const row of rawRows) {
    const kodeCell = row.cells[0];
    if (!kodeCell || kodeCell.kind === "empty") continue;
    const key = normalizeImportKey(kodeCell.text);
    if (key && !firstRowByCode.has(key)) firstRowByCode.set(key, row.rowNumber);
  }

  return rawRows.map((row) => {
    const [kodeCell, namaCell, statusCell, catatanCell] = row.cells;
    const messages: string[] = [];

    if (row.extraColumns) {
      messages.push(
        "Terdapat data di kolom di luar template. Hapus kolom tambahan tersebut.",
      );
    }

    const kode = readText(kodeCell ?? { kind: "empty", text: "", number: null }, {
      required: true,
      max: 50,
      label: "Kode Rumah",
    });
    const nama = readText(namaCell ?? { kind: "empty", text: "", number: null }, {
      required: false,
      max: 150,
      label: "Nama Kepala Keluarga",
    });
    const status = readStatus(
      statusCell ?? { kind: "empty", text: "", number: null },
    );
    const catatan = readText(
      catatanCell ?? { kind: "empty", text: "", number: null },
      { required: false, max: 500, label: "Catatan" },
    );

    for (const result of [kode, nama, status, catatan]) {
      if (result.error) messages.push(result.error);
    }

    const label = kode.value ?? `(tanpa kode)`;

    if (messages.length > 0 || kode.value === null || status.value === null) {
      return {
        rowNumber: row.rowNumber,
        status: "invalid" as const,
        label,
        messages,
      };
    }

    const key = normalizeImportKey(kode.value);
    const firstRow = firstRowByCode.get(key);
    if (firstRow !== undefined && firstRow < row.rowNumber) {
      return {
        rowNumber: row.rowNumber,
        status: "duplicate" as const,
        label,
        messages: [`Kode rumah "${kode.value}" duplikat dengan baris ${firstRow} dalam berkas.`],
      };
    }
    if (context.existingCodes.has(key)) {
      return {
        rowNumber: row.rowNumber,
        status: "duplicate" as const,
        label,
        messages: [`Kode rumah "${kode.value}" sudah terdaftar di data rumah.`],
      };
    }

    return {
      rowNumber: row.rowNumber,
      status: "valid" as const,
      label,
      messages: [],
      data: {
        kode: kode.value,
        namaKepalaKeluarga: nama.value,
        isActive: status.value,
        catatan: catatan.value,
      },
    };
  });
}

export function resolveCollector(
  input: string,
  collectors: readonly CollectorOption[],
):
  | { ok: true; collector: CollectorOption }
  | { ok: false; message: string } {
  const text = input.trim();
  const lower = text.toLowerCase();
  if (!lower) {
    return { ok: false, message: "Petugas Pemungutan wajib diisi." };
  }

  const byEmail = collectors.find(
    (collector) => collector.email.trim().toLowerCase() === lower,
  );
  if (byEmail) return { ok: true, collector: byEmail };

  const byName = collectors.filter(
    (collector) => collector.nama.trim().toLowerCase() === lower,
  );
  if (byName.length === 1) {
    const collector = byName[0];
    if (collector) return { ok: true, collector };
  }
  if (byName.length > 1) {
    return {
      ok: false,
      message:
        "Nama petugas lebih dari satu pengguna. Gunakan email petugas agar tidak ambigu.",
    };
  }
  return {
    ok: false,
    message:
      "Petugas pemungutan tidak ditemukan sebagai pengguna aktif dengan peran Petugas Pungutan.",
  };
}

export interface MonthlyImportContext {
  existingNames: ReadonlySet<string>;
  collectors: readonly CollectorOption[];
  currentMonth: string;
}

/**
 * Validasi baris iuran bulanan. Hanya iuran baru untuk bulan setelah bulan
 * berjalan yang boleh diimpor agar periode yang sudah berjalan tidak berubah.
 */
export function validateMonthlyRows(
  rawRows: readonly RawImportRow[],
  context: MonthlyImportContext,
): ImportRowResult<MonthlyImportData>[] {
  const firstRowByName = new Map<string, number>();
  for (const row of rawRows) {
    const namaCell = row.cells[0];
    if (!namaCell || namaCell.kind === "empty") continue;
    const key = normalizeImportKey(namaCell.text);
    if (key && !firstRowByName.has(key)) {
      firstRowByName.set(key, row.rowNumber);
    }
  }

  return rawRows.map((row) => {
    const [namaCell, nominalCell, mulaiCell, selesaiCell, petugasCell] =
      row.cells;
    const messages: string[] = [];

    if (row.extraColumns) {
      messages.push(
        "Terdapat data di kolom di luar template. Hapus kolom tambahan tersebut.",
      );
    }

    const empty: RawImportCell = { kind: "empty", text: "", number: null };
    const nama = readText(namaCell ?? empty, {
      required: true,
      max: 150,
      label: "Nama Iuran",
    });
    const nominal = readPositiveRupiah(nominalCell ?? empty, "Nominal");
    const mulai = readMonth(mulaiCell ?? empty, "Bulan Mulai");
    const selesai = readMonth(selesaiCell ?? empty, "Bulan Berakhir");
    const petugas = readText(petugasCell ?? empty, {
      required: true,
      max: 255,
      label: "Petugas Pemungutan",
    });

    for (const result of [nama, nominal, mulai, selesai, petugas]) {
      if (result.error) messages.push(result.error);
    }

    if (mulai.value && selesai.value && selesai.value < mulai.value) {
      messages.push("Bulan Berakhir tidak boleh sebelum Bulan Mulai.");
    } else if (mulai.value && selesai.value) {
      const monthCount = inclusiveMonthCount(mulai.value, selesai.value);
      if (monthCount > MAX_MONTHS_PER_IMPORT_ROW) {
        messages.push(
          `Rentang bulan maksimal ${MAX_MONTHS_PER_IMPORT_ROW} bulan per baris.`,
        );
      }
    }

    if (mulai.value && mulai.value <= context.currentMonth) {
      messages.push(
        `Bulan Mulai harus setelah bulan berjalan (${context.currentMonth}) agar tidak mengubah periode yang sudah berjalan.`,
      );
    }

    let collector: CollectorOption | null = null;
    if (petugas.value) {
      const resolved = resolveCollector(petugas.value, context.collectors);
      if (resolved.ok) {
        collector = resolved.collector;
      } else {
        messages.push(resolved.message);
      }
    }

    const label = nama.value ?? "(tanpa nama)";

    if (
      messages.length > 0 ||
      nama.value === null ||
      nominal.value === null ||
      mulai.value === null ||
      selesai.value === null ||
      collector === null
    ) {
      return {
        rowNumber: row.rowNumber,
        status: "invalid" as const,
        label,
        messages,
      };
    }

    const key = normalizeImportKey(nama.value);
    const firstRow = firstRowByName.get(key);
    if (firstRow !== undefined && firstRow < row.rowNumber) {
      return {
        rowNumber: row.rowNumber,
        status: "duplicate" as const,
        label,
        messages: [`Nama iuran "${nama.value}" duplikat dengan baris ${firstRow} dalam berkas.`],
      };
    }
    if (context.existingNames.has(key)) {
      return {
        rowNumber: row.rowNumber,
        status: "duplicate" as const,
        label,
        messages: [`Nama iuran "${nama.value}" sudah terdaftar di aplikasi.`],
      };
    }

    return {
      rowNumber: row.rowNumber,
      status: "valid" as const,
      label,
      messages: [],
      data: {
        nama: nama.value,
        nominalPerBulan: nominal.value,
        bulanMulai: mulai.value,
        bulanSelesai: selesai.value,
        collectorId: collector.id,
        collectorNama: collector.nama,
      },
    };
  });
}
