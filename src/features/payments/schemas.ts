import { z } from "zod";

export const MAX_RUPIAH_AMOUNT = 9_007_199_254_740_991;

export const paymentRowSchema = z.object({
  obligationId: z.uuid("Rumah/kewajiban tidak valid."),
}).strict();

export const savePaymentBatchSchema = z
  .object({
    periodId: z.uuid("Periode tidak valid."),
    idempotencyKey: z
      .string()
      .trim()
      .min(8, "Kunci idempotensi tidak valid.")
      .max(100, "Kunci idempotensi terlalu panjang."),
    rows: z
      .array(paymentRowSchema)
      .min(1, "Tidak ada pembayaran yang perlu disimpan.")
      .max(1000, "Terlalu banyak baris dalam satu penyimpanan."),
  })
  .superRefine((value, context) => {
    const seen = new Set<string>();
    value.rows.forEach((row, index) => {
      if (seen.has(row.obligationId)) {
        context.addIssue({
          code: "custom",
          path: ["rows", index, "obligationId"],
          message: "Rumah yang sama muncul lebih dari sekali dalam satu penyimpanan.",
        });
      }
      seen.add(row.obligationId);
    });
  });

export const saveCollectionMatrixSchema = z.object({
  typeId: z.uuid("Iuran tidak valid."),
  idempotencyKey: z.string().trim().min(8).max(100),
  obligationIds: z.array(z.uuid("Kewajiban tidak valid.")).min(1).max(1000),
});

export type PaymentRowInput = z.infer<typeof paymentRowSchema>;
export type SavePaymentBatchInput = z.infer<typeof savePaymentBatchSchema>;

export const voidPaymentSchema = z.object({
  paymentId: z.uuid("Catatan pembayaran tidak valid."),
  alasan: z
    .string()
    .trim()
    .min(1, "Alasan pembatalan wajib diisi.")
    .max(500, "Alasan pembatalan maksimal 500 karakter."),
});

export function parseVoidPaymentForm(data: FormData) {
  return voidPaymentSchema.safeParse({
    paymentId: data.get("paymentId"),
    alasan: data.get("alasan"),
  });
}
