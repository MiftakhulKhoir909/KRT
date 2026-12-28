import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ClipboardCheck,
  Database,
  House,
  ReceiptText,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { CashChart } from "@/components/finance/cash-chart";
import { Feedback } from "@/components/master-data/feedback";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { authOptions } from "@/features/auth/options";
import { hasPermission } from "@/features/auth/roles";
import { getDashboardAccess, getRoleDashboardPath } from "@/features/auth/session";
import { canAccessDataManagement } from "@/features/data-management/catalog";
import {
  cashCategoryLabel,
  todayJakarta,
} from "@/features/finance/logic";
import {
  getCashBalance,
  listFinanceTransactions,
  listMonthlyCashTotals,
} from "@/features/finance/queries";
import { listSubmissions } from "@/features/submissions/queries";
import { formatRupiah, formatTanggalISO } from "@/lib/format";

export const instant = false;

interface Shortcut {
  title: string;
  href: string;
  icon: LucideIcon;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  await connection();
  const [session, params] = await Promise.all([
    getServerSession(authOptions),
    searchParams,
  ]);
  const access = getDashboardAccess(session);
  if (!access.ok) redirect(access.redirect);

  const errorParam = Array.isArray(params.error)
    ? params.error[0]
    : params.error;
  const roles = access.session.user.roles ?? [];
  const canViewFinance = hasPermission(roles, "finance:view");
  const canReviewSubmissions = hasPermission(roles, "submissions:review");
  const canSettle = hasPermission(roles, "finance:settle");
  const year = Number(todayJakarta(new Date()).slice(0, 4));

  const [financeData, reviewCounts] = await Promise.all([
    canViewFinance
      ? Promise.all([
          getCashBalance(),
          listMonthlyCashTotals(year),
          listFinanceTransactions({ status: "valid", page: 1 }),
        ]).then(([balance, monthly, transactions]) => ({
          balance,
          monthly,
          transactions: transactions.rows.slice(0, 5),
        }))
      : Promise.resolve(null),
    canReviewSubmissions
      ? Promise.all([
          listSubmissions({ status: "submitted", page: 1 }),
          canSettle
            ? listSubmissions({ status: "approved", page: 1 })
            : Promise.resolve(null),
        ]).then(([submitted, approved]) => ({
          submitted: submitted.total,
          approved: approved?.total ?? 0,
        }))
      : Promise.resolve(null),
  ]);

  const shortcuts: Shortcut[] = [];
  if (hasPermission(roles, "households:view")) {
    shortcuts.push({ title: "Data rumah", href: "/dashboard/rumah", icon: House });
  }
  if (hasPermission(roles, "collections:configure")) {
    shortcuts.push({ title: "Iuran bulanan", href: "/dashboard/pungutan", icon: ReceiptText });
  }
  if (hasPermission(roles, "payments:record")) {
    shortcuts.push({ title: "Pemungutan", href: "/dashboard/pemungutan", icon: Wallet });
  }
  if (canReviewSubmissions) {
    shortcuts.push({ title: "Pengajuan", href: "/dashboard/pengajuan", icon: ClipboardCheck });
  }
  if (canViewFinance) {
    shortcuts.push({ title: "Buku kas", href: "/dashboard/buku-kas", icon: Wallet });
    shortcuts.push({ title: "Laporan", href: "/dashboard/laporan", icon: BookOpen });
  }
  if (canAccessDataManagement(roles)) {
    shortcuts.push({ title: "Manajemen data", href: "/dashboard/manajemen-data", icon: Database });
  }
  if (hasPermission(roles, "users:manage")) {
    shortcuts.push({ title: "Pengguna", href: "/dashboard/pengguna", icon: Users });
  }

  const primaryPath = getRoleDashboardPath(roles);

