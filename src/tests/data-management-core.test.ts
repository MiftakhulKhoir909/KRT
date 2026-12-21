import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  buildExportFileName,
  resolveExportFilters,
} from "@/features/data-management/export-filters";
import {
  EXPORT_COLUMNS,
  FORBIDDEN_EXPORT_HEADER_PATTERN,
  getExportColumns,
} from "@/features/data-management/export-columns";
import { buildExportWorkbook } from "@/features/data-management/export-workbook";
import {
  EXCEL_MIME_TYPE,
  EXPORT_TYPE_IDS,
  getAllowedExportDefinitions,
  getAllowedImportDefinitions,
  getExportDefinition,
  getImportDefinition,
  IMPORT_DEFINITIONS,
  IMPORT_TYPE_IDS,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
  NON_IMPORTABLE_FINANCE_TYPES,
  type ImportType,
} from "@/features/data-management/catalog";
import { buildTemplateWorkbook } from "@/features/data-management/excel";
import {
  buildExportForActor,
  DataExportError,
} from "@/features/data-management/export-service";
import {
  ImportFileError,
  parseImportWorkbook,
  sanitizeImportFileName,
  validateImportFileMeta,
  validateXlsxBytes,
  type RawImportCell,
  type RawImportRow,
} from "@/features/data-management/import-parser";
import {
  inclusiveMonthCount,
  summarizeImportRows,
  validateHouseholdRows,
  validateMonthlyRows,
} from "@/features/data-management/import-validators";
import {
  createPreviewToken,
  hashImportFile,
  verifyPreviewToken,
} from "@/features/data-management/preview-token";
import type { RoleCode } from "@/features/auth/roles";

import { createWorkbookBytes, loadWorkbook } from "./helpers/xlsx";

process.env.AUTH_SECRET = process.env.AUTH_SECRET ?? "rahasia-uji-manajemen-data";

function textCell(value: string): RawImportCell {
  return { kind: "text", text: value, number: null };
}

function numberCell(value: number): RawImportCell {
  return { kind: "number", text: String(value), number: value };
}

function rawRow(
  rowNumber: number,
  cells: (string | RawImportCell)[],
  extraColumns = false,
): RawImportRow {
  return {
    rowNumber,
    cells: cells.map((cell) => (typeof cell === "string" ? textCell(cell) : cell)),
    extraColumns,
  };
}

const HOUSEHOLD_HEADERS = ["Kode Rumah", "Nama Kepala Keluarga", "Status", "Catatan"];
const MONTHLY_HEADERS = [
  "Nama Iuran",
  "Nominal",
  "Bulan Mulai",
  "Bulan Berakhir",
  "Petugas Pemungutan",
];

describe("validasi berkas impor Excel", () => {
  it("hanya menerima ekstensi .xlsx dan ukuran dalam batas", () => {
    expect(validateImportFileMeta("Data Rumah.xlsx", 1024)).toBeNull();
    expect(validateImportFileMeta("DATA.XLSX", MAX_IMPORT_BYTES)).toBeNull();

    expect(validateImportFileMeta("data.xls", 1024)?.code).toBe("EKSTENSI");
    expect(validateImportFileMeta("data.xlsm", 1024)?.code).toBe("EKSTENSI");
    expect(validateImportFileMeta("data.csv", 1024)?.code).toBe("EKSTENSI");
    expect(validateImportFileMeta("data.xlsx.exe", 1024)?.code).toBe("EKSTENSI");
    expect(validateImportFileMeta("", 1024)?.code).toBe("NAMA_FILE");
    expect(validateImportFileMeta("..\\..\\temp\\kosong.xlsx", 0)?.code).toBe(
      "FILE_KOSONG",
    );
    expect(
      validateImportFileMeta("besar.xlsx", MAX_IMPORT_BYTES + 1)?.code,
    ).toBe("UKURAN_TERLALU_BESAR");
  });

  it("membersihkan nama berkas dari path dan karakter kontrol", () => {
    expect(sanitizeImportFileName("C:\\Users\\warga\\..\\Data Rumah.xlsx")).toBe(
      "Data Rumah.xlsx",
    );
    expect(sanitizeImportFileName("../../etc/passwd.xlsx")).toBe("passwd.xlsx");
    expect(sanitizeImportFileName("data\u0000\n.xlsx")).toBe("data.xlsx");
  });

  it("menolak byte yang bukan ZIP .xlsx dan menolak indikasi makro VBA", () => {
    expect(validateXlsxBytes(new Uint8Array([1, 2, 3, 4]))?.code).toBe(
      "BUKAN_XLSX",
    );

    const withMacro = new Uint8Array([
      0x50,
      0x4b,
      0x03,
      0x04,
      ...new TextEncoder().encode("xl/vbaProject.bin"),
    ]);
    expect(validateXlsxBytes(withMacro)?.code).toBe("MAKRO_DITOLAK");
  });
});

