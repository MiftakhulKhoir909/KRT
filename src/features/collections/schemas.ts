import { z } from "zod";

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter.`)
    .transform((value) => (value === "" ? null : value));

const nonNegativeInteger = z
  .string()
  .trim()
  .regex(/^\d+$/, "Masukkan nominal Rupiah berupa bilangan bulat non-negatif.")
  .transform(Number)
  .refine(Number.isSafeInteger, "Nominal terlalu besar.");

export const collectionTypeSchema = z.object({
  nama: z
    .string()
    .trim()
    .min(1, "Nama pungutan wajib diisi.")
    .max(150, "Nama pungutan maksimal 150 karakter."),
  deskripsi: optionalText(500, "Deskripsi"),
  nominalStandar: z.union([z.literal(""), nonNegativeInteger]).transform((value) =>
    value === "" ? null : value,
  ),
  aturanFrekuensi: optionalText(200, "Aturan/frekuensi"),
  ketentuanPembayaran: optionalText(500, "Ketentuan pembayaran"),
});

export const collectionPeriodSchema = z
  .object({
    collectionTypeId: z.uuid("Pilih jenis pungutan yang valid."),
    nama: z
      .string()
      .trim()
      .min(1, "Nama periode wajib diisi.")
      .max(150, "Nama periode maksimal 150 karakter."),
    tanggalMulai: z.iso.date("Tanggal mulai tidak valid."),
    tanggalSelesai: z.iso.date("Tanggal selesai tidak valid."),
    nominalKewajiban: nonNegativeInteger,
  })
  .refine((value) => value.tanggalSelesai >= value.tanggalMulai, {
    path: ["tanggalSelesai"],
    message: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
  });

export const householdObligationSchema = z
  .object({
    householdId: z.uuid("Pilih rumah yang valid."),
    collectionPeriodId: z.uuid("Periode tidak valid."),
    nominalKewajiban: nonNegativeInteger,
    status: z.enum(["included", "exempt"]),
    catatan: optionalText(500, "Catatan"),
    alasanPengecualian: optionalText(500, "Alasan pengecualian"),
  })
  .refine(
    (value) =>
      value.status === "included"
        ? value.alasanPengecualian === null
        : Boolean(value.alasanPengecualian),
    {
      path: ["alasanPengecualian"],
      message: "Alasan wajib diisi untuk rumah yang dikecualikan.",
    },
  )
  .transform((value) =>
    value.status === "exempt"
      ? { ...value, nominalKewajiban: 0 }
      : value,
  );

export const assignmentSchema = z.object({
  collectionPeriodId: z.uuid("Periode tidak valid."),
  userId: z.uuid("Pilih petugas yang valid."),
});

export function parseCollectionTypeInput(data: FormData) {
  return collectionTypeSchema.safeParse({
    nama: data.get("nama"),
    deskripsi: data.get("deskripsi") ?? "",
    nominalStandar: data.get("nominalStandar") ?? "",
    aturanFrekuensi: data.get("aturanFrekuensi") ?? "",
    ketentuanPembayaran: data.get("ketentuanPembayaran") ?? "",
  });
}

export function parsePeriodInput(data: FormData) {
  return collectionPeriodSchema.safeParse({
    collectionTypeId: data.get("collectionTypeId"),
    nama: data.get("nama"),
    tanggalMulai: data.get("tanggalMulai"),
    tanggalSelesai: data.get("tanggalSelesai"),
    nominalKewajiban: data.get("nominalKewajiban"),
  });
}

export function parseObligationInput(data: FormData) {
  return householdObligationSchema.safeParse({
    householdId: data.get("householdId"),
    collectionPeriodId: data.get("collectionPeriodId"),
    nominalKewajiban: data.get("nominalKewajiban"),
    status: data.get("status"),
    catatan: data.get("catatan") ?? "",
    alasanPengecualian: data.get("alasanPengecualian") ?? "",
  });
}
