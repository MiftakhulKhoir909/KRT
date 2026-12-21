import Link from "next/link";

import { Feedback } from "@/components/master-data/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { submissionStatusLabel } from "@/features/submissions/labels";
import { listSubmissions } from "@/features/submissions/queries";
import { formatTanggalWaktu } from "@/lib/format";
import type { CollectionSubmissionStatus } from "@/db/schema";
import { connection } from "next/server";

interface SearchParams {
  status?: string | string[];
  page?: string | string[];
  sukses?: string | string[];
  error?: string | string[];
}

function first(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

const statusOptions: CollectionSubmissionStatus[] = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "settled",
];

const statusBadge: Record<CollectionSubmissionStatus, string> = {
  draft: "border-muted-foreground/30 bg-muted text-muted-foreground",
  submitted: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  approved: "border-primary/30 bg-primary/10 text-primary",
  rejected: "border-destructive/30 bg-destructive/10 text-destructive",
  settled: "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300",
};

export const instant = false;

export default async function SubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  const params = await searchParams;
  const statusValue = first(params.status) ?? "";
  const status = statusOptions.includes(statusValue as CollectionSubmissionStatus)
    ? statusValue
    : "";
  const page = Number(first(params.page) ?? "1");
  const data = await listSubmissions({
    status: status || undefined,
    page: Number.isFinite(page) ? page : 1,
  });

  function pageHref(nextPage: number) {
    const query = new URLSearchParams({ page: String(nextPage) });
    if (status) query.set("status", status);
    return `/dashboard/pengajuan?${query.toString()}`;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="pt-4">
        <h1 className="text-xl font-medium tracking-tight">Pengajuan</h1>
      </header>
      <Feedback success={first(params.sukses)} error={first(params.error)} />

      <Card>
        <CardContent className="space-y-4 p-3 sm:p-4">
          <form method="get" className="grid gap-3 sm:grid-cols-[200px_auto]">
            <select
              name="status"
              aria-label="Filter status pengajuan"
              defaultValue={status}
              className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
            >
              <option value="">Semua status</option>
              {statusOptions.map((option) => (
                <option key={option} value={option}>
                  {submissionStatusLabel(option)}
                </option>
              ))}
            </select>
            <div className="flex items-end gap-2">
              <Button type="submit" variant="secondary">Terapkan filter</Button>
            </div>
          </form>

          {data.rows.length === 0 ? (
            <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Belum ada pengajuan yang sesuai.
            </p>
          ) : (
            <div className="divide-y rounded-xl border">
              {data.rows.map((row) => {
                const badgeClass =
                  statusBadge[row.status as CollectionSubmissionStatus] ??
                  statusBadge.draft;
                return (
                  <Link
                    key={row.id}
                    href={`/dashboard/pengajuan/${row.id}`}
                    className="flex items-center gap-3 px-3 py-3 transition-colors hover:bg-muted/40"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{row.periodNama}</p>
                      <p className="truncate text-xs text-muted-foreground">{row.jenisNama}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {row.submittedAt
                          ? `${formatTanggalWaktu(row.submittedAt)}${row.submittedByNama ? ` · ${row.submittedByNama}` : ""}`
                          : "Belum diajukan"}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-sm border px-2 py-1 text-xs ${badgeClass}`}>
                      {submissionStatusLabel(row.status)}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}

          {data.totalPages > 1 && (
            <nav aria-label="Halaman daftar pengajuan" className="flex items-center justify-between text-sm">
              <span>Halaman {data.page} dari {data.totalPages}</span>
              <div className="flex gap-2">
                {data.page > 1 && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={pageHref(data.page - 1)}>Sebelumnya</Link>
                  </Button>
                )}
                {data.page < data.totalPages && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={pageHref(data.page + 1)}>Berikutnya</Link>
                  </Button>
                )}
              </div>
            </nav>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
