import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowRight,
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
    <div className="mx-auto max-w-7xl space-y-7">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {canViewFinance ? "Ringkasan kas" : "Dashboard pengurus"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {access.session.user.name ?? "Pengurus"}
          </p>
        </div>
        {primaryPath !== "/dashboard" && (
          <Button asChild size="sm" variant="outline">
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
            <div className="rounded-2xl bg-primary/5 p-4 sm:p-6">
              <p className="text-sm text-muted-foreground">Saldo kas</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl">
                {formatRupiah(financeData.balance.balance)}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-4 px-1">
              <div>
                <dt className="text-sm text-muted-foreground">Total pemasukan</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-primary sm:text-xl">
                  {formatRupiah(financeData.balance.totalIncome)}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Total pengeluaran</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
                  {formatRupiah(financeData.balance.totalExpense)}
                </dd>
              </div>
            </dl>
          </section>

          <section aria-labelledby="cash-chart-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 id="cash-chart-heading" className="font-semibold">
                Arus kas {year}
              </h2>
              <Link href="/dashboard/buku-kas" className="text-sm font-medium text-primary">
                Buku kas
              </Link>
            </div>
            <CashChart
              data={financeData.monthly.map((item) => ({
                label: item.label,
                income: item.income,
                expense: item.expense,
              }))}
              title={`Grafik pemasukan dan pengeluaran kas tahun ${year}`}
            />
          </section>

          <section aria-labelledby="recent-transactions-heading" className="space-y-2">
            <div className="flex items-center justify-between gap-3 border-b pb-2">
              <h2 id="recent-transactions-heading" className="font-semibold">
                Transaksi terbaru
              </h2>
              <Link href="/dashboard/buku-kas" className="text-sm font-medium text-primary">
                Semua
              </Link>
            </div>
            {financeData.transactions.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">
                Belum ada transaksi kas.
              </p>
            ) : (
              <ul className="divide-y">
                {financeData.transactions.map((transaction) => (
                  <li key={transaction.id}>
                    <Link
                      href={`/dashboard/buku-kas/transaksi/${transaction.id}`}
                      className="flex min-h-16 items-center justify-between gap-3 py-2"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs text-muted-foreground">
                          {formatTanggalISO(transaction.transactionDate)} · {cashCategoryLabel(transaction.category)}
                        </span>
                        <span className="block truncate text-sm font-medium">
                          {transaction.description}
                        </span>
                      </span>
                      <span className={`shrink-0 text-right text-sm font-semibold tabular-nums ${transaction.type === "income" ? "text-primary" : "text-foreground"}`}>
                        {transaction.type === "expense" ? "−" : "+"}
                        {formatRupiah(transaction.amount)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {reviewCounts && (reviewCounts.submitted > 0 || reviewCounts.approved > 0) && (
        <section aria-labelledby="work-reminders-heading" className="space-y-2">
          <h2 id="work-reminders-heading" className="font-semibold">Perlu tindakan</h2>
          <ul className="divide-y rounded-lg border">
            {reviewCounts.submitted > 0 && (
              <li>
                <Link href="/dashboard/pengajuan?status=submitted" className="flex min-h-14 items-center justify-between gap-3 px-3 py-2">
                  <span>{reviewCounts.submitted} pengajuan menunggu pemeriksaan</span>
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            )}
            {reviewCounts.approved > 0 && (
              <li>
                <Link href="/dashboard/pengajuan?status=approved" className="flex min-h-14 items-center justify-between gap-3 px-3 py-2">
                  <span>{reviewCounts.approved} pengajuan menunggu penyelesaian</span>
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            )}
          </ul>
        </section>
      )}

      <section aria-labelledby="shortcuts-heading" className="space-y-2">
        <h2 id="shortcuts-heading" className="font-semibold">Akses cepat</h2>
        {shortcuts.length === 0 ? (
          <p className="py-5 text-sm text-muted-foreground">
            Belum ada modul yang dapat dibuka untuk peran Anda.
          </p>
        ) : (
          <nav aria-label="Akses cepat" className="divide-y rounded-lg border">
            {shortcuts.map(({ title, href, icon: Icon }) => (
              <Link key={href} href={href} className="flex min-h-14 items-center gap-3 px-3 py-2 font-medium transition-colors hover:bg-muted/40">
                <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                <span className="flex-1">{title}</span>
                <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </nav>
        )}
      </section>
    </div>
  );
}
