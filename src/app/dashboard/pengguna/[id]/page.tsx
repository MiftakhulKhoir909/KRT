import Link from "next/link";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth";

import { Feedback } from "@/components/master-data/feedback";
import { Button } from "@/components/ui/button";
import {
  ResetUserPasswordForm,
  UpdateUserProfileForm,
  UpdateUserRolesForm,
  UserActiveToggle,
} from "@/components/users/user-forms";
import { authOptions } from "@/features/auth/options";
import { formatTanggal } from "@/lib/format";
import { getUserDetail, listRoleOptions } from "@/features/users/queries";
import { connection } from "next/server";

export const instant = false;

export default async function UserDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sukses?: string; error?: string }>;
}) {
  await connection();
  const [{ id }, messages] = await Promise.all([params, searchParams]);
  const [user, roleOptions, session] = await Promise.all([
    getUserDetail(id),
    listRoleOptions(),
    getServerSession(authOptions),
  ]);
  if (!user) notFound();

  const isSelf = session?.user?.id === user.id;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Button asChild variant="ghost" size="sm">
        <Link href="/dashboard/pengguna">← Daftar pengguna</Link>
      </Button>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{user.nama}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {user.email} · {user.isActive ? "Aktif" : "Nonaktif"}
          {isSelf ? " · Akun Anda" : ""}
        </p>
      </header>
      <Feedback success={messages.sukses} error={messages.error} />

      <section aria-labelledby="profile-heading" className="space-y-3 border-t pt-4">
        <div>
          <h2 id="profile-heading" className="font-semibold">Informasi pengguna</h2>
          <p className="text-sm text-muted-foreground">
            Dibuat {formatTanggal(user.createdAt)} · Diperbarui {formatTanggal(user.updatedAt)}
          </p>
        </div>
        <UpdateUserProfileForm user={user} />
      </section>

      <section aria-labelledby="roles-heading" className="space-y-3 border-t pt-4">
        <div>
          <h2 id="roles-heading" className="font-semibold">Peran dan hak akses</h2>
          <p className="text-sm text-muted-foreground">
            Perubahan peran dicatat di jejak audit.
          </p>
        </div>
        <UpdateUserRolesForm user={user} roleOptions={roleOptions} isSelf={isSelf} />
      </section>

      <section aria-labelledby="account-status-heading" className="space-y-3 border-t pt-4">
        <div>
          <h2 id="account-status-heading" className="font-semibold">Status akun</h2>
          <p className="text-sm text-muted-foreground">
            Akun tidak dihapus permanen agar riwayat tetap utuh.
          </p>
        </div>
        <UserActiveToggle user={user} isSelf={isSelf} />
      </section>

      <section aria-labelledby="password-heading" className="space-y-3 border-t pt-4">
        <div>
          <h2 id="password-heading" className="font-semibold">Atur ulang kata sandi</h2>
          <p className="text-sm text-muted-foreground">
            Kata sandi lama tidak ditampilkan. Sandi baru minimal 12 karakter.
          </p>
        </div>
        <ResetUserPasswordForm user={user} />
      </section>
    </div>
  );
}
