import { z } from "zod";

export const monthlyCollectionSchema = z.object({
  nama: z.string().trim().min(1, "Nama iuran wajib diisi.").max(150, "Nama iuran maksimal 150 karakter."),
  nominalPerBulan: z.coerce.number().int().positive("Nominal per bulan harus lebih dari Rp0.").max(9_007_199_254_740_991),
  bulanMulai: z.string().regex(/^\d{4}-\d{2}$/, "Bulan mulai tidak valid."),
  bulanSelesai: z.string().regex(/^\d{4}-\d{2}$/, "Bulan selesai tidak valid."),
  collectorId: z.uuid("Pilih petugas pemungut yang valid."),
}).refine((value) => value.bulanSelesai >= value.bulanMulai, {
  path: ["bulanSelesai"],
  message: "Bulan selesai tidak boleh sebelum bulan mulai.",
});

export function parseMonthlyCollectionInput(data: FormData) {
  return monthlyCollectionSchema.safeParse({
    nama: data.get("nama"),
    nominalPerBulan: data.get("nominalPerBulan"),
    bulanMulai: data.get("bulanMulai"),
    bulanSelesai: data.get("bulanSelesai"),
    collectorId: data.get("collectorId"),
  });
}
