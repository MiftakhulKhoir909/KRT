import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createUserAccount,
  resetUserPassword,
  setUserActive,
  updateUserProfile,
  updateUserRoles,
} from "@/features/users/actions";

interface RoleOption {
  id: string;
  kode: string;
  nama: string;
  deskripsi: string | null;
}

interface UserForForms {
  id: string;
  nama: string;
  email: string;
  isActive: boolean;
  roles: string[];
}

function RoleCheckboxes({
  roleOptions,
  selected,
}: {
  roleOptions: RoleOption[];
  selected: string[];
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">
        Peran <span className="text-destructive">*</span>
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {roleOptions.map((role) => (
          <label
            key={role.id}
            className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm hover:bg-muted/40"
          >
            <input
              type="checkbox"
              name="roles"
              value={role.kode}
              defaultChecked={selected.includes(role.kode)}
              className="mt-0.5 size-4 accent-primary"
            />
            <span>
              <span className="block font-medium">{role.nama}</span>
              {role.deskripsi && (
                <span className="block text-xs text-muted-foreground">
                  {role.deskripsi}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function CreateUserForm({ roleOptions }: { roleOptions: RoleOption[] }) {
  return (
    <form action={createUserAccount} className="grid gap-4 sm:grid-cols-2">
      <label className="grid gap-2 text-sm font-medium">
        Nama lengkap <span className="text-destructive">*</span>
        <Input name="nama" required minLength={2} maxLength={120} autoComplete="off" />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Email <span className="text-destructive">*</span>
        <Input name="email" type="email" required maxLength={255} autoComplete="off" />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Kata sandi <span className="text-destructive">*</span>
        <Input
          name="password"
          type="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
        />
        <span className="text-xs font-normal text-muted-foreground">
          Minimal 12 karakter. Simpan sebagai hash bcrypt, bukan teks biasa.
        </span>
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Konfirmasi kata sandi <span className="text-destructive">*</span>
        <Input
          name="passwordConfirm"
          type="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
        />
      </label>
      <div className="sm:col-span-2">
        <RoleCheckboxes roleOptions={roleOptions} selected={[]} />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit">Buat akun pengguna</Button>
      </div>
    </form>
  );
}

export function UpdateUserProfileForm({ user }: { user: UserForForms }) {
  return (
    <form
      action={updateUserProfile.bind(null, user.id)}
      className="grid gap-4 sm:grid-cols-2"
    >
      <label className="grid gap-2 text-sm font-medium">
        Nama lengkap <span className="text-destructive">*</span>
        <Input
          name="nama"
          required
          minLength={2}
          maxLength={120}
          defaultValue={user.nama}
        />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Email <span className="text-destructive">*</span>
        <Input
          name="email"
          type="email"
          required
          maxLength={255}
          defaultValue={user.email}
        />
      </label>
      <div className="sm:col-span-2">
        <Button type="submit">Simpan informasi</Button>
      </div>
    </form>
  );
}

export function UpdateUserRolesForm({
  user,
  roleOptions,
  isSelf,
}: {
  user: UserForForms;
  roleOptions: RoleOption[];
  isSelf: boolean;
}) {
  return (
    <form action={updateUserRoles.bind(null, user.id)} className="space-y-4">
      <RoleCheckboxes roleOptions={roleOptions} selected={user.roles} />
      {isSelf && (
        <p className="text-sm text-muted-foreground">
          Peran akun Anda sendiri tidak dapat diubah dari halaman ini.
        </p>
      )}
      <Button type="submit" disabled={isSelf}>
        Simpan peran
      </Button>
    </form>
  );
}

export function ResetUserPasswordForm({ user }: { user: UserForForms }) {
  return (
    <form
      action={resetUserPassword.bind(null, user.id)}
      className="grid gap-4 sm:grid-cols-2"
    >
      <label className="grid gap-2 text-sm font-medium">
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
      <label className="grid gap-2 text-sm font-medium">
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
        Kata sandi lama tidak dapat dilihat. Kata sandi baru langsung di-hash
        dengan bcrypt dan tidak pernah ditampilkan kembali.
      </p>
      <div className="sm:col-span-2">
        <Button type="submit" variant="outline">
          Atur ulang kata sandi
        </Button>
      </div>
    </form>
  );
}

export function UserActiveToggle({
  user,
  isSelf,
}: {
  user: UserForForms;
  isSelf: boolean;
}) {
  const nextActive = !user.isActive;
  const disabled = isSelf && !nextActive;

  return (
    <form action={setUserActive.bind(null, user.id)} className="space-y-3">
      <input type="hidden" name="isActive" value={String(nextActive)} />
      <p className="text-sm text-muted-foreground">
        {user.isActive
          ? "Akun aktif dapat masuk sesuai perannya. Menonaktifkan akun tidak menghapus riwayat."
          : "Akun nonaktif tidak dapat login dan tidak memperoleh akses dari sesi lama."}
      </p>
      {disabled && (
        <p className="text-sm text-muted-foreground">
          Anda tidak dapat menonaktifkan akun yang sedang digunakan sendiri.
        </p>
      )}
      <Button type="submit" variant={user.isActive ? "destructive" : "default"} disabled={disabled}>
        {user.isActive ? "Nonaktifkan akun" : "Aktifkan akun"}
      </Button>
    </form>
  );
}
