import Link from "next/link";
import { notFound } from "next/navigation";

import { Feedback } from "@/components/master-data/feedback";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { hasPermission } from "@/features/auth/roles";
import {
  correctManualTransaction,
  correctSettlementTransaction,
  updateTransactionPublication,
  uploadTransactionProof,
  voidCashTransaction,
} from "@/features/finance/actions";
import {
  CASH_CATEGORIES,
  CASH_TYPE_LABELS,
  cashCategoryLabel,
  isManualCategoryAllowed,
  manualCategoriesForType,
  type CashType,
} from "@/features/finance/logic";
import { getCashTransactionDetail } from "@/features/finance/queries";
import { formatRupiah, formatTanggalISO, formatTanggalWaktu } from "@/lib/format";
import { requireServerPermission } from "@/server/authorization";
import { connection } from "next/server";

const CONTENT_TYPE_LABELS: Record<string, string> = {
  "image/jpeg": "Gambar JPEG",
  "image/png": "Gambar PNG",
  "image/webp": "Gambar WebP",
  "application/pdf": "Dokumen PDF",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const instant = false;

export default async function TransactionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sukses?: string; error?: string }>;
}) {
  await connection();
  const [{ id }, messages] = await Promise.all([params, searchParams]);
  const actor = await requireServerPermission("finance:view");
  const detail = await getCashTransactionDetail(id);
  if (!detail) notFound();

  const canManage = hasPermission(actor.roles, "finance:manage");
  const canSettle = hasPermission(actor.roles, "finance:settle");
  const { transaction, attachments, replaced, replacement } = detail;
  const active = transaction.voidedAt === null;
  const isSettlement = transaction.settlementId !== null;
  const cashType: CashType =
    transaction.type === "expense" ? "expense" : "income";
  const typeLabel =
    transaction.type === "income" || transaction.type === "expense"
      ? CASH_TYPE_LABELS[transaction.type]
      : transaction.type;
  const manualCategories = manualCategoriesForType(cashType);
  const currentManualCategory = isManualCategoryAllowed(
    cashType,
    transaction.category,
  )
    ? transaction.category
    : manualCategories[0];

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Button asChild variant="ghost" size="sm">
        <Link href="/dashboard/buku-kas">← Kembali ke buku kas</Link>
      </Button>

      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          {cashCategoryLabel(transaction.category)}
        </h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{formatTanggalISO(transaction.transactionDate)}</span>
          <span aria-hidden="true">·</span>
          <span>{typeLabel}</span>
          <span aria-hidden="true">·</span>
          <span
            className={`inline-flex rounded-full border px-2 py-0.5 text-xs ${
              active
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-muted-foreground/30 bg-muted text-muted-foreground"
            }`}
          >
            {active ? "Sah" : "Dibatalkan"}
          </span>
          <span
            className={`inline-flex rounded-full border px-2 py-0.5 text-xs ${
              transaction.isPublic && active
                ? "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                : "border-muted-foreground/30 bg-muted text-muted-foreground"
            }`}
          >
            {transaction.isPublic && active ? "Publik" : "Privat"}
          </span>
          {isSettlement && (
            <span className="inline-flex rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs text-primary">
              Pemasukan pungutan sistem
            </span>
          )}
        </div>
      </header>

      <Feedback success={messages.sukses} error={messages.error} />

      <Card>
        <CardHeader>
          <CardTitle>Rincian transaksi</CardTitle>
          <CardDescription>
            Catatan keuangan tidak pernah dihapus permanen. Pembatalan dan koreksi
            selalu meninggalkan jejak alasan, pelaku, dan waktu.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg border p-3">
              <dt className="text-xs text-muted-foreground">Nominal</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">
                {transaction.type === "expense" ? "−" : "+"}
                {formatRupiah(transaction.amount)}
              </dd>
            </div>
            <div className="rounded-lg border p-3">
              <dt className="text-xs text-muted-foreground">Tanggal transaksi</dt>
              <dd className="mt-1 font-medium">
                {formatTanggalISO(transaction.transactionDate)}
              </dd>
            </div>
            <div className="rounded-lg border p-3">
              <dt className="text-xs text-muted-foreground">Kategori</dt>
              <dd className="mt-1 font-medium">
                {cashCategoryLabel(transaction.category)}
              </dd>
            </div>
            <div className="rounded-lg border p-3 sm:col-span-2 lg:col-span-3">
              <dt className="text-xs text-muted-foreground">Keterangan</dt>
              <dd className="mt-1 whitespace-pre-wrap font-medium">
                {transaction.description}
              </dd>
            </div>
            <div className="rounded-lg border p-3">
              <dt className="text-xs text-muted-foreground">Dicatat oleh</dt>
              <dd className="mt-1 font-medium">{transaction.createdByNama}</dd>
              <dd className="text-xs text-muted-foreground">
                {formatTanggalWaktu(transaction.createdAt)}
              </dd>
            </div>
            <div className="rounded-lg border p-3">
              <dt className="text-xs text-muted-foreground">Status publikasi</dt>
              <dd className="mt-1 font-medium">
                {transaction.isPublic ? "Tampil di transparansi publik" : "Hanya internal"}
              </dd>
            </div>
            <div className="rounded-lg border p-3">
              <dt className="text-xs text-muted-foreground">Penyelesaian pengajuan</dt>
              <dd className="mt-1 font-medium">
                {transaction.settlementSubmissionId ? (
                  <Link
                    href={`/dashboard/pengajuan/${transaction.settlementSubmissionId}`}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    Lihat pengajuan terkait
                  </Link>
                ) : (
                  "Transaksi manual"
                )}
              </dd>
            </div>
          </dl>

          {transaction.voidedAt && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              <p className="font-medium">Transaksi dibatalkan</p>
              <p className="mt-1">
                Oleh {transaction.voidedByNama ?? "—"} pada{" "}
                {formatTanggalWaktu(transaction.voidedAt)}
              </p>
              <p className="mt-1 whitespace-pre-wrap">Alasan: {transaction.voidReason}</p>
            </div>
          )}

          {isSettlement && transaction.settlementSubmissionId && (
            <div className="rounded-lg border bg-muted/30 p-4 text-sm">
              <p className="font-medium">Pemasukan dari penyelesaian pengajuan</p>
              <p className="mt-1 text-muted-foreground">
                Periode {transaction.settlementPeriodNama ?? "—"} · Nilai penyelesaian saat ini{" "}
                {transaction.settlementAmount !== null
                  ? formatRupiah(transaction.settlementAmount)
                  : "—"}
                {transaction.settlementSettledByNama
                  ? ` · Diselesaikan oleh ${transaction.settlementSettledByNama}`
                  : ""}
                {transaction.settlementSettledAt
                  ? ` pada ${formatTanggalWaktu(transaction.settlementSettledAt)}`
                  : ""}
                .
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Nominal penyelesaian selalu dihitung ulang server dari pembayaran sah.
              </p>
            </div>
          )}

          {(replaced || replacement) && (
            <div className="space-y-2 rounded-lg border p-4 text-sm">
              <p className="font-medium">Riwayat koreksi</p>
              {replaced && (
                <p>
                  Transaksi ini menggantikan{" "}
                  <Link
                    href={`/dashboard/buku-kas/transaksi/${replaced.id}`}
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    transaksi sebelumnya ({formatTanggalISO(replaced.transactionDate)},{" "}
                    {formatRupiah(replaced.amount)})
                  </Link>
                  .
                </p>
              )}
              {replacement && (
                <p>
                  Transaksi ini telah digantikan oleh{" "}
                  <Link
                    href={`/dashboard/buku-kas/transaksi/${replacement.id}`}
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    transaksi pengganti ({formatTanggalISO(replacement.transactionDate)},{" "}
                    {formatRupiah(replacement.amount)})
                  </Link>
                  .
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            Bukti transaksi{" "}
            <span className="text-muted-foreground">({attachments.length})</span>
          </CardTitle>
          <CardDescription>
            Berkas disimpan di penyimpanan privat dan hanya dialirkan melalui server
            setelah pemeriksaan izin atau status publik transaksi.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {attachments.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              Belum ada bukti yang diunggah untuk transaksi ini.
            </p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {attachments.map((attachment) => (
                <li
                  key={attachment.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-sm"
                >
                  <div>
                    <p className="font-medium">{attachment.fileName}</p>
                    <p className="text-xs text-muted-foreground">
                      {CONTENT_TYPE_LABELS[attachment.contentType] ?? attachment.contentType} ·{" "}
                      {formatBytes(attachment.sizeBytes)} · Diunggah oleh{" "}
                      {attachment.uploadedByNama} pada{" "}
                      {formatTanggalWaktu(attachment.createdAt)}
                    </p>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={`/api/bukti/${attachment.id}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Lihat bukti
                    </a>
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {canManage && active && (
            <form
              action={uploadTransactionProof.bind(null, transaction.id)}
              encType="multipart/form-data"
              className="space-y-3 border-t pt-4"
            >
              <div>
                <p className="text-sm font-medium">Unggah bukti baru</p>
                <p className="text-xs text-muted-foreground">
                  Format JPEG, PNG, WebP, atau PDF; maksimal 5 MB. Berkas tidak dapat
                  dihapus permanen.
                </p>
              </div>
              {transaction.isPublic && (
                <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                  Transaksi ini sudah publik. Bukti yang diunggah akan dapat dilihat
                  publik melalui tautan bukti.
                </p>
              )}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <input
                  type="file"
                  name="bukti"
                  required
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-2 file:text-sm file:font-medium"
                />
                <Button type="submit">Unggah bukti</Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Publikasi transaksi</CardTitle>
          <CardDescription>
            Transaksi bersifat privat secara bawaan. Hanya transaksi bertanda publik
            yang ditampilkan di halaman transparansi publik.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!active && (
            <p className="text-sm text-muted-foreground">
              Transaksi yang sudah dibatalkan tidak dapat dipublikasikan.
            </p>
          )}
          {active && !canManage && (
            <p className="text-sm text-muted-foreground">
              Hanya Bendahara atau Super Admin yang dapat mengubah status publikasi.
            </p>
          )}
          {active && canManage && (
            <>
              {transaction.isPublic ? (
                <form
                  action={updateTransactionPublication.bind(null, transaction.id)}
                  className="space-y-3"
                >
                  <input type="hidden" name="isPublic" value="false" />
                  <p className="text-sm">
                    Saat ini transaksi <span className="font-medium">tampil publik</span>.
                    Menjadikannya privat akan menyembunyikan transaksi beserta buktinya
                    dari halaman transparansi.
                  </p>
                  <Button type="submit" variant="outline">
                    Jadikan privat
                  </Button>
                </form>
              ) : (
                <form
                  action={updateTransactionPublication.bind(null, transaction.id)}
                  className="space-y-3"
                >
                  <input type="hidden" name="isPublic" value="true" />
                  <p className="text-sm">
                    Tanggal, jenis, kategori, nominal, dan keterangan transaksi akan
                    tampil di halaman transparansi publik.
                  </p>
                  {attachments.length > 0 && (
                    <label className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                      <input
                        type="checkbox"
                        name="konfirmasiBukti"
                        value="ya"
                        required
                        className="mt-0.5"
                      />
                      <span>
                        Saya mengerti bukti transaksi ini ({attachments.length} berkas)
                        akan dapat dilihat publik melalui tautan bukti.
                      </span>
                    </label>
                  )}
                  <Button type="submit">Jadikan publik</Button>
                </form>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {active && isSettlement && canSettle && (
        <Card>
          <CardHeader>
            <CardTitle>Koreksi penyelesaian pungutan</CardTitle>
            <CardDescription>
              Transaksi lama akan dibatalkan dengan alasan dan diganti transaksi baru
              yang tertaut. Nominal dihitung ulang server dari pembayaran sah; status
              pengajuan tetap Diselesaikan.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              action={correctSettlementTransaction.bind(null, transaction.id)}
              className="grid gap-4 md:grid-cols-2"
            >
              <label className="grid gap-2 text-sm font-medium">
                Tanggal transaksi pengganti <span className="text-destructive">*</span>
                <input
                  type="date"
                  name="tanggalTransaksi"
                  required
                  defaultValue={transaction.transactionDate}
                  className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
                />
              </label>
              <label className="grid gap-2 text-sm font-medium md:col-span-2">
                Keterangan pengganti <span className="text-destructive">*</span>
                <input
                  type="text"
                  name="description"
                  required
                  maxLength={500}
                  defaultValue={transaction.description}
                  className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
                />
              </label>
              <label className="grid gap-2 text-sm font-medium md:col-span-2">
                Alasan koreksi <span className="text-destructive">*</span>
                <Textarea
                  name="alasan"
                  required
                  maxLength={500}
                  placeholder="Jelaskan alasan koreksi penyelesaian"
                />
              </label>
              <div className="md:col-span-2">
                <Button type="submit">Simpan koreksi penyelesaian</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {active && !isSettlement && canManage && (
        <Card>
          <CardHeader>
            <CardTitle>Koreksi atau pembatalan transaksi</CardTitle>
            <CardDescription>
              Koreksi membatalkan transaksi lama dan membuat transaksi pengganti dalam
              satu transaksi database. Pembatalan biasa hanya membatalkan tanpa pengganti.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2">
            <form
              action={correctManualTransaction.bind(null, transaction.id)}
              className="space-y-3"
            >
              <p className="text-sm font-medium">Koreksi dengan transaksi pengganti</p>
              <label className="grid gap-2 text-sm font-medium">
                Kategori pengganti <span className="text-destructive">*</span>
                <select
                  name="category"
                  required
                  defaultValue={currentManualCategory}
                  className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
                >
                  {manualCategories.map((category) => (
                    <option key={category} value={category}>
                      {CASH_CATEGORIES[category].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-2 text-sm font-medium">
                Nominal pengganti (Rupiah) <span className="text-destructive">*</span>
                <input
                  type="number"
                  name="amount"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  required
                  defaultValue={transaction.amount}
                  className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
                />
              </label>
              <label className="grid gap-2 text-sm font-medium">
                Tanggal transaksi pengganti <span className="text-destructive">*</span>
                <input
                  type="date"
                  name="transactionDate"
                  required
                  defaultValue={transaction.transactionDate}
                  className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
                />
              </label>
              <label className="grid gap-2 text-sm font-medium">
                Keterangan pengganti <span className="text-destructive">*</span>
                <input
                  type="text"
                  name="description"
                  required
                  maxLength={500}
                  defaultValue={transaction.description}
                  className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
                />
              </label>
              <label className="grid gap-2 text-sm font-medium">
                Alasan koreksi <span className="text-destructive">*</span>
                <Textarea
                  name="alasan"
                  required
                  maxLength={500}
                  placeholder="Jelaskan alasan koreksi"
                />
              </label>
              <p className="text-xs text-muted-foreground">
                Transaksi pengganti dimulai sebagai privat dan dapat ditandai publik
                secara terpisah.
              </p>
              <Button type="submit">Koreksi &amp; buat pengganti</Button>
            </form>

            <form
              action={voidCashTransaction.bind(null, transaction.id)}
              className="space-y-3 border-t pt-4 md:border-t-0 md:pt-0"
            >
              <p className="text-sm font-medium">Batalkan transaksi</p>
              <p className="text-xs text-muted-foreground">
                Transaksi tetap tersimpan di riwayat dan tidak dihitung dalam saldo.
                Gunakan koreksi di samping bila perlu mencatat nominal yang benar.
              </p>
              <label className="grid gap-2 text-sm font-medium">
                Alasan pembatalan <span className="text-destructive">*</span>
                <Textarea
                  name="alasan"
                  required
                  maxLength={500}
                  placeholder="Jelaskan alasan pembatalan"
                />
              </label>
              <Button type="submit" variant="destructive">
                Batalkan transaksi
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
