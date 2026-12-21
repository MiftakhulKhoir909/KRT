import Link from "next/link";

import { CashChart } from "@/components/finance/cash-chart";
import { TransactionTable } from "@/components/finance/transaction-table";
import { Feedback } from "@/components/master-data/feedback";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CASH_CATEGORIES,
  CASH_TYPE_LABELS,
  todayJakarta,
  type CashCategory,
  type CashType,
} from "@/features/finance/logic";
import {
  getCashBalance,
  listFinanceTransactions,
  listMonthlyCashTotals,
} from "@/features/finance/queries";
import { formatRupiah } from "@/lib/format";
import { connection } from "next/server";

interface SearchParams {
  type?: string | string[];
  status?: string | string[];
  category?: string | string[];
  from?: string | string[];
  to?: string | string[];
  page?: string | string[];
  sukses?: string | string[];
  error?: string | string[];
}

function first(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

export const instant = false;

export default async function CashBookPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  const params = await searchParams;
  const type = first(params.type) ?? "";
  const status = first(params.status) ?? "valid";
  const category = first(params.category) ?? "";
  const from = first(params.from) ?? "";
  const to = first(params.to) ?? "";
  const page = Number(first(params.page) ?? "1");
  const year = Number(todayJakarta(new Date()).slice(0, 4));

  const [balance, monthly, transactions] = await Promise.all([
    getCashBalance(),
    listMonthlyCashTotals(year),
    listFinanceTransactions({ type, status, category, from, to, page }),
  ]);

  function pageHref(target: number) {
    const query = new URLSearchParams();
    if (type) query.set("type", type);
    if (status && status !== "valid") query.set("status", status);
    if (category) query.set("category", category);
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    if (target > 1) query.set("page", String(target));
    const suffix = query.toString();
    return suffix ? `/dashboard/buku-kas?${suffix}` : "/dashboard/buku-kas";
  }

  const typeOptions: CashType[] = ["income", "expense"];
  const categoryOptions = Object.keys(CASH_CATEGORIES) as CashCategory[];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-col sm:flex-row gap-4 sm:items-start">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Buku Kas</h1>
          <p className="text-muted-foreground sm:mt-0">
            Saldo selalu dihitung dari pemasukan sah dikurangi pengeluaran sah.
            Catatan yang dibatalkan tetap tersimpan sebagai riwayat.
          </p>
        </div>
        <div className="mt-2 flex flex-wrap gap-2 sm:mt-0 sm:ml-auto">
          <Button asChild variant="outline">
            <Link href="/dashboard/buku-kas/pemasukan">Pemasukan</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard/buku-kas/pengeluaran">Pengeluaran</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard/laporan">Laporan</Link>
          </Button>
        </div>
      </header>

      <Feedback success={first(params.sukses)} error={first(params.error)} />

      <section aria-label="Ringkasan kas" className="space-y-4">
        <div className="rounded-xl bg-muted/50 p-4 sm:p-6">
          <p className="text-sm text-muted-foreground">Saldo kas</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-primary sm:text-4xl">
            {formatRupiah(balance.balance)}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-4 px-1">
          <div>
            <dt className="text-sm text-muted-foreground">Total pemasukan sah</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
              {formatRupiah(balance.totalIncome)}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Total pengeluaran sah</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
              {formatRupiah(balance.totalExpense)}
            </dd>
          </div>
        </dl>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Arus kas bulanan {year}</CardTitle>
          <CardDescription>
            Hanya transaksi sah yang dihitung; transaksi dibatalkan tidak masuk grafik.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CashChart
            data={monthly.map((item) => ({
              label: item.label,
              income: item.income,
              expense: item.expense,
            }))}
            title={`Grafik pemasukan dan pengeluaran kas bulanan tahun ${year}`}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Filter transaksi</CardTitle>
          <CardDescription>
            Saring berdasarkan jenis, kategori, status catatan, dan rentang tanggal.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-3 md:grid-cols-3 lg:grid-cols-6" method="get">
            <label className="grid gap-2 text-sm font-medium">
              Jenis
              <select
                name="type"
                defaultValue={type}
                className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
              >
                <option value="">Semua jenis</option>
                {typeOptions.map((item) => (
                  <option key={item} value={item}>
                    {CASH_TYPE_LABELS[item]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Kategori
              <select
                name="category"
                defaultValue={category}
                className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
              >
                <option value="">Semua kategori</option>
                {categoryOptions.map((item) => (
                  <option key={item} value={item}>
                    {CASH_CATEGORIES[item].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Status
              <select
                name="status"
                defaultValue={status}
                className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
              >
                <option value="valid">Sah</option>
                <option value="voided">Dibatalkan</option>
                <option value="all">Semua</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Dari tanggal
              <input
                type="date"
                name="from"
                defaultValue={from}
                className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
              />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Sampai tanggal
              <input
                type="date"
                name="to"
                defaultValue={to}
                className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
              />
            </label>
            <div className="flex items-end gap-2">
              <Button type="submit" className="flex-1">Terapkan</Button>
              <Button asChild variant="outline">
                <Link href="/dashboard/buku-kas">Reset</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            Daftar transaksi{" "}
            <span className="text-muted-foreground">({transactions.total})</span>
          </CardTitle>
          <CardDescription>
            Saldo dan total di atas selalu dihitung dari seluruh transaksi sah,
            bukan dari hasil filter atau angka klien.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <TransactionTable rows={transactions.rows} />
          {transactions.totalPages > 1 && (
            <div className="flex items-center justify-between gap-3 text-sm">
              <p className="text-muted-foreground">
                Halaman {transactions.page} dari {transactions.totalPages}
              </p>
              <div className="flex gap-2">
                {transactions.page > 1 && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={pageHref(transactions.page - 1)}>Sebelumnya</Link>
                  </Button>
                )}
                {transactions.page < transactions.totalPages && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={pageHref(transactions.page + 1)}>Berikutnya</Link>
                  </Button>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
