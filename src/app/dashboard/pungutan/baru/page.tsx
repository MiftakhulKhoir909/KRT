import Link from "next/link";

import { createMonthlyCollection } from "@/features/collections/monthly-actions";
import { getDefaultCollectorId, listEligibleCollectors } from "@/features/collections/monthly-queries";
import { listActiveHouseholdsCount } from "@/features/households/queries";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MonthlyCollectionPreview } from "@/components/collections/monthly-collection-preview";
import { connection } from "next/server";

export const instant = false;

export default async function NewMonthlyCollectionPage() {
  await connection();
  const [collectors, defaultCollectorId, householdCount] = await Promise.all([
    listEligibleCollectors(),
    getDefaultCollectorId(),
    listActiveHouseholdsCount(),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Tambah iuran</h1>
        <p className="text-sm text-muted-foreground">Buat periode bulanan dan kewajiban rumah aktif secara otomatis dalam satu transaksi.</p>
      </header>

      <Card>
        <CardHeader><CardTitle>Data iuran</CardTitle><CardDescription>Isi data, pilih petugas, lalu tinjau pratinjau sebelum menyimpan.</CardDescription></CardHeader>
        <CardContent>
          <form action={createMonthlyCollection} className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1.5 md:col-span-2"><Label htmlFor="nama">Nama iuran</Label><Input id="nama" name="nama" required maxLength={150} placeholder="Contoh: Kebersihan" /></div>
              <div className="space-y-1.5"><Label htmlFor="nominalPerBulan">Nominal per bulan (Rp)</Label><Input id="nominalPerBulan" name="nominalPerBulan" type="number" min="1" required placeholder="20000" /></div>
              <div className="space-y-1.5"><Label htmlFor="collectorId">Petugas pemungut</Label><select id="collectorId" name="collectorId" required defaultValue={defaultCollectorId ?? ""} className="field-select"><option value="" disabled>Pilih petugas</option>{collectors.map((collector) => <option key={collector.id} value={collector.id}>{collector.nama}</option>)}</select></div>
              <div className="space-y-1.5"><Label htmlFor="bulanMulai">Bulan mulai</Label><Input id="bulanMulai" name="bulanMulai" type="month" required /></div>
              <div className="space-y-1.5"><Label htmlFor="bulanSelesai">Bulan selesai</Label><Input id="bulanSelesai" name="bulanSelesai" type="month" required /></div>
            </div>

            <MonthlyCollectionPreview householdCount={householdCount} />

            <div className="flex justify-end gap-2">
              <Button asChild type="button" variant="outline"><Link href="/dashboard/pungutan">Batal</Link></Button>
              <Button type="submit">Simpan iuran</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