describe("template resmi dan pemeriksaan struktur workbook", () => {
  it("membuat template rumah tangga dengan sheet data, petunjuk, dan contoh terpisah", async () => {
    const bytes = await buildTemplateWorkbook("rumah_tangga");
    const workbook = await loadWorkbook(bytes);

    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Data Rumah",
      "Petunjuk",
      "Contoh Rumah",
    ]);
    const sheet = workbook.getWorksheet("Data Rumah");
    expect(sheet).toBeDefined();
    const headers = HOUSEHOLD_HEADERS.map((_, index) =>
      sheet!.getRow(1).getCell(index + 1).value,
    );
    expect(headers).toEqual(HOUSEHOLD_HEADERS);
    // Sheet data kosong: template belum diisi tidak bisa diimpor.
    await expect(parseImportWorkbook(bytes, "rumah_tangga")).rejects.toMatchObject({
      code: "TIDAK_ADA_DATA",
    });
  });

  it("membuat template iuran bulanan dengan kolom resmi tanpa ID internal", async () => {
    const bytes = await buildTemplateWorkbook("iuran_bulanan");
    const workbook = await loadWorkbook(bytes);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Iuran Bulanan",
      "Petunjuk",
      "Contoh Iuran",
    ]);
    const sheet = workbook.getWorksheet("Iuran Bulanan");
    const headers = MONTHLY_HEADERS.map((_, index) =>
      sheet!.getRow(1).getCell(index + 1).value,
    );
    expect(headers).toEqual(MONTHLY_HEADERS);
    expect(MONTHLY_HEADERS.join(" ")).not.toMatch(/id|uuid/i);
  });

  it("membaca baris data valid dan melewati baris kosong", async () => {
    const bytes = await createWorkbookBytes({
      sheetName: "Data Rumah",
      headers: HOUSEHOLD_HEADERS,
      rows: [
        ["R-001", "Budi", "Aktif", ""],
        [null, null, null, null],
        ["R-002", "", "Nonaktif", "Catatan"],
      ],
    });
    const parsed = await parseImportWorkbook(bytes, "rumah_tangga");
    expect(parsed.headers).toEqual(HOUSEHOLD_HEADERS);
    expect(parsed.rows.map((row) => row.rowNumber)).toEqual([2, 4]);
    expect(parsed.rows[0]?.cells[0]?.text).toBe("R-001");
  });

  it("menolak workbook dengan sheet atau nama/urutan kolom yang tidak sesuai", async () => {
    const wrongSheet = await createWorkbookBytes({
      sheetName: "Sheet1",
      headers: HOUSEHOLD_HEADERS,
      rows: [["R-001", "Budi", "Aktif", ""]],
    });
    await expect(
      parseImportWorkbook(wrongSheet, "rumah_tangga"),
    ).rejects.toMatchObject({ code: "SHEET_TIDAK_DITEMUKAN" });

    const wrongHeaders = await createWorkbookBytes({
      sheetName: "Data Rumah",
      headers: ["Kode Rumah", "Nama", "Status", "Catatan"],
      rows: [["R-001", "Budi", "Aktif", ""]],
    });
    await expect(
      parseImportWorkbook(wrongHeaders, "rumah_tangga"),
    ).rejects.toMatchObject({ code: "KOLOM_TIDAK_SESUAI" });

    const reordered = await createWorkbookBytes({
      sheetName: "Data Rumah",
      headers: ["Nama Kepala Keluarga", "Kode Rumah", "Status", "Catatan"],
      rows: [["Budi", "R-001", "Aktif", ""]],
    });
    await expect(
      parseImportWorkbook(reordered, "rumah_tangga"),
    ).rejects.toMatchObject({ code: "KOLOM_TIDAK_SESUAI" });

    const extraHeader = await createWorkbookBytes({
      sheetName: "Data Rumah",
      headers: [...HOUSEHOLD_HEADERS, "Kolom Lain"],
      rows: [["R-001", "Budi", "Aktif", "", "x"]],
    });
    await expect(
      parseImportWorkbook(extraHeader, "rumah_tangga"),
    ).rejects.toMatchObject({ code: "KOLOM_TIDAK_SESUAI" });

    const wrongTypeSheet = await createWorkbookBytes({
      sheetName: "Iuran Bulanan",
      headers: MONTHLY_HEADERS,
      rows: [["Kebersihan", "20000", "2027-01", "2027-12", "Budi"]],
    });
    await expect(
      parseImportWorkbook(wrongTypeSheet, "rumah_tangga"),
    ).rejects.toMatchObject({ code: "SHEET_TIDAK_DITEMUKAN" });
  });

  it("menolak formula Excel pada data dan baris yang melebihi batas", async () => {
    const withFormula = await createWorkbookBytes({
      sheetName: "Data Rumah",
      headers: HOUSEHOLD_HEADERS,
      rows: [["R-001", { formula: '"Budi"', result: "Budi" }, "Aktif", ""]],
    });
    await expect(
      parseImportWorkbook(withFormula, "rumah_tangga"),
    ).rejects.toMatchObject({ code: "FORMULA_DITOLAK" });

    const tooManyRows = await createWorkbookBytes({
      sheetName: "Data Rumah",
      headers: HOUSEHOLD_HEADERS,
      rows: Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, index) => [
        `R-${index + 1}`,
        "Nama",
        "Aktif",
        "",
      ]),
    });
    await expect(
      parseImportWorkbook(tooManyRows, "rumah_tangga"),
    ).rejects.toMatchObject({ code: "BARIS_TERLALU_BANYAK" });
  });

  it("menolak berkas rusak atau bukan xlsx", async () => {
    await expect(
      parseImportWorkbook(new Uint8Array([1, 2, 3, 4]), "rumah_tangga"),
    ).rejects.toBeInstanceOf(ImportFileError);

    const corruptZip = new Uint8Array([
      0x50,
      0x4b,
      0x03,
      0x04,
      ...new TextEncoder().encode("bukan workbook valid"),
    ]);
    await expect(
      parseImportWorkbook(corruptZip, "rumah_tangga"),
    ).rejects.toMatchObject({ code: "WORKBOOK_TIDAK_VALID" });
  });
});

