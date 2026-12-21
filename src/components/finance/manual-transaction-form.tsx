import { Button } from "@/components/ui/button";
import { createManualTransaction } from "@/features/finance/actions";
import {
  CASH_CATEGORIES,
  manualCategoriesForType,
  todayJakarta,
  type CashType,
} from "@/features/finance/logic";

export function ManualTransactionForm({ type }: { type: CashType }) {
  const categories = manualCategoriesForType(type);
  return (
    <form action={createManualTransaction} className="grid gap-4 md:grid-cols-2">
      <input type="hidden" name="type" value={type} />
      <label className="grid gap-2 text-sm font-medium">
        Kategori <span className="text-destructive">*</span>
        <select
          name="category"
          required
          defaultValue={categories[0]}
          className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
        >
          {categories.map((category) => (
            <option key={category} value={category}>
              {CASH_CATEGORIES[category].label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Nominal (Rupiah) <span className="text-destructive">*</span>
        <input
          name="amount"
          type="number"
          min="1"
          step="1"
          inputMode="numeric"
          required
          placeholder="Contoh: 150000"
          className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
        />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Tanggal transaksi <span className="text-destructive">*</span>
        <input
          name="transactionDate"
          type="date"
          required
          defaultValue={todayJakarta(new Date())}
          className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
        />
      </label>
      <label className="grid gap-2 text-sm font-medium md:col-span-2">
        Keterangan <span className="text-destructive">*</span>
        <input
          name="description"
          type="text"
          required
          maxLength={500}
          placeholder={
            type === "income"
              ? "Sumber pemasukan lain, misalnya donasi atau hasil kegiatan"
              : "Keperluan pengeluaran, misalnya alat kebersihan atau konsumsi rapat"
          }
          className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
        />
      </label>
      <div className="md:col-span-2">
        <Button type="submit">
          {type === "income" ? "Catat pemasukan" : "Catat pengeluaran"}
        </Button>
      </div>
    </form>
  );
}
