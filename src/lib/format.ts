import { APP_LOCALE, APP_TIMEZONE, CURRENCY_CODE } from "./constants";

const rupiahFormatter = new Intl.NumberFormat(APP_LOCALE, {
  style: "currency",
  currency: CURRENCY_CODE,
  maximumFractionDigits: 0,
});

/**
 * Format nominal Rupiah. Nominal wajib bilangan bulat (AGENTS.md §3).
 */
export function formatRupiah(amount: number): string {
  if (!Number.isSafeInteger(amount)) {
    throw new Error("Nominal Rupiah harus bilangan bulat yang aman.");
  }

  return rupiahFormatter.format(amount);
}

const dateTimeFormatter = new Intl.DateTimeFormat(APP_LOCALE, {
  timeZone: APP_TIMEZONE,
  dateStyle: "medium",
  timeStyle: "short",
});

/** Format tanggal dan waktu untuk tampilan sesuai zona waktu Asia/Jakarta. */
export function formatTanggalWaktu(date: Date): string {
  return dateTimeFormatter.format(date);
}

const dateFormatter = new Intl.DateTimeFormat(APP_LOCALE, {
  timeZone: APP_TIMEZONE,
  dateStyle: "long",
});

/**
 * Format tanggal untuk tampilan sesuai zona waktu Asia/Jakarta.
 */
export function formatTanggal(date: Date): string {
  return dateFormatter.format(date);
}

/** Format nilai kolom SQL DATE tanpa menggeser tanggal kalender akibat UTC. */
export function formatTanggalISO(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error("Tanggal harus menggunakan format YYYY-MM-DD.");
  }
  return formatTanggal(new Date(`${date}T12:00:00+07:00`));
}