describe("validasi baris data rumah tangga", () => {
  it("mendeteksi baris valid, nilai kosong/salah, dan duplikat dalam berkas", () => {
    const rows: RawImportRow[] = [
      rawRow(2, ["R-001", "Budi", "Aktif", ""]),
      rawRow(3, ["r-001", "Budi Lain", "Nonaktif", ""]),
      rawRow(4, ["", "Tanpa Kode", "Aktif", ""]),
      rawRow(5, ["R-002", "Siti", "Mungkin", ""]),
      rawRow(6, ["R-003", "Andi", "Aktif", "x".repeat(501)]),
      rawRow(7, ["R-004", "Rina", "Nonaktif", "Catatan"]),
      rawRow(8, [
        { kind: "date", text: "2026-12-20T00:00:00.000Z", number: null },
        "Nama",
        "Aktif",
        "",
      ]),
      rawRow(9, ["R-005", "Tono", "Aktif", "Catatan"], true),
      rawRow(10, ["R-006", "Lina", { kind: "boolean", text: "TRUE", number: null }, ""]),
    ];

    const results = validateHouseholdRows(rows, { existingCodes: new Set() });
    const byRow = new Map(results.map((row) => [row.rowNumber, row]));

    expect(byRow.get(2)).toMatchObject({
      status: "valid",
      data: { kode: "R-001", namaKepalaKeluarga: "Budi", isActive: true, catatan: null },
    });
    expect(byRow.get(3)).toMatchObject({ status: "duplicate" });
    expect(byRow.get(3)?.messages.join(" ")).toContain("baris 2");
    expect(byRow.get(4)).toMatchObject({ status: "invalid" });
    expect(byRow.get(4)?.messages.join(" ")).toContain("Kode Rumah wajib diisi");
    expect(byRow.get(5)?.status).toBe("invalid");
    expect(byRow.get(5)?.messages.join(" ")).toContain("Aktif");
    expect(byRow.get(6)?.status).toBe("invalid");
    expect(byRow.get(6)?.messages.join(" ")).toContain("maksimal 500");
    expect(byRow.get(7)).toMatchObject({
      status: "valid",
      data: { kode: "R-004", isActive: false, catatan: "Catatan" },
    });
    expect(byRow.get(8)?.status).toBe("invalid");
    expect(byRow.get(8)?.messages.join(" ")).toContain("teks biasa");
    expect(byRow.get(9)?.status).toBe("invalid");
    expect(byRow.get(9)?.messages.join(" ")).toContain("kolom di luar template");
    expect(byRow.get(10)?.status).toBe("invalid");

    expect(summarizeImportRows(results)).toEqual({
      totalRows: 9,
      validRows: 2,
      invalidRows: 6,
      duplicateRows: 1,
    });
  });

  it("mendeteksi kode yang sudah ada di database tanpa memperbarui data lama", () => {
    const results = validateHouseholdRows(
      [rawRow(2, ["R-001", "Budi Baru", "Nonaktif", ""])],
      { existingCodes: new Set(["r-001"]) },
    );
    expect(results[0]).toMatchObject({ status: "duplicate" });
    expect(results[0]?.data).toBeUndefined();
    expect(results[0]?.messages.join(" ")).toContain("sudah terdaftar");
  });
});

