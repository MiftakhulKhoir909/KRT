import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createCollectionPeriod, updateCollectionPeriod } from "@/features/collections/actions";
import type { CollectionPeriod } from "@/db/schema";

export interface CollectionTypeOption {
  id: string;
  nama: string;
  nominalStandar: number | null;
}

export function PeriodForm({ period, types }: { period?: CollectionPeriod; types: CollectionTypeOption[] }) {
  const action = period ? updateCollectionPeriod.bind(null, period.id) : createCollectionPeriod;
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <label className="grid gap-2 text-sm font-medium">
        Jenis pungutan <span className="text-destructive">*</span>
        <select name="collectionTypeId" required defaultValue={period?.collectionTypeId ?? ""} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm">
          <option value="" disabled>Pilih jenis pungutan</option>
          {types.map((type) => <option key={type.id} value={type.id}>{type.nama}</option>)}
        </select>
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Nama periode <span className="text-destructive">*</span>
        <Input name="nama" required maxLength={150} defaultValue={period?.nama ?? ""} placeholder="Contoh: Januari 2027" />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Tanggal mulai <span className="text-destructive">*</span>
        <Input name="tanggalMulai" type="date" required defaultValue={period?.tanggalMulai ?? ""} />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Tanggal selesai <span className="text-destructive">*</span>
        <Input name="tanggalSelesai" type="date" required defaultValue={period?.tanggalSelesai ?? ""} />
      </label>
      <label className="grid gap-2 text-sm font-medium sm:col-span-2">
        Nominal kewajiban standar (Rupiah) <span className="text-destructive">*</span>
        <Input name="nominalKewajiban" type="number" min="0" step="1" inputMode="numeric" required defaultValue={period?.nominalKewajiban ?? ""} />
        <span className="font-normal text-muted-foreground">Nominal ini menjadi nilai awal; saat Tahap 2 kewajiban per rumah tetap dipilih dan dicatat satu per satu.</span>
      </label>
      <div className="sm:col-span-2">
        <Button type="submit">{period ? "Simpan perubahan" : "Buat periode Draft"}</Button>
      </div>
    </form>
  );
}
