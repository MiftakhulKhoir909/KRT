"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  PAYMENT_STATUS_LABELS,
  type PaymentDisplayStatus,
} from "@/features/payments/logic";
import { savePaymentBatch } from "@/features/payments/actions";
import type { PaymentTableRow, SavePaymentResult } from "@/features/payments/types";
import { formatRupiah } from "@/lib/format";

const STATUS_BADGE: Record<PaymentDisplayStatus, string> = {
  belum_bayar: "border-destructive/30 bg-destructive/10 text-destructive",
  lunas: "border-primary/30 bg-primary/10 text-primary",
  dikecualikan: "border-muted-foreground/30 bg-muted text-muted-foreground",
};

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
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-lg border p-4">
          <p className="text-xs text-muted-foreground">Jumlah rumah</p>
          <p className="mt-1 text-2xl font-semibold">{rows.length}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {counts.belum_bayar} belum bayar ·{" "}
            {counts.lunas} lunas · {counts.dikecualikan} dikecualikan
          </p>
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-xs text-muted-foreground">Total kewajiban</p>
          <p className="mt-1 text-lg font-semibold">{formatRupiah(totalKewajiban)}</p>
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-xs text-muted-foreground">Total sudah dibayar</p>
          <p className="mt-1 text-lg font-semibold">{formatRupiah(totalDibayar)}</p>
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-xs text-muted-foreground">Total sisa kewajiban</p>
          <p className="mt-1 text-lg font-semibold">{formatRupiah(totalSisa)}</p>
        </div>
        <div className="rounded-lg border border-primary/25 bg-primary/5 p-4">
          <p className="text-xs text-muted-foreground">Input sesi ini</p>
          <p className="mt-1 text-lg font-semibold">{formatRupiah(currentSessionTotal)}</p>
          <p className="mt-1 text-xs" aria-live="polite">
            {changedCount === 0
              ? "Belum ada perubahan."
              : `${changedCount} baris berubah dan belum disimpan.`}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_220px_auto]">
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
          className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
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
              ? "rounded-lg border border-primary/20 bg-primary/10 px-3 py-2 text-sm"
              : "rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          }
        >
          {result.message}
        </div>
      )}

      {visibleRows.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {rows.length === 0
            ? "Belum ada rumah yang menjadi target kewajiban pada periode ini."
            : "Tidak ada rumah yang sesuai dengan pencarian atau filter."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[820px] text-left text-sm">
            <caption className="sr-only">
              Daftar kewajiban dan pencatatan pembayaran rumah pada periode ini
            </caption>
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Nomor rumah</th>
                <th scope="col" className="px-3 py-2 font-medium">Nama kepala keluarga</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Total kewajiban</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Total sudah dibayar</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Sisa kewajiban</th>
                <th scope="col" className="px-3 py-2 font-medium">Pembayaran saat ini</th>
                <th scope="col" className="px-3 py-2 font-medium">Status pembayaran</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visibleRows.map((row) => {
                const serverError =
                  result && !result.ok
                    ? result.fieldErrors?.[row.obligationId]
                    : undefined;
                const error = clientErrors[row.obligationId] ?? serverError;
                const inputDisabled = !canEdit || row.obligationStatus === "exempt" || row.sisa <= 0;
                const hasUnsaved = (inputs[row.obligationId] ?? "") !== "";
                return (
                  <tr key={row.obligationId} className={hasUnsaved ? "bg-primary/5" : undefined}>
                    <td className="px-3 py-2 font-medium">
                      {row.kodeRumah}
                      {hasUnsaved && (
                        <span className="ml-2 inline-flex rounded-full border border-primary/30 px-2 py-0.5 text-[10px] font-normal">
                          Belum disimpan
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {row.namaKepalaKeluarga || (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {row.obligationStatus === "exempt"
                        ? "—"
                        : formatRupiah(row.nominalKewajiban)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {row.obligationStatus === "exempt"
                        ? "—"
                        : formatRupiah(row.totalDibayar)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {row.obligationStatus === "exempt" ? "—" : formatRupiah(row.sisa)}
                    </td>
                    <td className="px-3 py-2">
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
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-xs ${STATUS_BADGE[row.paymentStatus]}`}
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
      )}
    </div>
  );
}
