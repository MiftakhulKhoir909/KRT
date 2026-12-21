import Link from "next/link";

import { Feedback } from "@/components/master-data/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ROLE_LABELS, type RoleCode } from "@/features/auth/roles";
import { listUsers } from "@/features/users/queries";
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

function roleLabel(kode: string) {
  return ROLE_LABELS[kode as RoleCode] ?? kode;
}

export const instant = false;

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  const params = await searchParams;
  const statusValue = first(params.status);
  const status =
    statusValue === "active" || statusValue === "inactive" ? statusValue : "all";
  const q = first(params.q) ?? "";
  const page = Number(first(params.page) ?? "1");
  const data = await listUsers({
    q,
    status,
    page: Number.isFinite(page) ? page : 1,
  });

  function pageHref(nextPage: number) {
    const query = new URLSearchParams({ q, status, page: String(nextPage) });
    return `/dashboard/pengguna?${query.toString()}`;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pengguna</h1>
        </div>
        <Button asChild>
          <Link href="/dashboard/pengguna/tambah">Tambah pengguna</Link>
        </Button>
      </header>
      <Feedback success={first(params.sukses)} error={first(params.error)} />

      <Card>
        <CardHeader>
          <CardTitle>
            Daftar pengguna <span className="text-muted-foreground">({data.total})</span>
          </CardTitle>
          <CardDescription>Cari berdasarkan nama atau email dan filter status akun.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form method="get" className="grid gap-3 sm:grid-cols-[1fr_180px_auto]">
            <Input
              name="q"
              aria-label="Cari pengguna"
              placeholder="Cari nama atau email"
              defaultValue={q}
            />
            <select
              name="status"
              aria-label="Filter status pengguna"
              defaultValue={status}
              className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
            >
              <option value="all">Semua status</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </select>
            <Button type="submit" variant="secondary">
              Terapkan
            </Button>
          </form>

          {data.rows.length === 0 ? (
            <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Tidak ada pengguna yang sesuai.
            </p>
          ) : (
            <div className="divide-y rounded-lg border">
              {data.rows.map((user) => (
                <div key={user.id} className="flex items-center gap-3 px-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{user.nama}</p>
                    <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                    <p className="mt-1 text-xs">
                      {user.roles.length === 0
                        ? "Tanpa peran"
                        : user.roles.map(roleLabel).join(" · ")}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-xs ${user.isActive ? "border-primary/30 bg-primary/10" : "border-destructive/30 bg-destructive/10 text-destructive"}`}
                  >
                    {user.isActive ? "Aktif" : "Nonaktif"}
                  </span>
                  <Button asChild variant="outline" size="sm" className="shrink-0">
                    <Link href={`/dashboard/pengguna/${user.id}`}>Kelola</Link>
                  </Button>
                </div>
              ))}
            </div>
          )}

          {data.totalPages > 1 && (
            <nav
              aria-label="Halaman daftar pengguna"
              className="flex items-center justify-between text-sm"
            >
              <span>
                Halaman {data.page} dari {data.totalPages}
              </span>
              <div className="flex gap-2">
                {data.page > 1 && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={pageHref(data.page - 1)}>Sebelumnya</Link>
                  </Button>
                )}
                {data.page < data.totalPages && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={pageHref(data.page + 1)}>Berikutnya</Link>
                  </Button>
                )}
              </div>
            </nav>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