describe("validasi baris data iuran bulanan", () => {
  const collectors = [
    { id: "c1", nama: "Budi Santoso", email: "budi@kasrt.test" },
    { id: "c2", nama: "Siti Aminah", email: "siti@kasrt.test" },
    { id: "c3", nama: "Siti Aminah", email: "siti2@kasrt.test" },
  ];

  const baseContext = {
    existingNames: new Set(["kebersihan"]),
    collectors,
    currentMonth: "2026-12",
  };

  it("menerima baris valid dan menolak periode berjalan, nominal salah, dan format bulan salah", () => {
    const rows: RawImportRow[] = [
      rawRow(2, ["Keamanan", "20000", "2027-01", "2027-12", "Budi Santoso"]),
      rawRow(3, ["Satpam", numberCell(12500), "2027-01", "2027-02", "siti@kasrt.test"]),
      rawRow(4, ["Kebersihan", "20000", "2027-01", "2027-12", "Budi Santoso"]),
      rawRow(5, ["KEAMANAN", "15000", "2027-01", "2027-03", "budi@kasrt.test"]),
      rawRow(6, ["Sampah", "0", "2027-01", "2027-12", "Budi Santoso"]),
      rawRow(7, ["Sampah", "20.000", "2027-01", "2027-12", "Budi Santoso"]),
      rawRow(8, ["Sampah", "20000", "2026-12", "2027-12", "Budi Santoso"]),
      rawRow(9, ["Sampah", "20000", "2027-05", "2027-01", "Budi Santoso"]),
      rawRow(10, ["Sampah", "20000", "2027-1", "2027-12", "Budi Santoso"]),
      rawRow(11, ["Sampah", "20000", "2027-01", "2032-01", "Budi Santoso"]),
      rawRow(12, ["Sampah", "20000", "2027-01", "2027-12", "Siti Aminah"]),
      rawRow(13, ["Sampah", "20000", "2027-01", "2027-12", "Tidak Ada"]),
      rawRow(14, ["Sampah", "", "2027-01", "2027-12", "Budi Santoso"]),
      rawRow(15, ["Sampah", "20000", "2027-01", "2027-12", "Budi Santoso"], true),
      rawRow(16, ["Sampah", numberCell(20000.5), "2027-01", "2027-12", "Budi Santoso"]),
    ];

    const results = validateMonthlyRows(rows, baseContext);
    const byRow = new Map(results.map((row) => [row.rowNumber, row]));

    expect(byRow.get(2)).toMatchObject({
      status: "valid",
      data: {
        nama: "Keamanan",
        nominalPerBulan: 20000,
        bulanMulai: "2027-01",
        bulanSelesai: "2027-12",
        collectorId: "c1",
      },
    });
    expect(byRow.get(3)).toMatchObject({
      status: "valid",
      data: { nama: "Satpam", nominalPerBulan: 12500, collectorId: "c2" },
    });
    expect(byRow.get(4)?.status).toBe("duplicate");
    expect(byRow.get(4)?.messages.join(" ")).toContain("sudah terdaftar");
    expect(byRow.get(5)?.status).toBe("duplicate");
    expect(byRow.get(5)?.messages.join(" ")).toContain("baris 2");
    expect(byRow.get(6)?.status).toBe("invalid");
    expect(byRow.get(6)?.messages.join(" ")).toContain("di luar batas nominal");
    expect(byRow.get(7)?.status).toBe("invalid");
    expect(byRow.get(8)?.status).toBe("invalid");
    expect(byRow.get(8)?.messages.join(" ")).toContain("setelah bulan berjalan");
    expect(byRow.get(9)?.status).toBe("invalid");
    expect(byRow.get(9)?.messages.join(" ")).toContain("tidak boleh sebelum");
    expect(byRow.get(10)?.status).toBe("invalid");
    expect(byRow.get(11)?.status).toBe("invalid");
    expect(byRow.get(11)?.messages.join(" ")).toContain("maksimal 60");
    expect(byRow.get(12)?.status).toBe("invalid");
    expect(byRow.get(12)?.messages.join(" ")).toContain("lebih dari satu pengguna");
    expect(byRow.get(13)?.status).toBe("invalid");
    expect(byRow.get(13)?.messages.join(" ")).toContain("tidak ditemukan");
    expect(byRow.get(14)?.status).toBe("invalid");
    expect(byRow.get(15)?.status).toBe("invalid");
    expect(byRow.get(15)?.messages.join(" ")).toContain("kolom di luar template");
    expect(byRow.get(16)?.status).toBe("invalid");

    expect(inclusiveMonthCount("2027-01", "2027-12")).toBe(12);
    expect(inclusiveMonthCount("2027-12", "2028-02")).toBe(3);
  });
});

