import { createHousehold, updateHousehold } from "@/features/households/actions";
import type { Household } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function HouseholdForm({ household }: { household?: Household }) {
  const action = household
    ? updateHousehold.bind(null, household.id)
    : createHousehold;

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <label className="grid gap-2 text-sm font-medium">
        Nomor/kode rumah <span className="text-destructive">*</span>
        <Input name="kode" required maxLength={50} defaultValue={household?.kode ?? ""} />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Nama kepala keluarga <span className="font-normal text-muted-foreground">(opsional)</span>
        <Input name="namaKepalaKeluarga" maxLength={150} defaultValue={household?.namaKepalaKeluarga ?? ""} />
      </label>
      <label className="grid gap-2 text-sm font-medium sm:col-span-2">
        Catatan internal <span className="font-normal text-muted-foreground">(opsional)</span>
        <Textarea name="catatan" maxLength={500} defaultValue={household?.catatan ?? ""} />
      </label>
      <div className="sm:col-span-2">
        <Button type="submit">{household ? "Simpan perubahan" : "Tambah rumah"}</Button>
      </div>
    </form>
  );
}
