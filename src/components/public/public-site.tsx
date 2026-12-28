import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ReceiptText, Wallet } from "lucide-react";

import { CashChart } from "@/components/finance/cash-chart";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import {
  cashCategoryLabel,
  isCashType,
} from "@/features/finance/logic";
import {
  getPublicFinanceSummary,
  getPublicMonthlyTotals,
  getPublicTransactions,
} from "@/features/finance/public-queries";
import { APP_NAME } from "@/lib/constants";
import { formatRupiah, formatTanggalISO } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PublicSiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 font-bold tracking-tight"
          aria-label={`${APP_NAME} - beranda`}
        >
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Wallet aria-hidden="true" className="size-4" />
          </span>
          <span className="text-base">{APP_NAME}</span>
        </Link>
        <Link
          href="/login"
          className="inline-flex min-h-10 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm shadow-primary/20 transition-colors hover:bg-primary/90"
        >
          Masuk
        </Link>
      </div>
    </header>
  );
}

export function PublicSiteFooter() {
  return (
    <footer className="mt-auto border-t border-border/70">
      <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <span className="font-medium text-foreground">{APP_NAME}</span>
        <span>Transparansi keuangan warga</span>
      </div>
    </footer>
  );
}

/**
 * Ringkasan publik memakai query allowlist; tidak mengambil data rumah,
 * identitas warga, atau catatan internal.
 */
export async function PublicTransparency({ year }: { year: number }) {
  const [summary, transactions, monthly] = await Promise.all([
    getPublicFinanceSummary(),
    getPublicTransactions(),
    getPublicMonthlyTotals(year),
  ]);

  return (
    <div className="space-y-6 sm:space-y-8">
      <section aria-label="Ringkasan kas publik" className="space-y-4">
        <div className="hero-card rounded-3xl p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-primary-foreground/75 uppercase">
                <Wallet aria-hidden="true" className="size-4" />
                Saldo kas saat ini
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight break-words sm:text-5xl">
                {formatRupiah(summary.balance)}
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
            label="Pemasukan kumulatif"
            value={formatRupiah(summary.totalIncome)}
            icon={ArrowDownLeft}
            tone="income"
          />
          <StatCard
            label="Pengeluaran kumulatif"
            value={formatRupiah(summary.totalExpense)}
            icon={ArrowUpRight}
            tone="expense"
          />
        </div>
      </section>

      <section aria-labelledby="public-chart-heading">
        <Card>
          <CardHeader>
            <CardTitle id="public-chart-heading">Arus kas {year}</CardTitle>
          </CardHeader>
          <CardContent>
            <CashChart
              data={monthly.map((item) => ({
                label: item.label,
                income: item.income,
                expense: item.expense,
              }))}
              title={`Grafik arus kas bulanan publik tahun ${year}`}
            />
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="public-transactions-heading">
        <Card>
          <CardHeader>
            <CardTitle id="public-transactions-heading">
              Transaksi publik
            </CardTitle>
          </CardHeader>
          <CardContent>
            {transactions.length === 0 ? (
              <EmptyState
                icon={ReceiptText}
                title="Belum ada transaksi yang dipublikasikan"
                description="Transaksi yang dibuka untuk warga akan tampil di sini."
              />
            ) : (
              <ul className="-mx-1 divide-y divide-border/70">
                {transactions.map((transaction) => {
                  const income = transaction.type === "income";
                  return (
                    <li
                      key={transaction.key}
                      className="flex items-start justify-between gap-3 px-1 py-3.5 first:pt-1"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span
                          className={cn(
                            "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl",
                            income
                              ? "bg-income/10 text-income"
                              : "bg-expense/10 text-expense",
                          )}
                        >
                          {income ? (
                            <ArrowDownLeft aria-hidden="true" className="size-4" />
                          ) : (
                            <ArrowUpRight aria-hidden="true" className="size-4" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">
                            {cashCategoryLabel(transaction.category)}
                          </p>
                          {transaction.description && (
                            <p className="mt-0.5 break-words text-sm text-muted-foreground">
                              {transaction.description}
                            </p>
                          )}
                          <p className="mt-1 text-xs text-muted-foreground">
                            {formatTanggalISO(transaction.transactionDate)} ·{" "}
                            {isCashType(transaction.type)
                              ? transaction.type === "income"
                                ? "Pemasukan"
                                : "Pengeluaran"
                              : transaction.type}
                          </p>
                          {transaction.proofAttachmentId && (
                            <a
                              href={`/api/bukti/${transaction.proofAttachmentId}`}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 inline-flex min-h-9 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
                            >
                              Lihat bukti
                            </a>
                          )}
                        </div>
                      </div>
                      <p
                        className={cn(
                          "shrink-0 text-right text-sm font-bold tabular-nums sm:text-base",
                          income ? "text-income" : "text-expense",
                        )}
                      >
                        {income ? "+" : "−"}
                        {formatRupiah(transaction.amount)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
