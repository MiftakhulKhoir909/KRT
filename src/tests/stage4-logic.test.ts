import { describe, expect, it } from "vitest";

import {
  ALLOWED_ATTACHMENT_TYPES,
  CASH_CATEGORIES,
  MAX_ATTACHMENT_BYTES,
  canPubliclyAccessAttachment,
  cashCategoryLabel,
  deriveCashBalance,
  detectAttachmentType,
  isAllowedAttachmentType,
  isCashCategory,
  isCashType,
  isManualCategoryAllowed,
  isTransactionReversible,
  manualCategoriesForType,
  summarizeValidTransactions,
  todayJakarta,
} from "@/features/finance/logic";
import {
  manualCorrectionSchema,
  manualTransactionFormSchema,
  parsePublicationForm,
  parseSettlementCorrectionForm,
  parseSettlementForm,
  parseVoidTransactionForm,
  publicationSchema,
  settlementCorrectionSchema,
  voidTransactionSchema,
} from "@/features/finance/schemas";

describe("logika saldo dan transaksi kas", () => {
  it("menghitung saldo selalu dari pemasukan sah dikurangi pengeluaran sah", () => {
    expect(deriveCashBalance({ totalIncome: 150_000, totalExpense: 40_000 })).toEqual({
      totalIncome: 150_000,
      totalExpense: 40_000,
      balance: 110_000,
    });
    expect(deriveCashBalance({ totalIncome: 10_000, totalExpense: 25_000 }).balance).toBe(
      -15_000,
    );
  });

  it("menolak nominal negatif, pecahan, atau tidak aman", () => {
    expect(() => deriveCashBalance({ totalIncome: -1, totalExpense: 0 })).toThrow();
    expect(() => deriveCashBalance({ totalIncome: 1.5, totalExpense: 0 })).toThrow();
    expect(() =>
      deriveCashBalance({ totalIncome: Number.MAX_SAFE_INTEGER, totalExpense: 0 }),
    ).not.toThrow();
    expect(() =>
      deriveCashBalance({ totalIncome: Number.MAX_SAFE_INTEGER, totalExpense: -1 }),
    ).toThrow();
  });

  it("mengabaikan transaksi dibatalkan saat meringkas transaksi sah", () => {
    const summary = summarizeValidTransactions([
      { type: "income", amount: 100_000, voidedAt: null },
      { type: "income", amount: 50_000, voidedAt: new Date() },
      { type: "expense", amount: 30_000, voidedAt: null },
      { type: "expense", amount: 20_000, voidedAt: new Date() },
    ]);
    expect(summary).toEqual({ totalIncome: 100_000, totalExpense: 30_000, balance: 70_000 });
  });

  it("menolak transaksi sah dengan nominal atau jenis tidak valid", () => {
    expect(() =>
      summarizeValidTransactions([{ type: "income", amount: 0, voidedAt: null }]),
    ).toThrow();
    expect(() =>
      summarizeValidTransactions([{ type: "transfer", amount: 10, voidedAt: null }]),
    ).toThrow();
  });

  it("hanya transaksi manual aktif yang dapat dibalik/dibatalkan", () => {
    expect(isTransactionReversible({ voidedAt: null, settlementId: null })).toBe(true);
    expect(isTransactionReversible({ voidedAt: new Date(), settlementId: null })).toBe(false);
    expect(isTransactionReversible({ voidedAt: null, settlementId: "x" })).toBe(false);
  });

  it("membatasi kategori manual dan menjadikan pungutan RT khusus sistem", () => {
    expect(isCashType("income")).toBe(true);
    expect(isCashType("expense")).toBe(true);
    expect(isCashType("transfer")).toBe(false);
    expect(isCashCategory("pungutan_rt")).toBe(true);
    expect(isCashCategory("lainnya")).toBe(false);
    expect(cashCategoryLabel("pungutan_rt")).toBe("Pungutan RT");
    expect(cashCategoryLabel("tidak_dikenal")).toBe("tidak_dikenal");

    expect(CASH_CATEGORIES.pungutan_rt.systemOnly).toBe(true);
    expect(manualCategoriesForType("income")).toEqual(["pemasukan_lain"]);
    expect(manualCategoriesForType("expense")).toEqual([
      "pengeluaran_operasional",
      "pengeluaran_kegiatan_rt",
    ]);
    expect(isManualCategoryAllowed("income", "pungutan_rt")).toBe(false);
    expect(isManualCategoryAllowed("income", "pengeluaran_operasional")).toBe(false);
    expect(isManualCategoryAllowed("expense", "pemasukan_lain")).toBe(false);
    expect(isManualCategoryAllowed("expense", "pengeluaran_operasional")).toBe(true);
  });
});

