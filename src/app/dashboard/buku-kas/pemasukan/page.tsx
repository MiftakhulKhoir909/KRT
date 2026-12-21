import Link from "next/link";

import { ManualTransactionForm } from "@/components/finance/manual-transaction-form";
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
import { hasPermission } from "@/features/auth/roles";
import { listFinanceTransactions } from "@/features/finance/queries";
import { requireServerPermission } from "@/server/authorization";
import { connection } from "next/server";

interface SearchParams {
  page?: string | string[];
  sukses?: string | string[];
  error?: string | string[];
}

function first(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

export const instant = false;

export default async function IncomePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  const params = await searchParams;
  const actor = await requireServerPermission("finance:view");
  const canManage = hasPermission(actor.roles, "finance:manage");
  const page = Number(first(params.page) ?? "1");
  const transactions = await listFinanceTransactions({
    type: "income",
    status: "all",
    page,
  });

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <Button asChild variant="ghost" size="sm">
        <Link href="/dashboard/buku-kas">← Kembali ke Buku Kas</Link>
      </Button>

      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Pemasukan</h1>
        <p className="text-muted-foreground">
          Pemasukan pungutan RT dibuat otomatis saat pengajuan diselesaikan.
          Pemasukan lain dicatat langsung di sini dan berlaku sebagai transaksi sah.
        </p>
      </header>

      <Feedback success={first(params.sukses)} error={first(params.error)} />

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>Catat pemasukan lain</CardTitle>
            <CardDescription>
              Kategori Pungutan RT hanya dibuat sistem melalui penyelesaian pengajuan.
              Transaksi baru bersifat privat sampai ditandai publik.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ManualTransactionForm type="income" />
          </CardContent>
        </Card>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Anda hanya dapat melihat data keuangan. Pencatatan pemasukan dilakukan oleh
          Bendahara atau Super Admin.
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>
            Riwayat pemasukan{" "}
            <span className="text-muted-foreground">({transactions.total})</span>
          </CardTitle>
          <CardDescription>
            Termasuk transaksi yang telah dibatalkan beserta alasannya.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <TransactionTable
            rows={transactions.rows}
            emptyMessage="Belum ada pemasukan yang tercatat."
          />
          {transactions.totalPages > 1 && (
            <div className="flex items-center justify-between gap-3 text-sm">
              <p className="text-muted-foreground">
                Halaman {transactions.page} dari {transactions.totalPages}
              </p>
              <div className="flex gap-2">
                {transactions.page > 1 && (
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={
                        transactions.page > 2
                          ? `/dashboard/buku-kas/pemasukan?page=${transactions.page - 1}`
                          : "/dashboard/buku-kas/pemasukan"
                      }
                    >
                      Sebelumnya
                    </Link>
                  </Button>
                )}
                {transactions.page < transactions.totalPages && (
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={`/dashboard/buku-kas/pemasukan?page=${transactions.page + 1}`}
                    >
                      Berikutnya
                    </Link>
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
