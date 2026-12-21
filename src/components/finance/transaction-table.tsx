import Link from "next/link";

import {
  CASH_TYPE_LABELS,
  cashCategoryLabel,
  isCashType,
} from "@/features/finance/logic";
import { formatRupiah, formatTanggalISO, formatTanggalWaktu } from "@/lib/format";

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
    <div className="flex flex-wrap gap-1">
      <span
        className={`inline-flex rounded-full border px-2 py-0.5 text-xs ${
          voided
            ? "border-muted-foreground/30 bg-muted text-muted-foreground"
            : "border-primary/30 bg-primary/10 text-primary"
        }`}
      >
        {voided ? "Dibatalkan" : "Sah"}
      </span>
      {isPublic && !voided && (
        <span className="inline-flex rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-800 dark:text-amber-300">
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
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        {emptyMessage}
      </p>
    );
  }

  return (
    <>
      <ul className="divide-y rounded-lg border lg:hidden">
        {rows.map((row) => {
          const voided = row.voidedAt !== null;
          const typeLabel = isCashType(row.type)
            ? CASH_TYPE_LABELS[row.type]
            : row.type;
          return (
            <li key={row.id} className="space-y-2 px-3 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">
                    {formatTanggalISO(row.transactionDate)} · {typeLabel}
                  </p>
                  <p className="mt-0.5 font-medium">
                    {cashCategoryLabel(row.category)}
                  </p>
                  <p className={`break-words text-sm text-muted-foreground ${voided ? "line-through" : ""}`}>
                    {row.description}
                  </p>
                </div>
                <p className="shrink-0 text-right text-sm font-semibold tabular-nums">
                  {row.type === "expense" ? "−" : "+"}
                  {formatRupiah(row.amount)}
                </p>
              </div>
              {voided && row.voidReason && (
                <p className="text-xs text-muted-foreground">
                  Dibatalkan oleh {row.voidedByNama ?? "—"} pada {formatTanggalWaktu(row.voidedAt!)}: {row.voidReason}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <TransactionStatus isPublic={row.isPublic} voided={voided} />
                  <span className="text-xs text-muted-foreground">
                    {row.createdByNama}
                  </span>
                </div>
                <Link
                  href={`/dashboard/buku-kas/transaksi/${row.id}`}
                  className="inline-flex min-h-9 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  Detail
                </Link>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="hidden overflow-x-auto rounded-lg border lg:block">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Tanggal</th>
              <th scope="col" className="px-3 py-2 font-medium">Kategori</th>
              <th scope="col" className="px-3 py-2 font-medium">Keterangan</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Nominal</th>
              <th scope="col" className="px-3 py-2 font-medium">Status</th>
              <th scope="col" className="px-3 py-2 font-medium">Dicatat oleh</th>
              <th scope="col" className="px-3 py-2 font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => {
              const voided = row.voidedAt !== null;
              const typeLabel = isCashType(row.type)
                ? CASH_TYPE_LABELS[row.type]
                : row.type;
              return (
                <tr key={row.id} className={voided ? "text-muted-foreground" : undefined}>
                  <td className="whitespace-nowrap px-3 py-2">
                    {formatTanggalISO(row.transactionDate)}
                  </td>
                  <td className="px-3 py-2">
                    <span className="block font-medium">{cashCategoryLabel(row.category)}</span>
                    <span className="text-xs text-muted-foreground">{typeLabel}</span>
                  </td>
                  <td className="max-w-[280px] px-3 py-2">
                    <span className={voided ? "line-through" : undefined}>{row.description}</span>
                    {voided && row.voidReason && (
                      <span className="mt-1 block text-xs">
                        Dibatalkan oleh {row.voidedByNama ?? "—"} pada {formatTanggalWaktu(row.voidedAt!)}: {row.voidReason}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    {row.type === "expense" ? "−" : "+"}
                    {formatRupiah(row.amount)}
                  </td>
                  <td className="px-3 py-2">
                    <TransactionStatus isPublic={row.isPublic} voided={voided} />
                  </td>
                  <td className="px-3 py-2">{row.createdByNama}</td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <Link
                      href={`/dashboard/buku-kas/transaksi/${row.id}`}
                      className="font-medium text-primary underline-offset-4 hover:underline"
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
