import { z } from "zod";

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter.`)
    .transform((value) => (value === "" ? null : value));

export const householdSchema = z.object({
  kode: z
    .string()
    .trim()
    .min(1, "Nomor/kode rumah wajib diisi.")
    .max(50, "Nomor/kode rumah maksimal 50 karakter."),
  namaKepalaKeluarga: optionalText(150, "Nama kepala keluarga"),
  catatan: optionalText(500, "Catatan"),
});

export type HouseholdInput = z.infer<typeof householdSchema>;

export function parseHouseholdInput(data: FormData) {
  return householdSchema.safeParse({
    kode: data.get("kode"),
    namaKepalaKeluarga: data.get("namaKepalaKeluarga") ?? "",
    catatan: data.get("catatan") ?? "",
  });
}
