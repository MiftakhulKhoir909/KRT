import { hasPermission, type Permission, type RoleCode } from "@/features/auth/roles";

/** Batas ukuran berkas impor (.xlsx) agar resource server tidak disalahgunakan. */
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
/** Batas jumlah baris data yang boleh diproses dalam satu impor. */
export const MAX_IMPORT_ROWS = 1000;
/** Batas rentang bulan untuk satu baris iuran bulanan yang diimpor. */
export const MAX_MONTHS_PER_IMPORT_ROW = 60;
/** Batas total periode bulanan yang dibuat dalam satu kali impor. */
export const MAX_TOTAL_PERIODS_PER_IMPORT = 240;
/** Masa berlaku token pratinjau sebelum pengguna harus mengunggah ulang. */
export const IMPORT_PREVIEW_TTL_MS = 30 * 60 * 1000;

export const ALLOWED_IMPORT_EXTENSION = ".xlsx";
export const IMPORT_ACCEPT =
  ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const EXCEL_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const EXPORT_TYPE_IDS = [
  "rumah_tangga",
  "iuran_bulanan",
  "kewajiban_iuran",
  "pembayaran",
  "pengajuan",
  "laporan_keuangan",
  "buku_kas",
] as const;

export type ExportType = (typeof EXPORT_TYPE_IDS)[number];

export type ExportFilterMode =
  | "none"
  | "year_optional"
  | "date_range"
  | "year_month";

export interface ExportDefinition {
  id: ExportType;
  label: string;
  description: string;
  permission: Permission;
  sheetName: string;
  filterMode: ExportFilterMode;
  dateLabel?: string;
}

export const EXPORT_DEFINITIONS: readonly ExportDefinition[] = [
  {
    id: "rumah_tangga",
    label: "Data rumah tangga",
    description:
      "Daftar rumah/keluarga beserta status aktif. Catatan internal hanya disertakan untuk peran yang berwenang mengelola data rumah.",
    permission: "households:view",
    sheetName: "Data Rumah",
    filterMode: "none",
  },
  {
    id: "iuran_bulanan",
    label: "Data iuran bulanan",
    description:
      "Data induk iuran bulanan, nominal, rentang bulan, petugas pemungut, dan jumlah periode.",
    permission: "collections:configure",
    sheetName: "Iuran Bulanan",
    filterMode: "none",
  },
  {
    id: "kewajiban_iuran",
    label: "Daftar kewajiban iuran",
    description:
      "Kewajiban rumah per periode iuran beserta nominal tagihan, total dibayar sah, sisa, dan status pembayaran.",
    permission: "collections:configure",
    sheetName: "Kewajiban Iuran",
    filterMode: "year_optional",
    dateLabel: "Tahun mulai periode",
  },
  {
    id: "pembayaran",
    label: "Riwayat pembayaran",
    description:
      "Seluruh catatan pembayaran termasuk yang sudah dibatalkan (void), tanpa data kredensial pengguna.",
    permission: "finance:view",
    sheetName: "Riwayat Pembayaran",
    filterMode: "date_range",
    dateLabel: "Tanggal pembayaran dicatat",
  },
  {
    id: "pengajuan",
    label: "Riwayat pengajuan & persetujuan",
    description:
      "Riwayat pengajuan hasil pungutan, pemeriksaan, penolakan, dan penyelesaian. Hanya untuk peran pemeriksa.",
    permission: "submissions:review",
    sheetName: "Pengajuan",
    filterMode: "date_range",
    dateLabel: "Tanggal mulai periode",
  },
  {
    id: "laporan_keuangan",
    label: "Laporan pemasukan & pengeluaran",
    description:
      "Rincian transaksi sah pada periode terpilih beserta ringkasan pemasukan, pengeluaran, dan saldo.",
    permission: "finance:view",
    sheetName: "Transaksi",
    filterMode: "year_month",
  },
  {
    id: "buku_kas",
    label: "Ringkasan Buku Kas",
    description:
      "Saldo terkini, total pemasukan/pengeluaran sah, arus kas bulanan, dan rincian per kategori.",
    permission: "finance:view",
    sheetName: "Ringkasan",
    filterMode: "year_month",
  },
];

export function getExportDefinition(id: string): ExportDefinition | undefined {
  return EXPORT_DEFINITIONS.find((definition) => definition.id === id);
}

export function getAllowedExportDefinitions(
  roles: readonly RoleCode[],
): ExportDefinition[] {
  return EXPORT_DEFINITIONS.filter((definition) =>
    hasPermission(roles, definition.permission),
  );
}

export const IMPORT_TYPE_IDS = ["rumah_tangga", "iuran_bulanan"] as const;

export type ImportType = (typeof IMPORT_TYPE_IDS)[number];

export interface ImportInstruction {
  kolom: string;
  wajib: string;
  keterangan: string;
  contoh: string;
}

export interface ImportDefinition {
  id: ImportType;
  label: string;
  description: string;
  permission: Permission;
  sheetName: string;
  exampleSheetName: string;
  headers: readonly string[];
  exampleRows: readonly (readonly string[])[];
  instructions: readonly ImportInstruction[];
  notes: readonly string[];
  templateFileName: string;
}

