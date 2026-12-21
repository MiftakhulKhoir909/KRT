import Link from "next/link";

import { CashChart } from "@/components/finance/cash-chart";
import { Feedback } from "@/components/master-data/feedback";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { todayJakarta } from "@/features/finance/logic";
import { getFinanceReport } from "@/features/finance/queries";
import { formatRupiah } from "@/lib/format";
import { connection } from "next/server";

const MONTH_NAMES = [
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
];

interface SearchParams {
  tahun?: string | string[];
  bulan?: string | string[];
  sukses?: string | string[];
  error?: string | string[];
}

function first(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

export const instant = false;

export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  const params = await searchParams;
  const currentYear = Number(todayJakarta(new Date()).slice(0, 4));
  const rawYear = Number(first(params.tahun) ?? String(currentYear));
  const year =
    Number.isInteger(rawYear) && rawYear >= 2000 && rawYear <= 2100
      ? rawYear
      : currentYear;
  const rawMonth = first(params.bulan);
  const parsedMonth = rawMonth ? Number(rawMonth) : null;
  const month =
    parsedMonth !== null &&
    Number.isInteger(parsedMonth) &&
    parsedMonth >= 1 &&
    parsedMonth <= 12
      ? parsedMonth
      : null;

  const report = await getFinanceReport({ year, month });
  const years = Array.from({ length: 8 }, (_, index) => currentYear - 5 + index);
  if (!years.includes(year)) years.push(year);
  years.sort((a, b) => a - b);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-col sm:flex-row gap-4 sm:items-start">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Laporan Keuangan</h1>
          <p className="text-muted-foreground sm:mt-0">
            Ringkasan pemasukan, pengeluaran, dan saldo berdasarkan transaksi sah.
            Setiap tindakan penting tercatat di jejak audit internal.
          </p>
        </div>
        <div className="mt-2 sm:mt-0 sm:ml-auto">
          <Button asChild variant="outline">
            <Link href="/dashboard/buku-kas">Buka buku kas</Link>
          </Button>
        </div>
      </header>

      <Feedback success={first(params.sukses)} error={first(params.error)} />

      <Card>
        <CardHeader>
          <CardTitle>Periode laporan</CardTitle>
          <CardDescription>
            Pilih tahun dan bulan. Pilih “Tahunan” untuk melihat seluruh bulan dalam tahun.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-3 sm:grid-cols-3" method="get">
            <label className="grid gap-2 text-sm font-medium">
              Tahun
              <select
                name="tahun"
                defaultValue={String(year)}
                className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
              >
                {years.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Bulan
              <select
                name="bulan"
                defaultValue={month === null ? "" : String(month)}
                className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
              >
                <option value="">Tahunan (semua bulan)</option>
                {MONTH_NAMES.map((name, index) => (
                  <option key={name} value={index + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <Button type="submit">Tampilkan laporan</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <section aria-label="Ringkasan laporan" className="space-y-4">
        <div className="rounded-xl bg-muted/50 p-4 sm:p-6">
          <p className="text-sm text-muted-foreground">Saldo periode</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-primary sm:text-4xl">
            {formatRupiah(report.totals.balance)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {month === null ? `Tahun ${year}` : `${MONTH_NAMES[month - 1]} ${year}`}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-4 px-1">
          <div>
            <dt className="text-sm text-muted-foreground">Pemasukan sah</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
              {formatRupiah(report.totals.totalIncome)}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Pengeluaran sah</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
              {formatRupiah(report.totals.totalExpense)}
            </dd>
          </div>
        </dl>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Arus kas bulanan {year}</CardTitle>
          <CardDescription>
            Grafik menampilkan seluruh bulan pada tahun terpilih berdasarkan transaksi sah.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CashChart
            data={report.monthly.map((item) => ({
              label: item.label,
              income: item.income,
              expense: item.expense,
            }))}
            title={`Grafik laporan arus kas bulanan tahun ${year}`}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Rincian per kategori</CardTitle>
          <CardDescription>
            Jumlah transaksi sah pada periode terpilih untuk setiap kategori bawaan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y lg:hidden">
            {report.breakdown.map((item) => (
              <li key={item.category} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{item.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {item.type === "income" ? "Pemasukan" : "Pengeluaran"}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums">
                  {item.type === "expense" ? "−" : "+"}{formatRupiah(item.total)}
                </span>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-lg border lg:block">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Kategori</th>
                  <th scope="col" className="px-3 py-2 font-medium">Jenis</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {report.breakdown.map((item) => (
                  <tr key={item.category}>
                    <td className="px-3 py-2 font-medium">{item.label}</td>
                    <td className="px-3 py-2">
                      {item.type === "income" ? "Pemasukan" : "Pengeluaran"}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {item.type === "expense" ? "−" : "+"}{formatRupiah(item.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
