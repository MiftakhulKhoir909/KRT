import Link from "next/link";
import { getServerSession } from "next-auth";

import { Feedback } from "@/components/master-data/feedback";
import { HouseholdForm } from "@/components/master-data/household-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { authOptions } from "@/features/auth/options";
import { hasPermission } from "@/features/auth/roles";
import { listHouseholds } from "@/features/households/queries";
import { connection } from "next/server";

interface SearchParams {
  q?: string | string[];
  status?: string | string[];
  page?: string | string[];
  sukses?: string | string[];
  error?: string | string[];
}

function first(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

export const instant = false;

export default async function HouseholdsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const params = await searchParams;
  const statusValue = first(params.status);
  const status = statusValue === "active" || statusValue === "inactive" ? statusValue : "all";
  const q = first(params.q) ?? "";
  const page = Number(first(params.page) ?? "1");
  const data = await listHouseholds({ q, status, page: Number.isFinite(page) ? page : 1 });
  const session = await getServerSession(authOptions);
  const canManage = hasPermission(session?.user.roles ?? [], "households:manage");

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Data rumah"
        description="Kelola nomor rumah dan nama kepala keluarga tanpa mengumpulkan data pribadi yang tidak diperlukan."
      />
      <Feedback success={first(params.sukses)} error={first(params.error)} />

      {canManage && (
        <Card>
          <CardHeader><CardTitle>Tambah rumah</CardTitle><CardDescription>Data pribadi yang tidak diperlukan tidak dikumpulkan.</CardDescription></CardHeader>
          <CardContent><HouseholdForm /></CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Daftar rumah <span className="text-muted-foreground">({data.total})</span></CardTitle>
          <CardDescription>Cari berdasarkan nomor rumah atau nama kepala keluarga.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form method="get" className="grid gap-3 sm:grid-cols-[1fr_140px_auto]">
            <Input name="q" aria-label="Cari rumah" placeholder="Cari nomor atau nama rumah" defaultValue={q} />
            <select name="status" aria-label="Filter status rumah" defaultValue={status} className="field-select">
              <option value="all">Semua status</option><option value="active">Aktif</option><option value="inactive">Nonaktif</option>
            </select>
            <Button type="submit" variant="secondary">Terapkan</Button>
          </form>
          {data.rows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center text-sm text-muted-foreground">{data.total === 0 ? "Belum ada data rumah yang sesuai." : "Tidak ada rumah pada halaman ini."}</p>
          ) : (
            <div className="divide-y divide-border/70 rounded-2xl border border-border bg-card">
              {data.rows.map((household) => (
                <div key={household.id} className="flex min-h-16 items-center gap-3 px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">Rumah {household.kode}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {household.namaKepalaKeluarga || "Nama kepala keluarga belum diisi"}
                    </p>
                  </div>
                  <span
                    className={
                      household.isActive
                        ? "shrink-0 rounded-full border border-income/25 bg-income/10 px-2.5 py-0.5 text-xs font-medium text-income"
                        : "shrink-0 rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
                    }
                  >
                    {household.isActive ? "Aktif" : "Nonaktif"}
                  </span>
                  <Button asChild variant="outline" size="sm" className="shrink-0">
                    <Link href={`/dashboard/rumah/${household.id}`}>
                      {canManage ? "Ubah" : "Lihat"}
                    </Link>
                  </Button>
                </div>
              ))}
            </div>
          )}
          {data.totalPages > 1 && <nav aria-label="Halaman daftar rumah" className="flex items-center justify-between text-sm"><span>Halaman {data.page} dari {data.totalPages}</span><div className="flex gap-2">{data.page > 1 && <Button asChild variant="outline" size="sm"><Link href={{ query: { q, status, page: data.page - 1 } }}>Sebelumnya</Link></Button>}{data.page < data.totalPages && <Button asChild variant="outline" size="sm"><Link href={{ query: { q, status, page: data.page + 1 } }}>Berikutnya</Link></Button>}</div></nav>}
        </CardContent>
      </Card>
    </div>
  );
}
