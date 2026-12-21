"use client";

import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  changeOwnPassword,
  updateOwnProfile,
} from "@/features/users/profile-actions";

function SubmitButton({
  children,
  pendingLabel,
  variant,
}: {
  children: string;
  pendingLabel: string;
  variant?: "default" | "outline";
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={variant}
      disabled={pending}
      className="w-full sm:w-auto"
    >
      {pending ? pendingLabel : children}
    </Button>
  );
}

export function OwnProfileForm({
  nama,
  email,
}: {
  nama: string;
  email: string;
}) {
  return (
    <form action={updateOwnProfile} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1.5 text-sm font-medium">
        Nama lengkap <span className="text-destructive">*</span>
        <Input
          name="nama"
          required
          minLength={2}
          maxLength={120}
          autoComplete="name"
          defaultValue={nama}
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Email <span className="text-destructive">*</span>
        <Input
          name="email"
          type="email"
          required
          maxLength={255}
          autoComplete="email"
          defaultValue={email}
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
        Kata sandi saat ini
        <Input
          name="currentPassword"
          type="password"
          maxLength={128}
          autoComplete="current-password"
        />
        <span className="text-xs font-normal text-muted-foreground">
          Wajib diisi jika Anda mengubah email. Kosongkan jika hanya mengubah
          nama.
        </span>
      </label>
      <div className="flex justify-end sm:col-span-2">
        <SubmitButton pendingLabel="Menyimpan...">Simpan profil</SubmitButton>
      </div>
    </form>
  );
}

export function OwnPasswordForm() {
  return (
    <form action={changeOwnPassword} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
        Kata sandi saat ini <span className="text-destructive">*</span>
        <Input
          name="currentPassword"
          type="password"
          required
          maxLength={128}
          autoComplete="current-password"
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Kata sandi baru <span className="text-destructive">*</span>
        <Input
          name="password"
          type="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Konfirmasi kata sandi baru <span className="text-destructive">*</span>
        <Input
          name="passwordConfirm"
          type="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
        />
      </label>
      <p className="text-xs text-muted-foreground sm:col-span-2">
        Minimal 12 karakter. Kata sandi baru harus berbeda dari kata sandi saat
        ini dan tidak ditampilkan kembali setelah disimpan.
      </p>
      <div className="flex justify-end sm:col-span-2">
        <SubmitButton pendingLabel="Memperbarui..." variant="outline">
          Perbarui kata sandi
        </SubmitButton>
      </div>
    </form>
  );
}
