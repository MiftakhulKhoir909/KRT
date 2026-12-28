import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";

import { Feedback } from "@/components/master-data/feedback";
import { CollectionMatrix } from "@/components/payments/collection-matrix";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { collectionPeriods } from "@/db/schema";
import { formatRupiah } from "@/lib/format";
import { submitCollectionResult } from "@/features/payments/actions";
import { getCollectionMatrix } from "@/features/payments/matrix-queries";
import { connection } from "next/server";

export const instant = false;

export default async function CollectionMatrixPage({
  params,
  searchParams,
}: {
  params: Promise<{ typeId: string }>;
  searchParams: Promise<{ sukses?: string; error?: string }>;
}) {
  await connection();
  const [{ typeId }, messages] = await Promise.all([params, searchParams]);
  let resolvedTypeId = typeId;
  let workspace = await getCollectionMatrix(resolvedTypeId);
  if (!workspace) {
    const [period] = await getDb()
      .select({ collectionTypeId: collectionPeriods.collectionTypeId })
      .from(collectionPeriods)
      .where(eq(collectionPeriods.id, typeId))
      .limit(1);
    if (period) {
      resolvedTypeId = period.collectionTypeId;
      workspace = await getCollectionMatrix(resolvedTypeId);
    }
  }
  if (!workspace) notFound();

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">
          {workspace.type.nama}
          {workspace.type.nominal !== null && (
            <span className="font-normal text-muted-foreground">
              {" "}— {formatRupiah(workspace.type.nominal)}
            </span>
          )}
        </h1>
      </header>

      <Feedback success={messages.sukses} error={messages.error} />

      {workspace.periods.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center text-sm text-muted-foreground">
          Belum ada periode yang ditugaskan kepada Anda.
        </p>
      ) : (
        <section aria-labelledby="matrix-heading" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="matrix-heading" className="text-lg font-bold tracking-tight">
                Pembayaran rumah
              </h2>
              <p className="text-sm text-muted-foreground">
                Centang rumah yang sudah membayar, lalu simpan semua sekaligus.
              </p>
            </div>
          </div>
          <CollectionMatrix
            typeId={workspace.type.id}
            periods={workspace.periods}
            matrix={workspace.matrix}
          >
            <tr>
              <th
                scope="row"
                className="sticky left-0 z-10 min-w-36 bg-secondary/60 px-3 py-3 text-left font-medium sm:min-w-48"
              >
                Ajukan
              </th>
              {workspace.periods.map((period) => {
                const submission = period.submissionStatus;
                const canSubmit =
                  period.status === "active" &&
                  (!submission || submission === "draft" || submission === "rejected");
                const statusText =
                  period.status !== "active"
                    ? period.status === "closed"
                      ? "Ditutup"
                      : "Draft"
                    : submission === "submitted"
                      ? "Diajukan"
                      : submission === "approved"
                        ? "Disetujui"
                        : submission === "settled"
                          ? "Diselesaikan"
                          : submission === "rejected"
                            ? "Ditolak"
                            : "Belum diajukan";

                return (
                  <td
                    key={period.id}
                    className="min-w-28 px-2 py-2 text-center"
                  >
                    {canSubmit ? (
                      <form action={submitCollectionResult.bind(null, period.id)}>
                        <Button
                          type="submit"
                          size="xs"
                          variant={submission === "rejected" ? "outline" : "default"}
                          className="min-h-11"
                        >
                          {submission === "rejected" ? "Ajukan ulang" : "Ajukan"}
                        </Button>
                      </form>
                    ) : (
                      <span className="text-xs text-muted-foreground">{statusText}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          </CollectionMatrix>
        </section>
      )}
    </div>
  );
}
