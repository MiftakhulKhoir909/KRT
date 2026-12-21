import { describe, expect, it } from "vitest";

import { monthlyPeriodDates } from "@/features/collections/monthly";
import { monthlyCollectionSchema } from "@/features/collections/monthly-schemas";

describe("iuran bulanan", () => {
  it("membuat 12 periode Januari–Desember dari rentang 2027", () => {
    const periods = monthlyPeriodDates("2027-01", "2027-12");
    expect(periods).toHaveLength(12);
    expect(periods[0]?.name).toBe("Januari 2027");
    expect(periods[11]?.name).toBe("Desember 2027");
  });

  it("membuat periode lintas tahun dengan akhir bulan yang benar", () => {
    const periods = monthlyPeriodDates("2026-11", "2027-02");
    expect(periods.map((period) => period.end)).toEqual([
      "2026-11-30",
      "2026-12-31",
      "2027-01-31",
      "2027-02-28",
    ]);
  });

  it("menolak rentang selesai sebelum mulai", () => {
    expect(monthlyCollectionSchema.safeParse({
      nama: "Kebersihan",
      nominalPerBulan: 20_000,
      bulanMulai: "2027-12",
      bulanSelesai: "2027-01",
      collectorId: "11111111-1111-4111-8111-111111111111",
    }).success).toBe(false);
  });

  it("menerima iuran penuh dan petugas UUID", () => {
    expect(monthlyCollectionSchema.safeParse({
      nama: "Kebersihan",
      nominalPerBulan: 20_000,
      bulanMulai: "2027-01",
      bulanSelesai: "2027-12",
      collectorId: "11111111-1111-4111-8111-111111111111",
    }).success).toBe(true);
  });
});