export const IMPORT_DEFINITIONS: readonly ImportDefinition[] = [
  {
    id: "rumah_tangga",
    label: "Data rumah tangga",
    description:
      "Menambahkan rumah/keluarga baru berdasarkan Kode Rumah unik. Data yang sudah ada tidak diubah otomatis.",
    permission: "households:manage",
    sheetName: "Data Rumah",
    exampleSheetName: "Contoh Rumah",
    headers: ["Kode Rumah", "Nama Kepala Keluarga", "Status", "Catatan"],
    exampleRows: [
      ["R-001", "Budi Santoso", "Aktif", "Contoh catatan opsional"],
      ["R-002", "Siti Aminah", "Nonaktif", ""],
    ],
    instructions: [
      {
        kolom: "Kode Rumah",
        wajib: "Wajib",
        keterangan:
          "Identifier unik rumah, teks maksimal 50 karakter. Tidak boleh sama dengan kode yang sudah ada di aplikasi.",
        contoh: "R-001",
      },
      {
        kolom: "Nama Kepala Keluarga",
        wajib: "Opsional",
        keterangan: "Teks maksimal 150 karakter. Kosongkan jika tidak diketahui.",
        contoh: "Budi Santoso",
      },
      {
        kolom: "Status",
        wajib: "Wajib",
        keterangan: 'Isi dengan "Aktif" atau "Nonaktif".',
        contoh: "Aktif",
      },
      {
        kolom: "Catatan",
        wajib: "Opsional",
        keterangan:
          "Catatan internal singkat maksimal 500 karakter. Tidak ditampilkan di halaman publik.",
        contoh: "Contoh catatan opsional",
      },
    ],
    notes: [
      'Jangan mengubah nama kolom maupun nama sheet "Data Rumah".',
      "Sheet Contoh hanya untuk ilustrasi dan tidak ikut diimpor.",
      "Baris dengan Kode Rumah yang sudah ada ditandai sebagai duplikat dan tidak memperbarui data lama.",
      "Rumah aktif yang berhasil diimpor otomatis mengikuti periode iuran bulanan aktif yang belum terkunci sesuai aturan aplikasi.",
      "Impor tidak menghapus atau menonaktifkan data yang sudah ada.",
    ],
    templateFileName: "Template-Import-Rumah-Tangga-KasRT.xlsx",
  },
  {
    id: "iuran_bulanan",
    label: "Data iuran bulanan",
    description:
      "Membuat iuran bulanan baru untuk periode yang belum berjalan. Perubahan pada periode yang sudah berjalan tidak diizinkan.",
    permission: "collections:configure",
    sheetName: "Iuran Bulanan",
    exampleSheetName: "Contoh Iuran",
    headers: [
      "Nama Iuran",
      "Nominal",
      "Bulan Mulai",
      "Bulan Berakhir",
      "Petugas Pemungutan",
    ],
    exampleRows: [
      ["Kebersihan", "20000", "2027-01", "2027-12", "Budi Santoso"],
      ["Keamanan", "15000", "2027-01", "2027-06", "petugas@kasrt.test"],
    ],
    instructions: [
      {
        kolom: "Nama Iuran",
        wajib: "Wajib",
        keterangan:
          "Nama iuran maksimal 150 karakter dan belum terdaftar di aplikasi (tanpa membedakan kapitalisasi).",
        contoh: "Kebersihan",
      },
      {
        kolom: "Nominal",
        wajib: "Wajib",
        keterangan:
          "Nominal Rupiah per bulan berupa angka bulat lebih dari 0, tanpa titik/koma pemisah ribuan.",
        contoh: "20000",
      },
      {
        kolom: "Bulan Mulai",
        wajib: "Wajib",
        keterangan:
          "Format YYYY-MM dan harus setelah bulan berjalan (Asia/Jakarta) agar tidak mengubah periode yang sudah berjalan.",
        contoh: "2027-01",
      },
      {
        kolom: "Bulan Berakhir",
        wajib: "Wajib",
        keterangan:
          "Format YYYY-MM, tidak boleh sebelum Bulan Mulai. Rentang maksimal 60 bulan per baris.",
        contoh: "2027-12",
      },
      {
        kolom: "Petugas Pemungutan",
        wajib: "Wajib",
        keterangan:
          "Nama atau email petugas aktif dengan peran Petugas Pungutan. Jika nama lebih dari satu pengguna, gunakan email.",
        contoh: "Budi Santoso",
      },
    ],
    notes: [
      'Jangan mengubah nama kolom maupun nama sheet "Iuran Bulanan".',
      "Sheet Contoh hanya untuk ilustrasi dan tidak ikut diimpor.",
      "Setiap baris membuat satu iuran bulanan beserta periode bulanan berstatus Aktif dan kewajiban untuk seluruh rumah aktif.",
      "Iuran dengan nama yang sudah ada ditandai sebagai duplikat dan tidak mengubah data lama.",
      "Periode berjalan (bulan ini atau sebelumnya) tidak dapat dibuat melalui impor.",
    ],
    templateFileName: "Template-Import-Iuran-Bulanan-KasRT.xlsx",
  },
];

export function getImportDefinition(id: string): ImportDefinition | undefined {
  return IMPORT_DEFINITIONS.find((definition) => definition.id === id);
}

export function getAllowedImportDefinitions(
  roles: readonly RoleCode[],
): ImportDefinition[] {
  return IMPORT_DEFINITIONS.filter((definition) =>
    hasPermission(roles, definition.permission),
  );
}

export function canAccessDataManagement(roles: readonly RoleCode[]): boolean {
  return (
    getAllowedExportDefinitions(roles).length > 0 ||
    getAllowedImportDefinitions(roles).length > 0
  );
}

/**
 * Jenis data keuangan/transaksi yang hanya boleh diekspor, tidak pernah diimpor.
 * Daftar ini dipakai untuk pesan penolakan yang eksplisit di server.
 */
export const NON_IMPORTABLE_FINANCE_TYPES = [
  "pembayaran",
  "pengajuan",
  "settlement",
  "buku_kas",
  "laporan_keuangan",
] as const;
