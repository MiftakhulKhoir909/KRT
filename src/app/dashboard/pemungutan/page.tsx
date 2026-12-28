import Link from "next/link";
import { ArrowRight, ReceiptText } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listPaymentCollectionTypes } from "@/features/payments/queries";
import { connection } from "next/server";

export const instant = false;

export default async function PaymentCollectionCardsPage() {
  await connection();
  const types = await listPaymentCollectionTypes();
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Pilih iuran"
        description="Pilih jenis iuran untuk membuka daftar rumah dan mencatat pembayaran."
      />
      {types.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title="Belum ada iuran aktif"
          description="Belum ada iuran aktif yang dapat diproses."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {types.map((type) => (
            <Link
              key={type.id}
              href={`/dashboard/pemungutan/${type.id}`}
              className="group flex min-h-20 items-center gap-3 rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/30 hover:bg-secondary/40"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                <ReceiptText aria-hidden="true" className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{type.nama}</p>
                {type.deskripsi ? (
                  <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
                    {type.deskripsi}
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge variant="secondary" className="hidden sm:inline-flex">
                  Aktif
                </Badge>
                <ArrowRight
                  aria-hidden="true"
                  className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
