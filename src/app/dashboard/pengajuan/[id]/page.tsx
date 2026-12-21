import Link from "next/link";
import { notFound } from "next/navigation";

import { Feedback } from "@/components/master-data/feedback";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { settleSubmission } from "@/features/finance/actions";
import { todayJakarta } from "@/features/finance/logic";
import {
  PAYMENT_STATUS_LABELS,
  type PaymentDisplayStatus,
} from "@/features/payments/logic";
import { approveSubmission, rejectSubmission } from "@/features/submissions/actions";
import { submissionStatusLabel } from "@/features/submissions/labels";
import { getSubmissionDetail } from "@/features/submissions/queries";
import {
  formatRupiah,
  formatTanggalISO,
  formatTanggalWaktu,
} from "@/lib/format";
import { connection } from "next/server";

const PAYMENT_STATUS_STYLE: Record<PaymentDisplayStatus, string> = {
  belum_bayar: "border-destructive/30 bg-destructive/10 text-destructive",
  lunas: "border-primary/30 bg-primary/10 text-primary",
  dikecualikan: "border-muted-foreground/30 bg-muted text-muted-foreground",
};

const SUBMISSION_STATUS_STYLE: Record<string, string> = {
  draft: "border-muted-foreground/30 bg-muted text-muted-foreground",
  submitted: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  approved: "border-primary/30 bg-primary/10 text-primary",
  rejected: "border-destructive/30 bg-destructive/10 text-destructive",
  settled: "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300",
};

export const instant = false;

