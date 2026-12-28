import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { listMonthlyCollectionCards } from "@/features/collections/monthly-queries";
import { formatRupiah } from "@/lib/format";
import { indonesianMonthName } from "@/features/collections/monthly";
import { connection } from "next/server";

export const instant = false;

export default async function CollectionsHomePage() {
  await connection();
  const collections = await listMonthlyCollectionCards();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Pengelolaan iuran"
        description="Atur jenis iuran bulanan, periode, dan kewajiban rumah."
        actions={
          <Button asChild>
            <Link href="/dashboard/pungutan/baru">Tambah iuran</Link>
          </Button>
        }
      />

      {collections.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <p className="font-semibold">Belum ada iuran bulanan.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Buat iuran untuk menyiapkan periode dan kewajiban rumah.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="divide-y divide-border/70 rounded-2xl border border-border bg-card">
          {collections.map((collection) => (
            <li key={collection.id}>
              <Link
                href={`/dashboard/pungutan/${collection.id}`}
                className="block px-4 py-3.5 transition-colors hover:bg-secondary/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold leading-tight sm:text-base">
                      {collection.nama}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                      {collection.startMonth
                        ? indonesianMonthName(`${collection.startMonth}-01`)
                        : "—"}
                      {collection.endMonth
                        ? ` – ${indonesianMonthName(`${collection.endMonth}-01`)}`
                        : ""}
                    </p>
                  </div>
                  <Badge variant="outline">
                    {collection.status}
                  </Badge>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:mt-2.5 sm:grid-cols-4 sm:gap-y-2">
                  <div className="flex items-baseline justify-between gap-2 sm:block">
                    <dt className="text-[11px] leading-tight text-muted-foreground sm:text-xs">Nominal/bulan</dt>
                    <dd className="text-[13px] font-medium leading-tight tabular-nums sm:mt-0.5 sm:text-sm">
                      {formatRupiah(collection.nominalPerBulan)}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 sm:block">
                    <dt className="text-[11px] leading-tight text-muted-foreground sm:text-xs">Periode</dt>
                    <dd className="text-[13px] font-medium leading-tight tabular-nums sm:mt-0.5 sm:text-sm">
                      {collection.periodCount} bulan
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 sm:block">
                    <dt className="text-[11px] leading-tight text-muted-foreground sm:text-xs">Kewajiban</dt>
                    <dd className="text-[13px] font-medium leading-tight tabular-nums sm:mt-0.5 sm:text-sm">
                      {collection.obligationCount}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 sm:block">
                    <dt className="text-[11px] leading-tight text-muted-foreground sm:text-xs">Lunas</dt>
                    <dd className="text-[13px] font-medium leading-tight tabular-nums sm:mt-0.5 sm:text-sm">
                      {collection.paidCount}
                    </dd>
                  </div>
                </dl>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
