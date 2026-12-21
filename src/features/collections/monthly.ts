export function monthStartDate(value: string): string {
  const date = new Date(`${value.slice(0, 7)}-01T00:00:00+07:00`);
  if (Number.isNaN(date.getTime())) throw new Error("Bulan tidak valid.");
  return `${value.slice(0, 7)}-01`;
}

export function monthlyPeriodDates(start: string, end: string): Array<{ start: string; end: string; name: string }> {
  const [startYear, startMonth] = start.slice(0, 7).split("-").map(Number);
  const [endYear, endMonth] = end.slice(0, 7).split("-").map(Number);
  const first = startYear * 12 + startMonth - 1;
  const last = endYear * 12 + endMonth - 1;
  if (last < first) return [];

  const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const periods: Array<{ start: string; end: string; name: string }> = [];
  for (let cursor = first; cursor <= last; cursor++) {
    const year = Math.floor(cursor / 12);
    const monthIndex = cursor % 12;
    const month = monthIndex + 1;
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    periods.push({
      start: `${year}-${String(month).padStart(2, "0")}-01`,
      end: `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
      name: `${monthNames[monthIndex]} ${year}`,
    });
  }
  return periods;
}

export function indonesianMonthName(monthDate: string): string {
  const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const month = Number(monthDate.slice(5, 7)) - 1;
  const year = monthDate.slice(0, 4);
  return `${monthNames[month] ?? monthDate} ${year}`;
}
