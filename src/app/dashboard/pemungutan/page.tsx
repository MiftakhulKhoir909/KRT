import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { listPaymentCollectionTypes } from "@/features/payments/queries";
import { connection } from "next/server";

export const instant = false;

export default async function PaymentCollectionCardsPage() {
  await connection();
  const types = await listPaymentCollectionTypes();
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="pt-4">
        <h1 className="text-xl font-medium tracking-tight">Pilih iuran</h1>
      </header>
      {types.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          Belum ada iuran aktif yang dapat diproses.
        </p>
      ) : (
        <div className="divide-y rounded-xl border">
          {types.map((type) => (
            <Link
              key={type.id}
              href={`/dashboard/pemungutan/${type.id}`}
              className="flex min-h-16 items-center justify-between gap-3 px-3 py-3 transition-colors hover:bg-muted/40"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold">{type.nama}</p>
                {type.deskripsi && <p className="truncate text-xs text-muted-foreground">{type.deskripsi}</p>}
              </div>
              <Badge variant="secondary">Aktif</Badge>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
