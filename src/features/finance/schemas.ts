import { z } from "zod";

import { MAX_RUPIAH_AMOUNT } from "@/features/payments/schemas";

import { isManualCategoryAllowed, isCashType } from "./logic";

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter.`)
    .transform((value) => (value === "" ? null : value));

const requiredText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} wajib diisi.`)
    .max(max, `${label} maksimal ${max} karakter.`);

export const rupiahAmountInput = z
  .string()
  .trim()
  .regex(/^\d+$/, "Nominal harus berupa bilangan bulat Rupiah.")
  .transform(Number)
  .refine(
    (value) => Number.isSafeInteger(value) && value >= 1 && value <= MAX_RUPIAH_AMOUNT,
    "Nominal harus lebih dari Rp0 dan dalam batas aman.",
  );

const categorySchema = z.enum([
  "pungutan_rt",
  "pemasukan_lain",
  "pengeluaran_operasional",
  "pengeluaran_kegiatan_rt",
]);

export const manualTransactionFormSchema = z
  .object({
    type: z.enum(["income", "expense"]),
    category: categorySchema,
    amount: rupiahAmountInput,
    transactionDate: z.iso.date("Tanggal transaksi tidak valid."),
    description: requiredText(500, "Keterangan"),
  })
  .superRefine((value, context) => {
    if (!isManualCategoryAllowed(value.type, value.category)) {
      context.addIssue({
        code: "custom",
        path: ["category"],
        message: "Kategori tidak sesuai dengan jenis transaksi atau hanya dibuat sistem.",
      });
    }
  });

export const voidTransactionSchema = z.object({
  alasan: requiredText(500, "Alasan pembatalan"),
});

export const manualCorrectionSchema = z
  .object({
    category: categorySchema,
    amount: rupiahAmountInput,
    transactionDate: z.iso.date("Tanggal transaksi tidak valid."),
    description: requiredText(500, "Keterangan"),
    alasan: requiredText(500, "Alasan koreksi"),
  })
  .superRefine((value, context) => {
    if (value.category === "pungutan_rt") {
      context.addIssue({
        code: "custom",
        path: ["category"],
        message: "Kategori pungutan RT hanya dibuat sistem.",
      });
    }
  });

export const settlementFormSchema = z.object({
  tanggalTransaksi: z.iso.date("Tanggal transaksi tidak valid."),
  keterangan: optionalText(500, "Keterangan"),
  isPublic: z.boolean(),
});

export const settlementCorrectionSchema = z.object({
  tanggalTransaksi: z.iso.date("Tanggal transaksi tidak valid."),
  description: requiredText(500, "Keterangan"),
  alasan: requiredText(500, "Alasan koreksi"),
});

export const publicationSchema = z.object({
  isPublic: z.enum(["true", "false"]).transform((value) => value === "true"),
  konfirmasiBukti: z.boolean(),
});

export function parseManualTransactionForm(data: FormData) {
  return manualTransactionFormSchema.safeParse({
    type: data.get("type"),
    category: data.get("category"),
    amount: data.get("amount"),
    transactionDate: data.get("transactionDate"),
    description: data.get("description"),
  });
}

export function parseVoidTransactionForm(data: FormData) {
  return voidTransactionSchema.safeParse({
    alasan: data.get("alasan"),
  });
}

export function parseManualCorrectionForm(data: FormData) {
  return manualCorrectionSchema.safeParse({
    category: data.get("category"),
    amount: data.get("amount"),
    transactionDate: data.get("transactionDate"),
    description: data.get("description"),
    alasan: data.get("alasan"),
  });
}

export function parseSettlementForm(data: FormData) {
  return settlementFormSchema.safeParse({
    tanggalTransaksi: data.get("tanggalTransaksi"),
    keterangan: data.get("keterangan") ?? "",
    isPublic: data.get("isPublic") === "true",
  });
}

export function parseSettlementCorrectionForm(data: FormData) {
  return settlementCorrectionSchema.safeParse({
    tanggalTransaksi: data.get("tanggalTransaksi"),
    description: data.get("description"),
    alasan: data.get("alasan"),
  });
}

export function parsePublicationForm(data: FormData) {
  return publicationSchema.safeParse({
    isPublic: data.get("isPublic"),
    konfirmasiBukti: data.get("konfirmasiBukti") === "ya",
  });
}

export function isValidTransactionType(value: unknown): value is "income" | "expense" {
  return isCashType(value);
}
