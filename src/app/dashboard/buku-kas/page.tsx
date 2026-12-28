import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";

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
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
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
      <PageHeader
        title="Buku Kas"
        description="Saldo selalu dihitung dari pemasukan sah dikurangi pengeluaran sah. Catatan yang dibatalkan tetap tersimpan sebagai riwayat."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/buku-kas/pemasukan">Pemasukan</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/buku-kas/pengeluaran">Pengeluaran</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/laporan">Laporan</Link>
            </Button>
          </>
        }
      />

      <Feedback success={first(params.sukses)} error={first(params.error)} />

      <section aria-label="Ringkasan kas" className="space-y-4">
        <div className="hero-card rounded-3xl p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-primary-foreground/75 uppercase">
                <Wallet aria-hidden="true" className="size-4" />
                Saldo kas
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight break-words sm:text-5xl">
                {formatRupiah(balance.balance)}
              </p>
            </div>
            <span
              aria-hidden="true"
              className="hidden size-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-gold sm:flex"
            >
              <Wallet className="size-5" />
            </span>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
          <StatCard
            label="Total pemasukan sah"
            value={formatRupiah(balance.totalIncome)}
            icon={ArrowDownLeft}
            tone="income"
          />
          <StatCard
            label="Total pengeluaran sah"
            value={formatRupiah(balance.totalExpense)}
            icon={ArrowUpRight}
            tone="expense"
          />
        </div>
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
                className="field-select"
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
                className="field-select"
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
                className="field-select"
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
                className="field-select"
              />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Sampai tanggal
              <input
                type="date"
                name="to"
                defaultValue={to}
                className="field-select"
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
