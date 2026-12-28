"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  PAYMENT_STATUS_LABELS,
  type PaymentDisplayStatus,
} from "@/features/payments/logic";
import { savePaymentBatch } from "@/features/payments/actions";
import type { PaymentTableRow, SavePaymentResult } from "@/features/payments/types";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATUS_BADGE: Record<PaymentDisplayStatus, string> = {
  belum_bayar: "border-expense/25 bg-expense/10 text-expense",
  lunas: "border-income/25 bg-income/10 text-income",
  dikecualikan: "border-border bg-muted text-muted-foreground",
};

function SummaryCard({
  label,
  value,
  hint,
  highlight = false,
  className,
}: {
  label: string;
  value: string;
  hint?: string;
  highlight?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-4",
        highlight
          ? "border-primary/30 bg-primary/5"
          : "border-border bg-card",
        className,
      )}
    >
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-lg font-bold tabular-nums tracking-tight sm:text-xl">
        {value}
      </p>
      {hint ? (
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export function PaymentTable({
  periodId,
  initialIdempotencyKey,
  rows,
  canEdit,
}: {
  periodId: string;
  initialIdempotencyKey: string;
  rows: PaymentTableRow[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [idempotencyKey, setIdempotencyKey] = useState(initialIdempotencyKey);
  const [result, setResult] = useState<SavePaymentResult | null>(null);
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PaymentDisplayStatus>("all");

  const enteredRows = useMemo(() => {
    return rows.flatMap((row) => {
      const raw = (inputs[row.obligationId] ?? "").trim();
      if (raw === "") return [];
      const amount = Number(raw);
      const validFormat = /^\d+$/.test(raw) && Number.isSafeInteger(amount) && amount > 0;
      let error = "";
      if (!validFormat) {
        error = "Nominal harus bilangan bulat lebih dari Rp0.";
      } else if (row.obligationStatus === "exempt") {
        error = "Rumah yang dikecualikan tidak dapat menerima pembayaran.";
      } else if (row.sisa <= 0) {
        error = "Kewajiban rumah ini sudah lunas.";
      } else if (amount > row.sisa) {
        error = `Nominal melebihi sisa kewajiban (${formatRupiah(row.sisa)}).`;
      }
      return [{ row, amount: Number.isFinite(amount) ? amount : 0, error }];
    });
  }, [inputs, rows]);

  const clientErrors = useMemo(() => {
    const errors: Record<string, string> = {};
    for (const entered of enteredRows) {
      if (entered.error) errors[entered.row.obligationId] = entered.error;
    }
    return errors;
  }, [enteredRows]);

  const hasClientErrors = Object.keys(clientErrors).length > 0;
  const currentSessionTotal = enteredRows.reduce(
    (sum, entered) => (Number.isSafeInteger(entered.amount) ? sum + entered.amount : sum),
    0,
  );
  const changedCount = enteredRows.length;

  const counts = useMemo(() => {
    const value: Record<PaymentDisplayStatus, number> = {
      belum_bayar: 0,
      lunas: 0,
      dikecualikan: 0,
    };
    for (const row of rows) value[row.paymentStatus] += 1;
    return value;
  }, [rows]);

  const totalKewajiban = rows.reduce(
    (sum, row) => sum + (row.obligationStatus === "included" ? row.nominalKewajiban : 0),
    0,
  );
  const totalDibayar = rows.reduce(
    (sum, row) => sum + (row.obligationStatus === "included" ? row.totalDibayar : 0),
    0,
  );
  const totalSisa = rows.reduce(
    (sum, row) => sum + (row.obligationStatus === "included" ? row.sisa : 0),
    0,
  );

  const visibleRows = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== "all" && row.paymentStatus !== statusFilter) return false;
      if (!keyword) return true;
      return (
        row.kodeRumah.toLowerCase().includes(keyword) ||
        (row.namaKepalaKeluarga ?? "").toLowerCase().includes(keyword)
      );
    });
  }, [rows, search, statusFilter]);

  function handleInputChange(obligationId: string, rawValue: string) {
    const digits = rawValue.replace(/\D/g, "").slice(0, 16);
    setInputs((current) => {
      const next = { ...current };
      if (digits === "") delete next[obligationId];
      else next[obligationId] = digits;
      return next;
    });
    setIdempotencyKey(crypto.randomUUID());
    setResult(null);
  }

  function handleSave() {
    if (changedCount === 0 || hasClientErrors || isPending) return;

    const payloadRows = enteredRows.map((entered) => ({
      obligationId: entered.row.obligationId,
      nominal: entered.amount,
    }));

    startTransition(async () => {
      const response = await savePaymentBatch({
        periodId,
        idempotencyKey,
        rows: payloadRows,
      });
      setResult(response);
      if (response.ok) {
        setInputs({});
        setIdempotencyKey(crypto.randomUUID());
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <SummaryCard
          className="col-span-2 sm:col-span-1"
          label="Jumlah rumah"
          value={String(rows.length)}
          hint={`${counts.belum_bayar} belum bayar · ${counts.lunas} lunas · ${counts.dikecualikan} dikecualikan`}
        />
        <SummaryCard label="Total kewajiban" value={formatRupiah(totalKewajiban)} />
        <SummaryCard label="Total sudah dibayar" value={formatRupiah(totalDibayar)} />
        <SummaryCard label="Total sisa kewajiban" value={formatRupiah(totalSisa)} />
        <SummaryCard
          label="Input sesi ini"
          value={formatRupiah(currentSessionTotal)}
          hint={
            changedCount === 0
              ? "Belum ada perubahan."
              : `${changedCount} baris berubah dan belum disimpan.`
          }
          highlight
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_200px_auto]">
        <Input
          aria-label="Cari rumah atau kepala keluarga"
          placeholder="Cari nomor rumah atau nama kepala keluarga"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select
          aria-label="Filter status pembayaran"
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value as "all" | PaymentDisplayStatus)
          }
          className="field-select"
        >
          <option value="all">Semua status</option>
          <option value="belum_bayar">Belum Bayar</option>
          <option value="lunas">Lunas</option>
          <option value="dikecualikan">Dikecualikan</option>
        </select>
        <Button
          type="button"
          onClick={handleSave}
          disabled={!canEdit || changedCount === 0 || hasClientErrors || isPending}
        >
          {isPending ? "Menyimpan..." : "Simpan Semua"}
        </Button>
      </div>

      {result && (
        <div
          role={result.ok ? "status" : "alert"}
          className={
            result.ok
              ? "rounded-xl border border-income/25 bg-income/10 px-4 py-3 text-sm leading-relaxed"
              : "rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm leading-relaxed text-destructive"
          }
        >
          {result.message}
        </div>
      )}

      {visibleRows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center text-sm text-muted-foreground">
          {rows.length === 0
            ? "Belum ada rumah yang menjadi target kewajiban pada periode ini."
            : "Tidak ada rumah yang sesuai dengan pencarian atau filter."}
        </p>
      ) : (
        <>
          <ul className="space-y-3 lg:hidden">
            {visibleRows.map((row) => {
              const serverError =
                result && !result.ok
                  ? result.fieldErrors?.[row.obligationId]
                  : undefined;
              const error = clientErrors[row.obligationId] ?? serverError;
              const inputDisabled =
                !canEdit || row.obligationStatus === "exempt" || row.sisa <= 0;
              const hasUnsaved = (inputs[row.obligationId] ?? "") !== "";
              return (
                <li
                  key={row.obligationId}
                  className={cn(
                    "space-y-3 rounded-2xl border bg-card p-4",
                    hasUnsaved ? "border-primary/50" : "border-border",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{row.kodeRumah}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {row.namaKepalaKeluarga || "—"}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge
                        variant="outline"
                        className={cn("rounded-full", STATUS_BADGE[row.paymentStatus])}
                      >
                        {PAYMENT_STATUS_LABELS[row.paymentStatus]}
                      </Badge>
                      {hasUnsaved && (
                        <span className="text-[11px] font-medium text-primary">
                          Belum disimpan
                        </span>
                      )}
                    </div>
                  </div>

                  <dl className="grid grid-cols-3 gap-2 rounded-xl bg-secondary/50 px-3 py-2.5 text-xs">
                    <div>
                      <dt className="text-muted-foreground">Kewajiban</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums">
                        {row.obligationStatus === "exempt"
                          ? "—"
                          : formatRupiah(row.nominalKewajiban)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Dibayar</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums">
                        {row.obligationStatus === "exempt"
                          ? "—"
                          : formatRupiah(row.totalDibayar)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Sisa</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums">
                        {row.obligationStatus === "exempt" ? "—" : formatRupiah(row.sisa)}
                      </dd>
                    </div>
                  </dl>

                  {!inputDisabled && (
                    <div className="space-y-1">
                      <label
                        htmlFor={`mobile-payment-${row.obligationId}`}
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Pembayaran saat ini
                      </label>
                      <Input
                        id={`mobile-payment-${row.obligationId}`}
                        value={inputs[row.obligationId] ?? ""}
                        onChange={(event) =>
                          handleInputChange(row.obligationId, event.target.value)
                        }
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="0"
                        aria-label={`Pembayaran rumah ${row.kodeRumah}`}
                        aria-invalid={Boolean(error)}
                        aria-describedby={
                          error ? `mobile-payment-error-${row.obligationId}` : undefined
                        }
                        className="text-right tabular-nums"
                      />
                      {error && (
                        <p
                          id={`mobile-payment-error-${row.obligationId}`}
                          className="text-xs text-destructive"
                        >
                          {error}
                        </p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="hidden overflow-x-auto rounded-2xl border border-border lg:block">
            <table className="w-full min-w-[820px] text-left text-sm">
              <caption className="sr-only">
                Daftar kewajiban dan pencatatan pembayaran rumah pada periode ini
              </caption>
              <thead className="bg-secondary/60 text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-3 font-medium">Nomor rumah</th>
                  <th scope="col" className="px-3 py-3 font-medium">Nama kepala keluarga</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Total kewajiban</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Total sudah dibayar</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Sisa kewajiban</th>
                  <th scope="col" className="px-3 py-3 font-medium">Pembayaran saat ini</th>
                  <th scope="col" className="px-3 py-3 font-medium">Status pembayaran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {visibleRows.map((row) => {
                  const serverError =
                    result && !result.ok
                      ? result.fieldErrors?.[row.obligationId]
                      : undefined;
                  const error = clientErrors[row.obligationId] ?? serverError;
                  const inputDisabled =
                    !canEdit || row.obligationStatus === "exempt" || row.sisa <= 0;
                  const hasUnsaved = (inputs[row.obligationId] ?? "") !== "";
                  return (
                    <tr
                      key={row.obligationId}
                      className={hasUnsaved ? "bg-primary/5" : undefined}
                    >
                      <td className="px-3 py-3 font-medium">
                        {row.kodeRumah}
                        {hasUnsaved && (
                          <span className="ml-2 inline-flex rounded-full border border-primary/30 px-2 py-0.5 text-[10px] font-normal">
                            Belum disimpan
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {row.namaKepalaKeluarga || (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {row.obligationStatus === "exempt"
                          ? "—"
                          : formatRupiah(row.nominalKewajiban)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {row.obligationStatus === "exempt"
                          ? "—"
                          : formatRupiah(row.totalDibayar)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {row.obligationStatus === "exempt" ? "—" : formatRupiah(row.sisa)}
                      </td>
                      <td className="px-3 py-3">
                        {inputDisabled ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <div className="space-y-1">
                            <Input
                              value={inputs[row.obligationId] ?? ""}
                              onChange={(event) =>
                                handleInputChange(row.obligationId, event.target.value)
                              }
                              inputMode="numeric"
                              autoComplete="off"
                              placeholder="0"
                              aria-label={`Pembayaran rumah ${row.kodeRumah}`}
                              aria-invalid={Boolean(error)}
                              aria-describedby={
                                error ? `payment-error-${row.obligationId}` : undefined
                              }
                              className="w-36 text-right tabular-nums"
                            />
                            {error && (
                              <p
                                id={`payment-error-${row.obligationId}`}
                                className="max-w-48 text-xs text-destructive"
                              >
                                {error}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={cn(
                            "inline-flex rounded-full border px-2 py-0.5 text-xs",
                            STATUS_BADGE[row.paymentStatus],
                          )}
                        >
                          {PAYMENT_STATUS_LABELS[row.paymentStatus]}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
