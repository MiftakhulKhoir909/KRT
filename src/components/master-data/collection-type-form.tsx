import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createCollectionType, updateCollectionType } from "@/features/collections/actions";
import type { CollectionType } from "@/db/schema";

export function CollectionTypeForm({ type }: { type?: CollectionType }) {
  const action = type ? updateCollectionType.bind(null, type.id) : createCollectionType;
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <label className="grid gap-2 text-sm font-medium">
        Nama jenis pungutan <span className="text-destructive">*</span>
        <Input name="nama" required maxLength={150} defaultValue={type?.nama ?? ""} />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Nominal standar (Rupiah)
        <Input name="nominalStandar" type="number" min="0" step="1" inputMode="numeric" defaultValue={type?.nominalStandar ?? ""} />
      </label>
      <label className="grid gap-2 text-sm font-medium sm:col-span-2">
        Deskripsi
        <Textarea name="deskripsi" maxLength={500} defaultValue={type?.deskripsi ?? ""} />
      </label>
      <label className="grid gap-2 text-sm font-medium sm:col-span-2">
        Aturan periode/frekuensi <span className="font-normal text-muted-foreground">(deskriptif; tidak membuat periode otomatis)</span>
        <Input name="aturanFrekuensi" maxLength={200} defaultValue={type?.aturanFrekuensi ?? ""} placeholder="Contoh: iuran rutin bulanan" />
      </label>
      <label className="grid gap-2 text-sm font-medium sm:col-span-2">
        Ketentuan iuran <span className="font-normal text-muted-foreground">(deskriptif; pembayaran iuran dilakukan penuh)</span>
        <Textarea name="ketentuanPembayaran" maxLength={500} defaultValue={type?.ketentuanPembayaran ?? ""} />
      </label>
      <div className="sm:col-span-2">
        <Button type="submit">{type ? "Simpan perubahan" : "Tambah jenis pungutan"}</Button>
      </div>
    </form>
  );
}
