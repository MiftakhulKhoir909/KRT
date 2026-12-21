import Link from "next/link";

import { Feedback } from "@/components/master-data/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CreateUserForm } from "@/components/users/user-forms";
import { listRoleOptions } from "@/features/users/queries";
import { connection } from "next/server";

export const instant = false;

export default async function CreateUserPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();
  const [roleOptions, messages] = await Promise.all([
    listRoleOptions(),
    searchParams,
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Button asChild variant="ghost" size="sm">
        <Link href="/dashboard/pengguna">← Kembali ke daftar pengguna</Link>
      </Button>
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Tambah pengguna</h1>
        <p className="text-muted-foreground">
          Buat akun baru dengan kata sandi yang di-hash dan tetapkan perannya.
        </p>
      </header>
      <Feedback error={messages.error} />
      <Card>
        <CardHeader>
          <CardTitle>Informasi akun</CardTitle>
          <CardDescription>
            Email harus unik. Akun baru langsung aktif setelah dibuat.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CreateUserForm roleOptions={roleOptions} />
        </CardContent>
      </Card>
    </div>
  );
}
