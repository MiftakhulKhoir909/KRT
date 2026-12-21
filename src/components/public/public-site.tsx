import Link from "next/link";
import { Wallet } from "lucide-react";

import { CashChart } from "@/components/finance/cash-chart";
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
    <header className="sticky top-0 z-30 border-b bg-background">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold" aria-label={`${APP_NAME} - beranda`}>
          <Wallet aria-hidden="true" className="size-5 text-primary" />
          <span>{APP_NAME}</span>
        </Link>
        <Link
          href="/login"
          className="inline-flex min-h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
        >
          Masuk
        </Link>
      </div>
    </header>
  );
}

export function PublicSiteFooter() {
  return (
    <footer className="mt-auto border-t">
      <div className="mx-auto max-w-6xl px-4 py-4 text-xs text-muted-foreground sm:px-6">
        {APP_NAME} · Transparansi keuangan warga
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
    <div className="space-y-8">
      <section aria-label="Ringkasan kas publik" className="space-y-5">
        <div className="rounded-xl bg-muted/50 p-4 sm:p-6">
          <p className="text-sm text-muted-foreground">Saldo kas saat ini</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-primary sm:text-4xl">
            {formatRupiah(summary.balance)}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-4 px-1">
          <div>
            <dt className="text-sm text-muted-foreground">Pemasukan kumulatif</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
              {formatRupiah(summary.totalIncome)}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Pengeluaran kumulatif</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
              {formatRupiah(summary.totalExpense)}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="public-chart-heading" className="space-y-3">
        <h2 id="public-chart-heading" className="font-semibold">
          Arus kas {year}
        </h2>
        <CashChart
          data={monthly.map((item) => ({
            label: item.label,
            income: item.income,
            expense: item.expense,
          }))}
          title={`Grafik arus kas bulanan publik tahun ${year}`}
        />
      </section>

      <section aria-labelledby="public-transactions-heading" className="space-y-2">
        <div className="border-b pb-2">
          <h2 id="public-transactions-heading" className="font-semibold">
            Transaksi publik
          </h2>
        </div>

        {transactions.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Belum ada transaksi yang dipublikasikan.
          </p>
        ) : (
          <ul className="divide-y">
            {transactions.map((transaction) => (
              <li
                key={transaction.key}
                className="flex items-start justify-between gap-3 py-3 first:pt-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">
                    {formatTanggalISO(transaction.transactionDate)} ·{" "}
                    {isCashType(transaction.type)
                      ? transaction.type === "income"
                        ? "Pemasukan"
                        : "Pengeluaran"
                      : transaction.type}
                  </p>
                  <p className="mt-0.5 font-medium">
                    {cashCategoryLabel(transaction.category)}
                  </p>
                  {transaction.description && (
                    <p className="break-words text-sm text-muted-foreground">
                      {transaction.description}
                    </p>
                  )}
                  {transaction.proofAttachmentId && (
                    <a
                      href={`/api/bukti/${transaction.proofAttachmentId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex min-h-9 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
                    >
                      Lihat bukti
                    </a>
                  )}
                </div>
                <p
                  className={cn(
                    "shrink-0 text-right text-sm font-semibold tabular-nums sm:text-base",
                    transaction.type === "income" ? "text-primary" : "text-foreground",
                  )}
                >
                  {transaction.type === "expense" ? "−" : "+"}
                  {formatRupiah(transaction.amount)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