describe("izin ekspor dan impor berdasarkan peran", () => {
  it("membatasi definisi ekspor sesuai hak akses yang ada", () => {
    const ids = (roles: RoleCode[]) =>
      getAllowedExportDefinitions(roles).map((definition) => definition.id);

    expect(ids(["PETUGAS_PUNGUTAN"])).toEqual(["rumah_tangga"]);
    expect(ids(["BENDAHARA"])).toEqual([...EXPORT_TYPE_IDS]);
    expect(ids(["KETUA_RT"])).toEqual([...EXPORT_TYPE_IDS]);
    expect(ids(["SUPER_ADMIN"])).toEqual([...EXPORT_TYPE_IDS]);
  });

  it("tidak memberi Petugas Pungutan izin impor atau ekspor keuangan otomatis", () => {
    const ids = (roles: RoleCode[]) =>
      getAllowedImportDefinitions(roles).map((definition) => definition.id);

    expect(ids(["PETUGAS_PUNGUTAN"])).toEqual([]);
    expect(ids(["BENDAHARA"])).toEqual(["iuran_bulanan"]);
    expect(ids(["KETUA_RT"])).toEqual(["rumah_tangga", "iuran_bulanan"]);
    expect(ids(["SUPER_ADMIN"])).toEqual(["rumah_tangga", "iuran_bulanan"]);
  });

  it("menolak ekspor tanpa izin sebelum query database dan memvalidasi filter lebih dulu", async () => {
    const actor = (roles: RoleCode[]) => ({
      userId: "u-1",
      roles,
      name: "Pengguna",
    });

    for (const jenis of ["pembayaran", "laporan_keuangan", "buku_kas"]) {
      await expect(
        buildExportForActor({
          actor: actor(["PETUGAS_PUNGUTAN"]),
          jenis,
          rawFilters: {},
        }),
      ).rejects.toMatchObject({ code: "AKSES_DITOLAK" });
    }
    await expect(
      buildExportForActor({
        actor: actor(["PETUGAS_PUNGUTAN"]),
        jenis: "pengajuan",
        rawFilters: {},
      }),
    ).rejects.toMatchObject({ code: "AKSES_DITOLAK" });
    await expect(
      buildExportForActor({
        actor: actor(["SUPER_ADMIN"]),
        jenis: "tidak_ada",
        rawFilters: {},
      }),
    ).rejects.toBeInstanceOf(DataExportError);
    await expect(
      buildExportForActor({
        actor: actor(["SUPER_ADMIN"]),
        jenis: "tidak_ada",
        rawFilters: {},
      }),
    ).rejects.toMatchObject({ code: "JENIS_TIDAK_DIKENAL" });
    await expect(
      buildExportForActor({
        actor: actor(["SUPER_ADMIN"]),
        jenis: "pembayaran",
        rawFilters: { dari: "2026-02-01", sampai: "2026-01-01" },
      }),
    ).rejects.toMatchObject({ code: "FILTER_TIDAK_VALID" });
  });

  it("hanya mengizinkan impor untuk dua jenis data non-transaksi keuangan", () => {
    expect([...IMPORT_TYPE_IDS]).toEqual(["rumah_tangga", "iuran_bulanan"]);
    expect(IMPORT_DEFINITIONS.map((definition) => definition.id)).toEqual([
      "rumah_tangga",
      "iuran_bulanan",
    ]);
    for (const forbidden of NON_IMPORTABLE_FINANCE_TYPES) {
      expect(IMPORT_TYPE_IDS as readonly string[]).not.toContain(forbidden);
      expect(getImportDefinition(forbidden)).toBeUndefined();
    }
    expect(getImportDefinition("pembayaran")).toBeUndefined();
    expect(getImportDefinition("transaksi")).toBeUndefined();
    expect(getImportDefinition("buku_kas")).toBeUndefined();
  });
});

