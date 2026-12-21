import { hasPermission, type RoleCode } from "@/features/auth/roles";

import type { ExportType } from "./catalog";

export type ExportColumnType =
  | "text"
  | "integer"
  | "currency"
  | "date"
  | "datetime";

export interface ExportColumn {
  key: string;
  header: string;
  type: ExportColumnType;
  width?: number;
}

const HOUSEHOLD_BASE_COLUMNS: readonly ExportColumn[] = [
  { key: "kode", header: "Kode Rumah", type: "text", width: 18 },
  { key: "namaKepalaKeluarga", header: "Nama Kepala Keluarga", type: "text", width: 30 },
  { key: "status", header: "Status", type: "text", width: 14 },
];

const HOUSEHOLD_INTERNAL_COLUMN: ExportColumn = {
  key: "catatan",
  header: "Catatan Internal",
  type: "text",
  width: 40,
};

const HOUSEHOLD_TIMESTAMP_COLUMNS: readonly ExportColumn[] = [
  { key: "createdAt", header: "Dibuat Pada", type: "datetime", width: 20 },
  { key: "updatedAt", header: "Diperbarui Pada", type: "datetime", width: 20 },
];

export const EXPORT_COLUMNS: Record<ExportType, readonly ExportColumn[]> = {
  rumah_tangga: [
    ...HOUSEHOLD_BASE_COLUMNS,
    ...HOUSEHOLD_TIMESTAMP_COLUMNS,
  ],
  iuran_bulanan: [
    { key: "nama", header: "Nama Iuran", type: "text", width: 30 },
    { key: "nominalPerBulan", header: "Nominal per Bulan", type: "currency", width: 18 },
    { key: "bulanMulai", header: "Bulan Mulai", type: "text", width: 14 },
    { key: "bulanSelesai", header: "Bulan Berakhir", type: "text", width: 14 },
    { key: "petugas", header: "Petugas Pemungut", type: "text", width: 26 },
    { key: "jumlahPeriode", header: "Jumlah Periode", type: "integer", width: 16 },
    { key: "status", header: "Status", type: "text", width: 12 },
    { key: "createdAt", header: "Dibuat Pada", type: "datetime", width: 20 },
  ],
  kewajiban_iuran: [
    { key: "kodeRumah", header: "Kode Rumah", type: "text", width: 16 },
    { key: "namaKepalaKeluarga", header: "Nama Kepala Keluarga", type: "text", width: 28 },
    { key: "jenisIuran", header: "Jenis Iuran", type: "text", width: 26 },
    { key: "periode", header: "Periode", type: "text", width: 20 },
    { key: "tanggalMulai", header: "Tanggal Mulai", type: "date", width: 14 },
    { key: "tanggalSelesai", header: "Tanggal Selesai", type: "date", width: 14 },
    { key: "statusKewajiban", header: "Status Kewajiban", type: "text", width: 18 },
    { key: "nominalKewajiban", header: "Nominal Tagihan", type: "currency", width: 18 },
    { key: "totalDibayar", header: "Total Dibayar", type: "currency", width: 18 },
    { key: "sisa", header: "Sisa Tagihan", type: "currency", width: 18 },
    { key: "statusPembayaran", header: "Status Pembayaran", type: "text", width: 18 },
    { key: "alasanPengecualian", header: "Alasan Pengecualian", type: "text", width: 30 },
  ],
  pembayaran: [
    { key: "tanggalBayar", header: "Tanggal Pembayaran", type: "datetime", width: 20 },
    { key: "jenisIuran", header: "Jenis Iuran", type: "text", width: 26 },
    { key: "periode", header: "Periode", type: "text", width: 20 },
    { key: "kodeRumah", header: "Kode Rumah", type: "text", width: 16 },
    { key: "namaKepalaKeluarga", header: "Nama Kepala Keluarga", type: "text", width: 28 },
    { key: "nominal", header: "Nominal", type: "currency", width: 16 },
    { key: "status", header: "Status", type: "text", width: 14 },
    { key: "dicatatOleh", header: "Dicatat Oleh", type: "text", width: 24 },
    { key: "dibatalkanOleh", header: "Dibatalkan Oleh", type: "text", width: 24 },
    { key: "tanggalPembatalan", header: "Tanggal Pembatalan", type: "datetime", width: 20 },
    { key: "alasanPembatalan", header: "Alasan Pembatalan", type: "text", width: 36 },
  ],
  pengajuan: [
    { key: "jenisIuran", header: "Jenis Iuran", type: "text", width: 26 },
    { key: "periode", header: "Periode", type: "text", width: 20 },
    { key: "tanggalMulai", header: "Tanggal Mulai Periode", type: "date", width: 16 },
    { key: "tanggalSelesai", header: "Tanggal Selesai Periode", type: "date", width: 16 },
    { key: "status", header: "Status Pengajuan", type: "text", width: 18 },
    { key: "diajukanOleh", header: "Diajukan Oleh", type: "text", width: 24 },
    { key: "tanggalDiajukan", header: "Tanggal Diajukan", type: "datetime", width: 20 },
    { key: "diperiksaOleh", header: "Diperiksa Oleh", type: "text", width: 24 },
    { key: "tanggalDiperiksa", header: "Tanggal Diperiksa", type: "datetime", width: 20 },
    { key: "alasanPenolakan", header: "Alasan Penolakan", type: "text", width: 34 },
    { key: "tanggalPenyelesaian", header: "Tanggal Penyelesaian", type: "datetime", width: 20 },
    { key: "diselesaikanOleh", header: "Diselesaikan Oleh", type: "text", width: 24 },
    { key: "nominalPenyelesaian", header: "Nominal Penyelesaian", type: "currency", width: 20 },
  ],
  laporan_keuangan: [
    { key: "tanggal", header: "Tanggal Transaksi", type: "date", width: 16 },
    { key: "jenis", header: "Jenis", type: "text", width: 14 },
    { key: "kategori", header: "Kategori", type: "text", width: 26 },
    { key: "keterangan", header: "Keterangan", type: "text", width: 42 },
    { key: "nominal", header: "Nominal", type: "currency", width: 16 },
    { key: "statusPublikasi", header: "Status Publikasi", type: "text", width: 16 },
  ],
  buku_kas: [
    { key: "keterangan", header: "Keterangan", type: "text", width: 36 },
    { key: "nilai", header: "Nilai", type: "currency", width: 20 },
  ],
};

/**
 * Kolom ekspor yang diizinkan untuk peran tertentu. Catatan internal rumah
 * hanya disertakan jika pengguna memiliki households:manage.
 */
export function getExportColumns(
  jenis: ExportType,
  roles: readonly RoleCode[],
): ExportColumn[] {
  if (jenis === "rumah_tangga") {
    if (hasPermission(roles, "households:manage")) {
      return [
        ...HOUSEHOLD_BASE_COLUMNS,
        HOUSEHOLD_INTERNAL_COLUMN,
        ...HOUSEHOLD_TIMESTAMP_COLUMNS,
      ];
    }
    return [...HOUSEHOLD_BASE_COLUMNS, ...HOUSEHOLD_TIMESTAMP_COLUMNS];
  }
  return [...EXPORT_COLUMNS[jenis]];
}

export const FORBIDDEN_EXPORT_HEADER_PATTERN =
  /password|kata\s*sandi|hash|secret|token|sesi|email|kredensial|connection/i;
