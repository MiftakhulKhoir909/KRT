import type { ExportType } from "./catalog";

export const EXPORT_MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

export interface ExportFilters {
  tahun: number | null;
  bulan: number | null;
  dari: string | null;
  sampai: string | null;
}

export type ExportFilterParseResult =
  | {
      ok: true;
      filters: ExportFilters;
      description: string;
      isEmpty: boolean;
    }
  | { ok: false; message: string };

function isValidCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function currentJakartaYear(now: Date): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
  }).formatToParts(now);
  return Number(parts.find((part) => part.type === "year")?.value ?? "2026");
}

export function filterRawValue(
  raw: Record<string, string | string[] | undefined>,
  key: string,
): string | undefined {
  const value = raw[key];
  if (Array.isArray(value)) {
    const first = value[0];
    return first === undefined ? undefined : String(first).trim();
  }
  if (value === undefined) return undefined;
  const text = String(value).trim();
  return text === "" ? undefined : text;
}

/**
 * Validasi parameter filter ekspor. Parameter yang tidak relevan untuk jenis
 * data diabaikan agar URL tidak dapat mengubah cakupan query secara liar.
 */
export function resolveExportFilters(
  jenis: ExportType,
  raw: Record<string, string | string[] | undefined>,
  now: Date = new Date(),
): ExportFilterParseResult {
  const empty: ExportFilters = {
    tahun: null,
    bulan: null,
    dari: null,
    sampai: null,
  };

  if (jenis === "rumah_tangga" || jenis === "iuran_bulanan") {
    return { ok: true, filters: empty, description: "Tanpa filter", isEmpty: true };
  }

  if (jenis === "kewajiban_iuran") {
    const tahunRaw = filterRawValue(raw, "tahun");
    if (!tahunRaw) {
      return { ok: true, filters: empty, description: "Semua periode", isEmpty: true };
    }
    const tahun = Number(tahunRaw);
    if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) {
      return { ok: false, message: "Tahun filter tidak valid." };
    }
    return {
      ok: true,
      filters: { ...empty, tahun },
      description: `Tahun mulai periode: ${tahun}`,
      isEmpty: false,
    };
  }

  if (jenis === "pembayaran" || jenis === "pengajuan") {
    const dari = filterRawValue(raw, "dari") ?? null;
    const sampai = filterRawValue(raw, "sampai") ?? null;
    if (dari && !isValidCalendarDate(dari)) {
      return { ok: false, message: "Tanggal mulai filter tidak valid (YYYY-MM-DD)." };
    }
    if (sampai && !isValidCalendarDate(sampai)) {
      return { ok: false, message: "Tanggal akhir filter tidak valid (YYYY-MM-DD)." };
    }
    if (dari && sampai && dari > sampai) {
      return {
        ok: false,
        message: "Tanggal mulai filter tidak boleh setelah tanggal akhir.",
      };
    }
    let description = "Semua tanggal";
    if (dari && sampai) description = `Tanggal ${dari} s.d. ${sampai}`;
    else if (dari) description = `Sejak ${dari}`;
    else if (sampai) description = `Sampai ${sampai}`;
    return {
      ok: true,
      filters: { ...empty, dari, sampai },
      description,
      isEmpty: !dari && !sampai,
    };
  }

  // laporan_keuangan dan buku_kas: tahun (default tahun berjalan) + bulan opsional.
  const tahunRaw = filterRawValue(raw, "tahun");
  const tahun = tahunRaw ? Number(tahunRaw) : currentJakartaYear(now);
  if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) {
    return { ok: false, message: "Tahun laporan tidak valid." };
  }
  const bulanRaw = filterRawValue(raw, "bulan");
  let bulan: number | null = null;
  if (bulanRaw) {
    bulan = Number(bulanRaw);
    if (!Number.isInteger(bulan) || bulan < 1 || bulan > 12) {
      return { ok: false, message: "Bulan laporan tidak valid." };
    }
  }
  return {
    ok: true,
    filters: { tahun, bulan, dari: null, sampai: null },
    description:
      bulan === null
        ? `Tahun ${tahun} (Januari–Desember)`
        : `${EXPORT_MONTH_NAMES[bulan - 1]} ${tahun}`,
    isEmpty: false,
  };
}

export function buildExportFileName(
  jenis: ExportType,
  now: Date = new Date(),
): string {
  const slug: Record<ExportType, string> = {
    rumah_tangga: "Data-Rumah-Tangga",
    iuran_bulanan: "Data-Iuran-Bulanan",
    kewajiban_iuran: "Kewajiban-Iuran",
    pembayaran: "Riwayat-Pembayaran",
    pengajuan: "Riwayat-Pengajuan",
    laporan_keuangan: "Laporan-Keuangan",
    buku_kas: "Ringkasan-Buku-Kas",
  };
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "00";
  const stamp = `${get("year")}${get("month")}${get("day")}-${get("hour")}${get("minute")}`;
  return `KasRT-${slug[jenis]}-${stamp}.xlsx`;
}

export function filterDateRangeToJakartaInstants(
  dari: string | null,
  sampai: string | null,
): { from: Date | null; toExclusive: Date | null } {
  const from = dari ? new Date(`${dari}T00:00:00+07:00`) : null;
  const toExclusive = sampai
    ? new Date(
        new Date(`${sampai}T00:00:00+07:00`).getTime() + 24 * 60 * 60 * 1000,
      )
    : null;
  return { from, toExclusive };
}

export function periodRangeForYearMonth(input: {
  tahun: number;
  bulan: number | null;
}): { startDate: string; endDate: string; label: string } {
  const pad2 = (value: number) => String(value).padStart(2, "0");
  if (input.bulan === null) {
    return {
      startDate: `${input.tahun}-01-01`,
      endDate: `${input.tahun}-12-31`,
      label: `Tahun ${input.tahun}`,
    };
  }
  const lastDay = new Date(Date.UTC(input.tahun, input.bulan, 0)).getUTCDate();
  return {
    startDate: `${input.tahun}-${pad2(input.bulan)}-01`,
    endDate: `${input.tahun}-${pad2(input.bulan)}-${pad2(lastDay)}`,
    label: `${EXPORT_MONTH_NAMES[input.bulan - 1]} ${input.tahun}`,
  };
}
