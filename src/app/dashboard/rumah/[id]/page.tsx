import Link from "next/link";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth";

import { Feedback } from "@/components/master-data/feedback";
import { HouseholdForm } from "@/components/master-data/household-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { authOptions } from "@/features/auth/options";
import { hasPermission } from "@/features/auth/roles";
import { setHouseholdActive } from "@/features/households/actions";
import { getHousehold } from "@/features/households/queries";
import { connection } from "next/server";

export const instant = false;

export default async function HouseholdDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sukses?: string; error?: string }> }) {
  await connection();
  const [{ id }, messages] = await Promise.all([params, searchParams]);
  const household = await getHousehold(id);
  if (!household) notFound();
  const session = await getServerSession(authOptions);
  const canManage = hasPermission(session?.user.roles ?? [], "households:manage");

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Button asChild variant="ghost" size="sm"><Link href="/dashboard/rumah">← Kembali ke data rumah</Link></Button>
      <header className="space-y-2"><h1 className="text-2xl font-semibold tracking-tight">Rumah {household.kode}</h1><p className="text-muted-foreground">Status: {household.isActive ? "Aktif" : "Nonaktif"}</p></header>
      <Feedback success={messages.sukses} error={messages.error} />
      <Card>
        <CardHeader><CardTitle>Informasi rumah</CardTitle><CardDescription>Riwayat rumah dipertahankan meskipun rumah dinonaktifkan.</CardDescription></CardHeader>
        <CardContent className="space-y-5">
          {canManage ? <HouseholdForm household={household} /> : <dl className="grid gap-4 sm:grid-cols-2"><div><dt className="text-sm text-muted-foreground">Nomor rumah</dt><dd className="font-medium">{household.kode}</dd></div><div><dt className="text-sm text-muted-foreground">Kepala keluarga</dt><dd className="font-medium">{household.namaKepalaKeluarga || "—"}</dd></div><div><dt className="text-sm text-muted-foreground">Catatan</dt><dd className="font-medium">{household.catatan || "—"}</dd></div></dl>}
          {canManage && <form action={setHouseholdActive.bind(null, household.id)} className="border-t pt-4"><input type="hidden" name="isActive" value={String(!household.isActive)} /><Button type="submit" variant={household.isActive ? "destructive" : "outline"}>{household.isActive ? "Nonaktifkan rumah" : "Aktifkan kembali"}</Button></form>}
        </CardContent>
      </Card>
    </div>
  );
}