describe("bukti transaksi dan akses publik", () => {
  it("hanya mengizinkan tipe bukti tertentu dengan batas ukuran 5 MB", () => {
    expect(MAX_ATTACHMENT_BYTES).toBe(5 * 1024 * 1024);
    expect(Object.keys(ALLOWED_ATTACHMENT_TYPES)).toEqual([
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
    ]);
    expect(isAllowedAttachmentType("image/png")).toBe(true);
    expect(isAllowedAttachmentType("application/pdf")).toBe(true);
    expect(isAllowedAttachmentType("image/gif")).toBe(false);
  });

  it("mendeteksi signature biner JPEG, PNG, WebP, dan PDF", () => {
    expect(detectAttachmentType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      "image/jpeg",
    );
    expect(
      detectAttachmentType(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
    ).toBe("image/png");
    expect(
      detectAttachmentType(
        new Uint8Array([
          0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
        ]),
      ),
    ).toBe("image/webp");
    expect(
      detectAttachmentType(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])),
    ).toBe("application/pdf");
    expect(detectAttachmentType(new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBeNull();
  });

  it("akses publik bukti hanya untuk transaksi publik yang belum dibatalkan", () => {
    expect(canPubliclyAccessAttachment({ isPublic: true, voidedAt: null })).toBe(true);
    expect(canPubliclyAccessAttachment({ isPublic: false, voidedAt: null })).toBe(false);
    expect(canPubliclyAccessAttachment({ isPublic: true, voidedAt: new Date() })).toBe(
      false,
    );
  });

  it("menggunakan Asia/Jakarta untuk tanggal default formulir", () => {
    expect(todayJakarta(new Date("2026-12-31T18:30:00Z"))).toBe("2027-01-01");
    expect(todayJakarta(new Date("2026-12-31T16:59:59Z"))).toBe("2026-12-31");
    // Batas bulan dan tahun mengikuti WIB (UTC+7).
    expect(todayJakarta(new Date("2026-11-30T17:00:00Z"))).toBe("2026-12-01");
    expect(todayJakarta(new Date("2027-02-28T17:00:00Z"))).toBe("2027-03-01");
    expect(todayJakarta(new Date("2026-12-31T16:59:59.999Z"))).toBe("2026-12-31");
    expect(() => todayJakarta(new Date("tidak-valid"))).toThrow("Waktu tidak valid.");
  });
});

describe("validasi Zod Tahap 4", () => {
  const baseManual = {
    type: "expense",
    category: "pengeluaran_operasional",
    amount: "50000",
    transactionDate: "2026-12-18",
    description: "  Alat kebersihan  ",
  };

  it("memvalidasi transaksi manual dan menolak kategori sistem atau salah jenis", () => {
    const parsed = manualTransactionFormSchema.safeParse(baseManual);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.amount).toBe(50_000);
      expect(parsed.data.description).toBe("Alat kebersihan");
    }
    expect(
      manualTransactionFormSchema.safeParse({ ...baseManual, category: "pungutan_rt" }).success,
    ).toBe(false);
    expect(
      manualTransactionFormSchema.safeParse({
        ...baseManual,
        type: "income",
        category: "pengeluaran_operasional",
      }).success,
    ).toBe(false);
    expect(
      manualTransactionFormSchema.safeParse({ ...baseManual, amount: "0" }).success,
    ).toBe(false);
    expect(
      manualTransactionFormSchema.safeParse({ ...baseManual, amount: "10.5" }).success,
    ).toBe(false);
    expect(
      manualTransactionFormSchema.safeParse({ ...baseManual, description: "   " }).success,
    ).toBe(false);
  });

  it("mewajibkan alasan pada pembatalan dan koreksi", () => {
    expect(voidTransactionSchema.safeParse({ alasan: "   " }).success).toBe(false);
    expect(voidTransactionSchema.safeParse({ alasan: "Salah catat" }).success).toBe(true);
    expect(
      manualCorrectionSchema.safeParse({
        category: "pengeluaran_operasional",
        amount: "75000",
        transactionDate: "2026-12-18",
        description: "Perbaikan",
        alasan: "Nominal keliru",
      }).success,
    ).toBe(true);
    expect(
      manualCorrectionSchema.safeParse({
        category: "pungutan_rt",
        amount: "75000",
        transactionDate: "2026-12-18",
        description: "Perbaikan",
        alasan: "Nominal keliru",
      }).success,
    ).toBe(false);
    expect(
      settlementCorrectionSchema.safeParse({
        tanggalTransaksi: "2026-12-18",
        description: "Perbaikan penyelesaian",
        alasan: "   ",
      }).success,
    ).toBe(false);
  });

  it("mengurai formulir settlement, koreksi, pembatalan, dan publikasi", () => {
    const settleForm = new FormData();
    settleForm.set("tanggalTransaksi", "2026-12-18");
    settleForm.set("keterangan", "");
    settleForm.set("isPublic", "true");
    const parsedSettle = parseSettlementForm(settleForm);
    expect(parsedSettle.success).toBe(true);
    if (parsedSettle.success) {
      expect(parsedSettle.data).toEqual({
        tanggalTransaksi: "2026-12-18",
        keterangan: null,
        isPublic: true,
      });
    }

    const correctionForm = new FormData();
    correctionForm.set("tanggalTransaksi", "2026-12-18");
    correctionForm.set("description", "Koreksi");
    correctionForm.set("alasan", "Salah tanggal");
    expect(parseSettlementCorrectionForm(correctionForm).success).toBe(true);

    const voidForm = new FormData();
    voidForm.set("alasan", "Salah input");
    expect(parseVoidTransactionForm(voidForm).success).toBe(true);

    const publicationForm = new FormData();
    publicationForm.set("isPublic", "true");
    publicationForm.set("konfirmasiBukti", "ya");
    const parsedPublication = parsePublicationForm(publicationForm);
    expect(parsedPublication.success).toBe(true);
    if (parsedPublication.success) {
      expect(parsedPublication.data).toEqual({
        isPublic: true,
        konfirmasiBukti: true,
      });
    }
    expect(
      publicationSchema.safeParse({ isPublic: "mungkin", konfirmasiBukti: true }).success,
    ).toBe(false);
  });
});
