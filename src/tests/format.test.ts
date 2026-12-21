import { describe, expect, it } from "vitest";

import { formatRupiah, formatTanggalISO } from "@/lib/format";

describe("formatRupiah", () => {
  it("memformat bilangan bulat sebagai Rupiah Indonesia", () => {
    expect(formatRupiah(0)).toBe("Rp\u00a00");
    expect(formatRupiah(1500)).toBe("Rp\u00a01.500");
    expect(formatRupiah(1000000)).toBe("Rp\u00a01.000.000");
  });

  it("menolak nominal bukan bilangan bulat", () => {
    expect(() => formatRupiah(12.5)).toThrow(/bilangan bulat/);
  });

  it("memformat tanggal SQL tanpa pergeseran hari", () => {
    expect(formatTanggalISO("2027-01-01")).toContain("1 Januari 2027");
    expect(() => formatTanggalISO("01-01-2027")).toThrow(/YYYY-MM-DD/);
  });
});
