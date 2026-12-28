"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { saveCollectionMatrix } from "@/features/payments/actions";

export interface MatrixCell {
  periodId: string;
  periodName: string;
  obligationId: string | null;
  paymentId: string | null;
  nominal: number;
  status: "Belum Bayar" | "Lunas" | "Dikecualikan" | "Terkunci" | "Tidak Terdaftar";
  alasan: string | null;
}

const MONTH_LABELS = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

interface MatrixPeriod {
  id: string;
  nama: string;
  tanggalMulai: string;
  status: string;
  submissionStatus: string | null;
}

interface MatrixHousehold {
  household: { id: string; kode: string; nama: string | null };
  cells: MatrixCell[];
}

export function CollectionMatrix({
  typeId,
  periods,
  matrix,
  children,
}: {
  typeId: string;
  periods: MatrixPeriod[];
  matrix: MatrixHousehold[];
  children?: ReactNode;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const [key, setKey] = useState(() => crypto.randomUUID());

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return matrix;
    return matrix.filter(
      ({ household }) =>
        household.kode.toLowerCase().includes(normalized) ||
        (household.nama ?? "").toLowerCase().includes(normalized),
    );
  }, [matrix, query]);

  function toggle(cell: MatrixCell) {
    if (!cell.obligationId || cell.status !== "Belum Bayar") return;
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(cell.obligationId!)) next.delete(cell.obligationId!);
      else next.add(cell.obligationId!);
      return next;
    });
    setKey(crypto.randomUUID());
    setMessage("");
  }

  function saveAll() {
    if (selected.size === 0 || pending) return;
    startTransition(async () => {
      const result = await saveCollectionMatrix({
        typeId,
        idempotencyKey: key,
        obligationIds: [...selected],
      });
      setMessage(result.message);
      if (result.ok) {
        setSelected(new Set());
        setKey(crypto.randomUUID());
      }
    });
  }

  return (
    <div className="space-y-4 pb-28 lg:pb-0">
      <label className="block text-sm">
        <span className="mb-1.5 block font-medium">Cari rumah</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nomor rumah atau nama kepala keluarga"
          className="h-11 w-full rounded-xl border border-input bg-card px-3 text-base shadow-xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 sm:h-10 sm:text-sm"
        />
      </label>

      {message && (
        <p role="status" className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
          {message}
        </p>
      )}

      <div className="overflow-x-auto overscroll-x-contain rounded-2xl border border-border bg-card">
        <table className="w-full min-w-max text-left text-sm">
          <caption className="sr-only">
            Matriks pembayaran rumah berdasarkan periode
          </caption>
          <thead className="bg-secondary/60 text-muted-foreground">
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-20 min-w-36 bg-secondary px-3 py-3 font-medium sm:min-w-48"
              >
                Rumah
              </th>
              {periods.map((period) => {
                const monthIndex = Number(period.tanggalMulai.slice(5, 7)) - 1;
                const month = MONTH_LABELS[monthIndex] ?? period.nama;
                const year = period.tanggalMulai.slice(0, 4);
                return (
                  <th
                    key={period.id}
                    scope="col"
                    className="min-w-24 px-3 py-2 text-center font-medium"
                  >
                    <span className="block">{month}</span>
                    {year && (
                      <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                        {year}
                      </span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={periods.length + 1}
                  className="px-4 py-10 text-center text-sm text-muted-foreground"
                >
                  {matrix.length === 0
                    ? "Belum ada rumah aktif pada periode ini."
                    : "Rumah tidak ditemukan."}
                </td>
              </tr>
            ) : (
              filtered.map(({ household, cells }) => (
                <tr key={household.id} className="hover:bg-secondary/30">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 min-w-36 bg-card px-3 py-3 text-left font-medium sm:min-w-48"
                  >
                    <span className="block">{household.kode}</span>
                    {household.nama && (
                      <span className="mt-0.5 block max-w-40 truncate text-xs font-normal text-muted-foreground">
                        {household.nama}
                      </span>
                    )}
                  </th>
                  {cells.map((cell) => {
                    const canPay = cell.status === "Belum Bayar";
                    const checked =
                      cell.status === "Lunas" ||
                      (cell.obligationId !== null && selected.has(cell.obligationId));
                    return (
                      <td key={cell.periodId} className="min-w-24 px-2 py-2 text-center">
                        <label className="mx-auto flex min-h-11 min-w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 transition-colors hover:bg-secondary/60 has-[:disabled]:cursor-not-allowed has-[:disabled]:hover:bg-transparent">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!canPay}
                            onChange={() => toggle(cell)}
                            aria-label={`${household.kode}, ${cell.periodName}: ${cell.status}`}
                            className="size-5 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          />
                          <span className="text-xs leading-4 text-muted-foreground">
                            {cell.status}
                          </span>
                        </label>
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
          {children ? <tfoot className="border-t border-border bg-secondary/40">{children}</tfoot> : null}
        </table>
      </div>

      {selected.size > 0 && (
        <div className="floating-action-bar" aria-live="polite">
          <div className="flex items-center gap-2 rounded-2xl border border-primary/25 bg-card p-2 shadow-lg shadow-primary/10">
            <span className="px-2 text-xs font-medium text-muted-foreground">
              {selected.size} belum disimpan
            </span>
            <Button
              type="button"
              size="sm"
              onClick={saveAll}
              disabled={pending}
              className="h-10"
            >
              {pending ? "Menyimpan..." : "Simpan Semua"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
