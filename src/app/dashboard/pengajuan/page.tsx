import Link from "next/link";

import { Feedback } from "@/components/master-data/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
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
  draft: "border-border bg-muted text-muted-foreground",
  submitted: "border-gold/50 bg-gold/20 text-gold-foreground dark:text-gold",
  approved: "border-income/25 bg-income/10 text-income",
  rejected: "border-destructive/25 bg-destructive/10 text-destructive",
  settled: "border-primary/25 bg-primary/10 text-primary",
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
      <PageHeader
        title="Pengajuan"
        description="Periksa hasil pemungutan, setujui atau tolak dengan alasan, lalu selesaikan ke buku kas."
      />
      <Feedback success={first(params.sukses)} error={first(params.error)} />

      <Card>
        <CardContent className="space-y-4 p-3 sm:p-4">
          <form method="get" className="grid gap-3 sm:grid-cols-[200px_auto]">
            <select
              name="status"
              aria-label="Filter status pengajuan"
              defaultValue={status}
              className="field-select"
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
            <p className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center text-sm text-muted-foreground">
              Belum ada pengajuan yang sesuai.
            </p>
          ) : (
            <div className="divide-y divide-border/70 rounded-2xl border border-border bg-card">
              {data.rows.map((row) => {
                const badgeClass =
                  statusBadge[row.status as CollectionSubmissionStatus] ??
                  statusBadge.draft;
                return (
                  <Link
                    key={row.id}
                    href={`/dashboard/pengajuan/${row.id}`}
                    className="flex min-h-16 items-center gap-3 px-3.5 py-3 transition-colors hover:bg-secondary/40"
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
                    <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${badgeClass}`}>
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
