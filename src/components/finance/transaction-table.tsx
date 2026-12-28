import Link from "next/link";

import {
  CASH_TYPE_LABELS,
  cashCategoryLabel,
  isCashType,
  type CashType,
} from "@/features/finance/logic";
import { formatRupiah, formatTanggalISO, formatTanggalWaktu } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface FinanceTransactionRow {
  id: string;
  type: string;
  category: string;
  amount: number;
  transactionDate: string;
  description: string;
  isPublic: boolean;
  createdAt: Date;
  voidedAt: Date | null;
  voidReason: string | null;
  createdByNama: string;
  voidedByNama: string | null;
}

function TransactionStatus({
  isPublic,
  voided,
}: {
  isPublic: boolean;
  voided: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <span
        className={cn(
          "inline-flex rounded-full border px-2 py-0.5 text-xs font-medium",
          voided
            ? "border-border bg-muted text-muted-foreground"
            : "border-income/25 bg-income/10 text-income",
        )}
      >
        {voided ? "Dibatalkan" : "Sah"}
      </span>
      {isPublic && !voided && (
        <span className="inline-flex rounded-full border border-gold/40 bg-gold/20 px-2 py-0.5 text-xs font-medium text-gold-foreground dark:text-gold">
          Publik
        </span>
      )}
    </div>
  );
}

export function TransactionTable({
  rows,
  emptyMessage = "Belum ada transaksi kas yang tercatat.",
}: {
  rows: FinanceTransactionRow[];
  emptyMessage?: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center text-sm text-muted-foreground">
        {emptyMessage}
      </p>
    );
  }

  return (
    <>
      <ul className="space-y-3 lg:hidden">
        {rows.map((row) => {
          const voided = row.voidedAt !== null;
          const typeLabel = isCashType(row.type)
            ? CASH_TYPE_LABELS[row.type as CashType]
            : row.type;
          const income = row.type === "income";
          return (
            <li
              key={row.id}
              className={cn(
                "space-y-3 rounded-2xl border border-border bg-card p-4",
                voided && "bg-muted/40",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {cashCategoryLabel(row.category)}
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 break-words text-sm text-muted-foreground",
                      voided && "line-through",
                    )}
                  >
                    {row.description}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatTanggalISO(row.transactionDate)} · {typeLabel}
                  </p>
                </div>
                <p
                  className={cn(
                    "shrink-0 text-right text-sm font-bold tabular-nums",
                    voided
                      ? "text-muted-foreground"
                      : income
                        ? "text-income"
                        : "text-expense",
                  )}
                >
                  {income ? "+" : "−"}
                  {formatRupiah(row.amount)}
                </p>
              </div>
              {voided && row.voidReason && (
                <p className="rounded-xl bg-muted/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                  Dibatalkan oleh {row.voidedByNama ?? "—"} pada{" "}
                  {formatTanggalWaktu(row.voidedAt!)}: {row.voidReason}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <TransactionStatus isPublic={row.isPublic} voided={voided} />
                  <span className="text-xs text-muted-foreground">
                    {row.createdByNama}
                  </span>
                </div>
                <Link
                  href={`/dashboard/buku-kas/transaksi/${row.id}`}
                  className="inline-flex min-h-9 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
                >
                  Detail
                </Link>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="hidden overflow-x-auto rounded-2xl border border-border lg:block">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-secondary/60 text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-3 font-medium">Tanggal</th>
              <th scope="col" className="px-3 py-3 font-medium">Kategori</th>
              <th scope="col" className="px-3 py-3 font-medium">Keterangan</th>
              <th scope="col" className="px-3 py-3 text-right font-medium">Nominal</th>
              <th scope="col" className="px-3 py-3 font-medium">Status</th>
              <th scope="col" className="px-3 py-3 font-medium">Dicatat oleh</th>
              <th scope="col" className="px-3 py-3 font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {rows.map((row) => {
              const voided = row.voidedAt !== null;
              const typeLabel = isCashType(row.type)
                ? CASH_TYPE_LABELS[row.type as CashType]
                : row.type;
              const income = row.type === "income";
              return (
                <tr
                  key={row.id}
                  className={voided ? "text-muted-foreground" : "hover:bg-secondary/30"}
                >
                  <td className="whitespace-nowrap px-3 py-3">
                    {formatTanggalISO(row.transactionDate)}
                  </td>
                  <td className="px-3 py-3">
                    <span className="block font-medium">{cashCategoryLabel(row.category)}</span>
                    <span className="text-xs text-muted-foreground">{typeLabel}</span>
                  </td>
                  <td className="max-w-[280px] px-3 py-3">
                    <span className={voided ? "line-through" : undefined}>{row.description}</span>
                    {voided && row.voidReason && (
                      <span className="mt-1 block text-xs">
                        Dibatalkan oleh {row.voidedByNama ?? "—"} pada {formatTanggalWaktu(row.voidedAt!)}: {row.voidReason}
                      </span>
                    )}
                  </td>
                  <td
                    className={cn(
                      "whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums",
                      !voided && (income ? "text-income" : "text-expense"),
                    )}
                  >
                    {income ? "+" : "−"}
                    {formatRupiah(row.amount)}
                  </td>
                  <td className="px-3 py-3">
                    <TransactionStatus isPublic={row.isPublic} voided={voided} />
                  </td>
                  <td className="px-3 py-3">{row.createdByNama}</td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <Link
                      href={`/dashboard/buku-kas/transaksi/${row.id}`}
                      className="font-semibold text-primary underline-offset-4 hover:underline"
                    >
                      Lihat detail
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