  return (
    <div className="mx-auto max-w-7xl space-y-6 sm:space-y-8">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {canViewFinance ? "Ringkasan kas" : "Dashboard pengurus"}
          </h1>
          <p className="mt-1 truncate text-sm text-muted-foreground">
            {access.session.user.name ?? "Pengurus"}
          </p>
        </div>
        {primaryPath !== "/dashboard" && (
          <Button asChild size="sm" variant="outline" className="shrink-0">
            <Link href={primaryPath}>
              Tugas utama
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        )}
      </header>

      <Feedback error={errorParam} />

      {financeData && (
        <>
          <section aria-label="Ringkasan keuangan" className="space-y-4">
            <div className="hero-card rounded-3xl p-5 sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-primary-foreground/75 uppercase">
                    <Wallet aria-hidden="true" className="size-4" />
                    Saldo kas
                  </p>
                  <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight break-words sm:text-5xl">
                    {formatRupiah(financeData.balance.balance)}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="hidden size-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-gold sm:flex"
                >
                  <Wallet className="size-5" />
                </span>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link
                  href="/dashboard/buku-kas"
                  className="inline-flex min-h-10 items-center rounded-xl bg-white/10 px-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-white/20"
                >
                  Buka buku kas
                </Link>
                <Link
                  href="/dashboard/buku-kas/pengeluaran"
                  className="inline-flex min-h-10 items-center rounded-xl bg-white/10 px-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-white/20"
                >
                  Catat pengeluaran
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
              <StatCard
                label="Total pemasukan"
                value={formatRupiah(financeData.balance.totalIncome)}
                icon={ArrowDownLeft}
                tone="income"
              />
              <StatCard
                label="Total pengeluaran"
                value={formatRupiah(financeData.balance.totalExpense)}
                icon={ArrowUpRight}
                tone="expense"
              />
            </div>
          </section>

          <section aria-labelledby="cash-chart-heading">
            <Card>
              <CardHeader className="flex-row items-center justify-between gap-3">
                <CardTitle id="cash-chart-heading">Arus kas {year}</CardTitle>
                <Link
                  href="/dashboard/buku-kas"
                  className="inline-flex min-h-9 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
                >
                  Buku kas
                </Link>
              </CardHeader>
              <CardContent>
                <CashChart
                  data={financeData.monthly.map((item) => ({
                    label: item.label,
                    income: item.income,
                    expense: item.expense,
                  }))}
                  title={`Grafik pemasukan dan pengeluaran kas tahun ${year}`}
                />
              </CardContent>
            </Card>
          </section>

          <section aria-labelledby="recent-transactions-heading">
            <Card>
              <CardHeader className="flex-row items-center justify-between gap-3">
                <CardTitle id="recent-transactions-heading">
                  Transaksi terbaru
                </CardTitle>
                <Link
                  href="/dashboard/buku-kas"
                  className="inline-flex min-h-9 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
                >
                  Semua
                </Link>
              </CardHeader>
              <CardContent>
                {financeData.transactions.length === 0 ? (
                  <EmptyState
                    icon={Wallet}
                    title="Belum ada transaksi kas"
                    description="Transaksi yang dicatat akan tampil di sini."
                  />
                ) : (
                  <ul className="-mx-1 divide-y divide-border/70">
                    {financeData.transactions.map((transaction) => {
                      const income = transaction.type === "income";
                      return (
                        <li key={transaction.id}>
                          <Link
                            href={`/dashboard/buku-kas/transaksi/${transaction.id}`}
                            className="flex min-h-16 items-center gap-3 rounded-xl px-1 py-2.5 transition-colors hover:bg-secondary/50"
                          >
                            <span
                              className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${
                                income
                                  ? "bg-income/10 text-income"
                                  : "bg-expense/10 text-expense"
                              }`}
                            >
                              {income ? (
                                <ArrowDownLeft aria-hidden="true" className="size-4" />
                              ) : (
                                <ArrowUpRight aria-hidden="true" className="size-4" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">
                                {transaction.description}
                              </span>
                              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                                {formatTanggalISO(transaction.transactionDate)} ·{" "}
                                {cashCategoryLabel(transaction.category)}
                              </span>
                            </span>
                            <span
                              className={`shrink-0 text-right text-sm font-bold tabular-nums ${
                                income ? "text-income" : "text-expense"
                              }`}
                            >
                              {income ? "+" : "−"}
                              {formatRupiah(transaction.amount)}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </section>
        </>
      )}

      {reviewCounts && (reviewCounts.submitted > 0 || reviewCounts.approved > 0) && (
        <section aria-labelledby="work-reminders-heading">
          <Card className="border-gold/50 bg-gold/10">
            <CardHeader>
              <CardTitle id="work-reminders-heading">Perlu tindakan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {reviewCounts.submitted > 0 && (
                <Link
                  href="/dashboard/pengajuan?status=submitted"
                  className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-gold/40 bg-card px-3.5 py-2.5 transition-colors hover:border-primary/30"
                >
                  <span className="text-sm font-medium">
                    {reviewCounts.submitted} pengajuan menunggu pemeriksaan
                  </span>
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              )}
              {reviewCounts.approved > 0 && (
                <Link
                  href="/dashboard/pengajuan?status=approved"
                  className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-gold/40 bg-card px-3.5 py-2.5 transition-colors hover:border-primary/30"
                >
                  <span className="text-sm font-medium">
                    {reviewCounts.approved} pengajuan menunggu penyelesaian
                  </span>
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      <section aria-labelledby="shortcuts-heading" className="space-y-3">
        <h2 id="shortcuts-heading" className="text-lg font-bold tracking-tight">
          Akses cepat
        </h2>
        {shortcuts.length === 0 ? (
          <EmptyState
            title="Belum ada modul yang dapat dibuka"
            description="Belum ada modul yang dapat dibuka untuk peran Anda."
          />
        ) : (
          <nav
            aria-label="Akses cepat"
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4"
          >
            {shortcuts.map(({ title, href, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="group flex min-h-20 items-center gap-3 rounded-2xl border border-border bg-card p-3.5 transition-colors hover:border-primary/30 hover:bg-secondary/40"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <span className="min-w-0 flex-1 text-sm font-semibold leading-snug">
                  {title}
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                />
              </Link>
            ))}
          </nav>
        )}
      </section>
    </div>
  );
}