export default async function SubmissionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sukses?: string; error?: string }>;
}) {
  await connection();
  const [{ id }, messages] = await Promise.all([params, searchParams]);
  const detail = await getSubmissionDetail(id);
  if (!detail) notFound();

  const {
    submission,
    obligations,
    payments,
    summary,
    settlement,
    canReview,
    canSettle,
    isOwnSubmission,
  } = detail;
  const paidObligations = obligations.filter(
    (row) => row.obligationStatus === "included" && row.totalDibayar > 0,
  );
  const statusStyle =
    SUBMISSION_STATUS_STYLE[submission.status] ??
    "border-muted-foreground/30 bg-muted text-muted-foreground";

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link
        href="/dashboard/pengajuan"
        className="inline-flex min-h-10 items-center text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        ← Daftar pengajuan
      </Link>

      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Pengajuan {submission.jenisNama}
        </h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Periode: {submission.periodNama}</span>
          <span
            className={`rounded-full border px-2 py-0.5 text-xs ${statusStyle}`}
          >
            {submissionStatusLabel(submission.status)}
          </span>
        </div>
      </header>

      <Feedback success={messages.sukses} error={messages.error} />

      {submission.status === "rejected" && submission.rejectionReason && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-3 text-sm text-destructive"
        >
          <p className="font-medium">Alasan penolakan</p>
          <p className="mt-1 whitespace-pre-wrap">{submission.rejectionReason}</p>
        </div>
      )}

      <section aria-label="Ringkasan pembayaran" className="space-y-4">
        <div className="rounded-2xl bg-primary/5 p-4 sm:p-6">
          <p className="text-sm text-muted-foreground">Total terkumpul</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl">
            {formatRupiah(summary.totalDibayar)}
          </p>
        </div>
        <p className="px-1 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{paidObligations.length} rumah</span> sudah membayar
        </p>
      </section>

      <section aria-labelledby="payment-list-heading" className="space-y-2">
        <div className="flex items-baseline justify-between gap-3 border-b pb-2">
          <h2 id="payment-list-heading" className="font-semibold">
            Rincian pembayaran
          </h2>
          <span className="text-xs text-muted-foreground">
            {paidObligations.length} rumah
          </span>
        </div>
        {paidObligations.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">
            Belum ada pembayaran sah pada periode ini.
          </p>
        ) : (
          <ul className="divide-y">
            {paidObligations.map((row) => (
              <li
                key={row.obligationId}
                className="flex min-h-12 items-center justify-between gap-3 py-2"
              >
                <span className="font-medium">{row.kodeRumah}</span>
                <span className="tabular-nums">{formatRupiah(row.totalDibayar)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {submission.status === "submitted" && canReview && (
        <section aria-labelledby="review-actions-heading" className="space-y-3 border-t pt-4">
          <h2 id="review-actions-heading" className="font-semibold">
            Keputusan pengajuan
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <form action={approveSubmission.bind(null, submission.id)}>
              <Button type="submit" className="w-full">
                Setujui
              </Button>
            </form>
            <form
              action={rejectSubmission.bind(null, submission.id)}
              className="space-y-2"
            >
              <label className="grid gap-2 text-sm font-medium">
                Alasan penolakan <span className="text-destructive">*</span>
                <Textarea
                  name="alasan"
                  required
                  maxLength={500}
                  placeholder="Tulis bagian yang perlu diperbaiki"
                />
              </label>
              <Button type="submit" variant="destructive" className="w-full">
                Tolak
              </Button>
            </form>
          </div>
        </section>
      )}

      {submission.status === "submitted" && isOwnSubmission && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-3 text-sm text-amber-900 dark:text-amber-200">
          Anda mengajukan laporan ini, jadi pengajuan tidak dapat Anda periksa sendiri.
        </p>
      )}

      {(submission.status === "approved" ||
        (submission.status === "settled" && settlement)) && (
        <section aria-labelledby="settlement-heading" className="space-y-4 border-t pt-4">
          <div>
            <h2 id="settlement-heading" className="font-semibold">
              Penyelesaian
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Pemasukan dicatat setelah pengajuan disetujui. Biaya operasional tetap dicatat terpisah.
            </p>
          </div>

          {submission.status === "approved" && (
            <>
              <div>
                <p className="text-sm text-muted-foreground">
                  Nominal bruto dari pembayaran sah
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {formatRupiah(summary.totalDibayar)}
                </p>
              </div>

              {summary.totalDibayar <= 0 && (
                <p role="alert" className="text-sm text-destructive">
                  Belum ada pembayaran sah sehingga pengajuan belum dapat diselesaikan.
                </p>
              )}

              {canSettle ? (
                <form
                  action={settleSubmission.bind(null, submission.id)}
                  className="space-y-3 border-t pt-3"
                >
                  <label className="grid gap-2 text-sm font-medium">
                    Tanggal transaksi <span className="text-destructive">*</span>
                    <input
                      type="date"
                      name="tanggalTransaksi"
                      required
                      defaultValue={todayJakarta(new Date())}
                      className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
                    />
                  </label>
                  <label className="grid gap-2 text-sm font-medium">
                    Keterangan <span className="font-normal text-muted-foreground">(opsional)</span>
                    <input
                      type="text"
                      name="keterangan"
                      maxLength={500}
                      placeholder={`Pungutan ${submission.periodNama}`}
                      className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
                    />
                  </label>
                  <label className="flex min-h-11 items-start gap-2 py-2 text-sm">
                    <input type="checkbox" name="isPublic" value="true" className="mt-0.5 size-4" />
                    <span>Publikasikan transaksi ini di halaman transparansi</span>
                  </label>
                  <Button type="submit" disabled={summary.totalDibayar <= 0} className="w-full sm:w-auto">
                    Selesaikan dan catat pemasukan
                  </Button>
                </form>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Anda tidak memiliki izin untuk menyelesaikan pengajuan ini.
                </p>
              )}
            </>
          )}

          {submission.status === "settled" && settlement && (
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">Nominal penyelesaian</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">
                  {formatRupiah(settlement.amount)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Diselesaikan</dt>
                <dd className="mt-1 font-medium">{settlement.settledByNama ?? "—"}</dd>
                <dd className="text-xs text-muted-foreground">
                  {formatTanggalWaktu(settlement.settledAt)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Transaksi kas</dt>
                <dd className="mt-1 font-medium">
                  {settlement.income ? (
                    <Link
                      href={`/dashboard/buku-kas/transaksi/${settlement.income.id}`}
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      Lihat pemasukan
                    </Link>
                  ) : (
                    "Transaksi aktif tidak ditemukan"
                  )}
                </dd>
                {settlement.income && (
                  <dd className="text-xs text-muted-foreground">
                    {formatTanggalISO(settlement.income.transactionDate)} ·{" "}
                    {settlement.income.isPublic ? "Publik" : "Privat"}
                  </dd>
                )}
              </div>
            </dl>
          )}
        </section>
      )}

      <details className="rounded-lg border px-3">
        <summary className="flex min-h-12 cursor-pointer items-center font-medium">
          Informasi pengajuan
        </summary>
        <dl className="grid gap-3 border-t py-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">Diajukan oleh</dt>
            <dd>{submission.submittedByNama ?? "—"}</dd>
            <dd className="text-xs text-muted-foreground">
              {submission.submittedAt ? formatTanggalWaktu(submission.submittedAt) : "Belum diajukan"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Diperiksa oleh</dt>
            <dd>{submission.reviewedByNama ?? "Belum diperiksa"}</dd>
            <dd className="text-xs text-muted-foreground">
              {submission.reviewedAt ? formatTanggalWaktu(submission.reviewedAt) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Dibuat oleh</dt>
            <dd>{submission.createdByNama}</dd>
            <dd className="text-xs text-muted-foreground">
              {formatTanggalWaktu(submission.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Rentang periode</dt>
            <dd>
              {formatTanggalISO(submission.tanggalMulai)} – {formatTanggalISO(submission.tanggalSelesai)}
            </dd>
            <dd className="text-xs text-muted-foreground">
              {submission.periodStatus === "active"
                ? "Periode aktif"
                : submission.periodStatus === "draft"
                  ? "Periode draft"
                  : "Periode ditutup"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Total tagihan</dt>
            <dd>{formatRupiah(summary.totalKewajiban)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Sisa tagihan</dt>
            <dd>{formatRupiah(summary.totalSisa)}</dd>
          </div>
        </dl>
      </details>

      <details className="rounded-lg border px-3">
        <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 font-medium">
          <span>Riwayat pembayaran</span>
          <span className="text-xs font-normal text-muted-foreground">
            {payments.length} catatan
          </span>
        </summary>
        {payments.length === 0 ? (
          <p className="border-t py-4 text-sm text-muted-foreground">
            Belum ada pembayaran yang tercatat.
          </p>
        ) : (
          <ul className="divide-y border-t">
            {payments.map((payment) => (
              <li key={payment.id} className="space-y-1 py-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{payment.kodeRumah}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatTanggalWaktu(payment.createdAt)} · {payment.recordedByNama}
                    </p>
                  </div>
                  <p className="shrink-0 tabular-nums">{formatRupiah(payment.nominal)}</p>
                </div>
                <p className={payment.voidedAt ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
                  {payment.voidedAt ? "Dibatalkan" : "Sah"}
                  {payment.voidedAt && payment.alasanPembatalan
                    ? ` · ${payment.alasanPembatalan}`
                    : ""}
                </p>
                {payment.voidedAt && (
                  <p className="text-xs text-muted-foreground">
                    Oleh {payment.voidedByNama ?? "—"} pada {formatTanggalWaktu(payment.voidedAt)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </details>

      <details className="rounded-lg border px-3">
        <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 font-medium">
          <span>Semua rumah</span>
          <span className="text-xs font-normal text-muted-foreground">
            {obligations.length} rumah
          </span>
        </summary>
        {obligations.length === 0 ? (
          <p className="border-t py-4 text-sm text-muted-foreground">
            Belum ada rumah yang menjadi target kewajiban.
          </p>
        ) : (
          <ul className="divide-y border-t">
            {obligations.map((row) => (
              <li key={row.obligationId} className="space-y-2 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{row.kodeRumah}</p>
                    {row.namaKepalaKeluarga && (
                      <p className="text-xs text-muted-foreground">{row.namaKepalaKeluarga}</p>
                    )}
                  </div>
                  <span className={`rounded-full border px-2 py-0.5 text-xs ${PAYMENT_STATUS_STYLE[row.paymentStatus]}`}>
                    {PAYMENT_STATUS_LABELS[row.paymentStatus]}
                  </span>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Tagihan</dt>
                    <dd>{row.obligationStatus === "exempt" ? "—" : formatRupiah(row.nominalKewajiban)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Dibayar</dt>
                    <dd>{row.obligationStatus === "exempt" ? "—" : formatRupiah(row.totalDibayar)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Sisa</dt>
                    <dd>{row.obligationStatus === "exempt" ? "—" : formatRupiah(row.sisa)}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        )}
      </details>
    </div>
  );
}
