export type CashType = "income" | "expense";
export type CashCategory =
  | "pungutan_rt"
  | "pemasukan_lain"
  | "pengeluaran_operasional"
  | "pengeluaran_kegiatan_rt";

export const CASH_TYPE_LABELS: Record<CashType, string> = {
  income: "Pemasukan",
  expense: "Pengeluaran",
};

export const CASH_CATEGORIES: Record<
  CashCategory,
  { label: string; type: CashType; systemOnly: boolean }
> = {
  pungutan_rt: {
    label: "Pungutan RT",
    type: "income",
    systemOnly: true,
  },
  pemasukan_lain: {
    label: "Pemasukan Lain",
    type: "income",
    systemOnly: false,
  },
  pengeluaran_operasional: {
    label: "Pengeluaran Operasional",
    type: "expense",
    systemOnly: false,
  },
  pengeluaran_kegiatan_rt: {
    label: "Pengeluaran Kegiatan RT",
    type: "expense",
    systemOnly: false,
  },
};

export function isCashType(value: unknown): value is CashType {
  return value === "income" || value === "expense";
}

export function isCashCategory(value: unknown): value is CashCategory {
  return typeof value === "string" && value in CASH_CATEGORIES;
}

export function cashCategoryLabel(category: string): string {
  return isCashCategory(category) ? CASH_CATEGORIES[category].label : category;
}

export function isManualCategoryAllowed(
  type: CashType,
  category: string,
): category is CashCategory {
  if (!isCashCategory(category)) return false;
  const meta = CASH_CATEGORIES[category];
  return meta.type === type && !meta.systemOnly;
}

export function manualCategoriesForType(type: CashType): CashCategory[] {
  return (Object.keys(CASH_CATEGORIES) as CashCategory[]).filter(
    (category) => isManualCategoryAllowed(type, category),
  );
}

export interface CashBalanceTotals {
  totalIncome: number;
  totalExpense: number;
  balance: number;
}

function assertSafeAmount(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} tidak valid.`);
  }
}

/**
 * Saldo kas selalu = pemasukan sah - pengeluaran sah. Tidak ada saldo manual.
 */
export function deriveCashBalance(input: {
  totalIncome: number;
  totalExpense: number;
}): CashBalanceTotals {
  assertSafeAmount(input.totalIncome, "Total pemasukan");
  assertSafeAmount(input.totalExpense, "Total pengeluaran");
  const balance = input.totalIncome - input.totalExpense;
  if (!Number.isSafeInteger(balance)) {
    throw new Error("Saldo kas di luar batas nominal yang aman.");
  }
  return {
    totalIncome: input.totalIncome,
    totalExpense: input.totalExpense,
    balance,
  };
}

export interface TransactionLikeForSummary {
  type: string;
  amount: number;
  voidedAt?: Date | null;
}

/**
 * Ringkasan transaksi sah: transaksi yang di-void tidak dihitung.
 */
export function summarizeValidTransactions(
  rows: readonly TransactionLikeForSummary[],
): CashBalanceTotals {
  let totalIncome = 0;
  let totalExpense = 0;

  for (const row of rows) {
    if (row.voidedAt) continue;
    if (!Number.isSafeInteger(row.amount) || row.amount <= 0) {
      throw new Error("Nominal transaksi tidak valid.");
    }
    if (row.type === "income") {
      totalIncome += row.amount;
    } else if (row.type === "expense") {
      totalExpense += row.amount;
    } else {
      throw new Error("Jenis transaksi tidak dikenal.");
    }
    if (!Number.isSafeInteger(totalIncome) || !Number.isSafeInteger(totalExpense)) {
      throw new Error("Total transaksi di luar batas nominal yang aman.");
    }
  }

  return deriveCashBalance({ totalIncome, totalExpense });
}

export function isTransactionReversible(input: {
  voidedAt: Date | null;
  settlementId: string | null;
}): boolean {
  return input.voidedAt === null && input.settlementId === null;
}

/**
 * Bukti transaksi boleh diakses publik hanya jika transaksinya ditandai publik
 * dan belum dibatalkan. Akses internal selalu memerlukan izin finance:view.
 */
export function canPubliclyAccessAttachment(input: {
  isPublic: boolean;
  voidedAt: Date | null;
}): boolean {
  return input.isPublic && input.voidedAt === null;
}

export const ALLOWED_ATTACHMENT_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
} as const;

export type AllowedAttachmentType = keyof typeof ALLOWED_ATTACHMENT_TYPES;

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

export function isAllowedAttachmentType(
  value: string,
): value is AllowedAttachmentType {
  return value in ALLOWED_ATTACHMENT_TYPES;
}

function bytesStartWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

/**
 * Memeriksa signature biner agar tipe berkas tidak hanya bergantung pada
 * header Content-Type dari browser.
 */
export function detectAttachmentType(
  bytes: Uint8Array,
): AllowedAttachmentType | null {
  if (bytesStartWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (
    bytesStartWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytesStartWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "application/pdf";
  }
  return null;
}

/**
 * Tanggal kalender Asia/Jakarta dalam format YYYY-MM-DD untuk nilai default
 * formulir tanggal transaksi.
 */
export function todayJakarta(now: Date): string {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new Error("Waktu tidak valid.");
  }
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