describe("kolom ekspor yang diizinkan", () => {
  it("tidak pernah menyertakan kolom rahasia atau kredensial pada semua jenis ekspor", () => {
    for (const jenis of EXPORT_TYPE_IDS) {
      for (const headers of [
        EXPORT_COLUMNS[jenis].map((column) => column.header),
        getExportColumns(jenis, ["PETUGAS_PUNGUTAN"]).map((column) => column.header),
        getExportColumns(jenis, ["SUPER_ADMIN"]).map((column) => column.header),
      ]) {
        for (const header of headers) {
          expect(header).not.toMatch(FORBIDDEN_EXPORT_HEADER_PATTERN);
        }
        const joined = headers.join(" ");
        expect(joined).not.toMatch(/password|kata sandi|hash|secret|token|sesi/i);
      }
    }
  });

  it("menyembunyikan catatan internal rumah dari peran tanpa households:manage", () => {
    const petugasKeys = getExportColumns("rumah_tangga", [
      "PETUGAS_PUNGUTAN",
    ]).map((column) => column.key);
    const bendaharaKeys = getExportColumns("rumah_tangga", ["BENDAHARA"]).map(
      (column) => column.key,
    );
    const ketuaKeys = getExportColumns("rumah_tangga", ["KETUA_RT"]).map(
      (column) => column.key,
    );
    const adminKeys = getExportColumns("rumah_tangga", ["SUPER_ADMIN"]).map(
      (column) => column.key,
    );

    expect(petugasKeys).not.toContain("catatan");
    expect(bendaharaKeys).not.toContain("catatan");
    expect(ketuaKeys).toContain("catatan");
    expect(adminKeys).toContain("catatan");
    expect(petugasKeys).toEqual(["kode", "namaKepalaKeluarga", "status", "createdAt", "updatedAt"]);
  });

  it("membangun workbook ekspor dengan header terbatas dan format Rupiah/tanggal", async () => {
    const generatedAt = new Date("2026-06-01T05:00:00.000Z");
    const columns = getExportColumns("rumah_tangga", ["PETUGAS_PUNGUTAN"]);
    const buffer = await buildExportWorkbook({
      jenis: "rumah_tangga",
      sheetName: "Data Rumah",
      jenisLabel: "Data rumah tangga",
      columns,
      rows: [
        {
          kode: "R-001",
          namaKepalaKeluarga: "Budi",
          status: "Aktif",
          createdAt: new Date("2026-01-01T05:00:00.000Z"),
          updatedAt: new Date("2026-01-02T05:00:00.000Z"),
        },
      ],
      generatedAt,
      generatedBy: "Petugas",
      filterDescription: "Tanpa filter",
    });
    const workbook = await loadWorkbook(buffer);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Data Rumah",
      "Informasi",
    ]);
    const sheet = workbook.getWorksheet("Data Rumah")!;
    const headers = columns.map(
      (_, index) => sheet.getRow(1).getCell(index + 1).value,
    );
    expect(headers).toEqual(columns.map((column) => column.header));
    expect(headers).not.toContain("Catatan Internal");
    expect(sheet.getRow(2).getCell(1).value).toBe("R-001");
    expect(sheet.getRow(2).getCell(3).value).toBe("Aktif");

    const financeBuffer = await buildExportWorkbook({
      jenis: "laporan_keuangan",
      sheetName: "Transaksi",
      jenisLabel: "Laporan pemasukan & pengeluaran",
      columns: getExportColumns("laporan_keuangan", ["SUPER_ADMIN"]),
      rows: [
        {
          tanggal: "2026-06-01",
          jenis: "Pemasukan",
          kategori: "Pemasukan Lain",
          keterangan: "Donasi",
          nominal: 50000,
          statusPublikasi: "Publik",
        },
      ],
      generatedAt,
      generatedBy: "Admin",
      filterDescription: "Juni 2026",
      financeReport: {
        periodLabel: "Juni 2026",
        totalIncome: 50000,
        totalExpense: 0,
        balance: 50000,
        breakdown: [
          {
            category: "pemasukan_lain",
            label: "Pemasukan Lain",
            type: "income",
            total: 50000,
          },
        ],
      },
    });
    const financeWorkbook = await loadWorkbook(financeBuffer);
    expect(financeWorkbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Transaksi",
      "Ringkasan",
      "Per Kategori",
      "Informasi",
    ]);
    const financeSheet = financeWorkbook.getWorksheet("Transaksi")!;
    const nominalCell = financeSheet.getRow(2).getCell(5);
    expect(nominalCell.value).toBe(50000);
    expect(nominalCell.numFmt).toBe('"Rp"#,##0');
  });
});

describe("filter ekspor dan token pratinjau", () => {
  const now = new Date("2026-12-20T03:04:00.000Z");

  it("memvalidasi filter tanggal, tahun, dan bulan di server", () => {
    expect(
      resolveExportFilters(
        "pembayaran",
        { dari: "2026-01-01", sampai: "2026-01-31" },
        now,
      ),
    ).toMatchObject({
      ok: true,
      description: "Tanggal 2026-01-01 s.d. 2026-01-31",
      isEmpty: false,
    });
    expect(
      resolveExportFilters("pembayaran", { dari: "2026-02-30" }, now),
    ).toMatchObject({ ok: false });
    expect(
      resolveExportFilters(
        "pembayaran",
        { dari: "2026-02-01", sampai: "2026-01-01" },
        now,
      ),
    ).toMatchObject({ ok: false });
    expect(
      resolveExportFilters("laporan_keuangan", { tahun: "1999" }, now),
    ).toMatchObject({ ok: false });
    expect(
      resolveExportFilters("laporan_keuangan", { tahun: "2026", bulan: "13" }, now),
    ).toMatchObject({ ok: false });
    expect(resolveExportFilters("laporan_keuangan", {}, now)).toMatchObject({
      ok: true,
      description: "Tahun 2026 (Januari–Desember)",
      filters: { tahun: 2026, bulan: null },
    });
    expect(
      resolveExportFilters("rumah_tangga", { tahun: "sembarang", dari: "x" }, now),
    ).toMatchObject({ ok: true, description: "Tanpa filter", isEmpty: true });
    expect(getExportDefinition("tidak_ada")).toBeUndefined();
  });

  it("membuat nama berkas .xlsx yang jelas dengan stempel waktu Jakarta", () => {
    const name = buildExportFileName("buku_kas", now);
    expect(name).toBe("KasRT-Ringkasan-Buku-Kas-20261220-1004.xlsx");
    expect(EXCEL_MIME_TYPE).toContain("spreadsheetml");
  });

  it("mengikat token pratinjau ke aktor, jenis, isi berkas, dan masa berlaku", () => {
    const fileHash = hashImportFile(new Uint8Array([1, 2, 3]));
    const expected = {
      actorId: "actor-1",
      jenis: "rumah_tangga" as ImportType,
      fileHash,
    };
    const token = createPreviewToken(expected, 1_000, 1_000);

    const valid = verifyPreviewToken(token, expected, 1_500);
    expect(valid.ok).toBe(true);

    expect(
      verifyPreviewToken(token, { ...expected, actorId: "actor-2" }, 1_500),
    ).toMatchObject({ ok: false, reason: "mismatch" });
    expect(
      verifyPreviewToken(token, { ...expected, jenis: "iuran_bulanan" }, 1_500),
    ).toMatchObject({ ok: false, reason: "mismatch" });
    expect(
      verifyPreviewToken(
        token,
        { ...expected, fileHash: hashImportFile(new Uint8Array([9, 9, 9])) },
        1_500,
      ),
    ).toMatchObject({ ok: false, reason: "mismatch" });
    expect(verifyPreviewToken(token, expected, 2_000)).toMatchObject({
      ok: false,
      reason: "expired",
    });
    expect(
      verifyPreviewToken(`${token}x`, expected, 1_500),
    ).toMatchObject({ ok: false, reason: "signature" });
    expect(verifyPreviewToken("bukan-token", expected, 1_500)).toMatchObject({
      ok: false,
      reason: "format",
    });
  });
});
