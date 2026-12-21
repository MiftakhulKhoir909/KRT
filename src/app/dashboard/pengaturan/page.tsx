import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  ChevronRight,
  ClipboardCheck,
  Database,
  Eye,
  House,
  ReceiptText,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { Feedback } from "@/components/master-data/feedback";
import {
  OwnPasswordForm,
  OwnProfileForm,
} from "@/components/users/profile-forms";
import { authOptions } from "@/features/auth/options";
import {
  hasPermission,
  ROLE_LABELS,
  type RoleCode,
} from "@/features/auth/roles";
import { getDashboardAccess } from "@/features/auth/session";
import { canAccessDataManagement } from "@/features/data-management/catalog";

export const instant = false;

interface SettingItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ sukses?: string | string[]; error?: string | string[] }>;
}) {
  await connection();
  const [session, params] = await Promise.all([
    getServerSession(authOptions),
    searchParams,
  ]);
  const access = getDashboardAccess(session);
  if (!access.ok) redirect(access.redirect);
  const roles = access.session.user.roles ?? [];

  const groups: Array<{ title: string; items: SettingItem[] }> = [];

  const dataItems: SettingItem[] = [];
  if (hasPermission(roles, "households:view")) {
    dataItems.push({ label: "Data rumah", href: "/dashboard/rumah", icon: House });
  }
  if (hasPermission(roles, "collections:configure")) {
    dataItems.push({ label: "Iuran bulanan", href: "/dashboard/pungutan", icon: ReceiptText });
  }
  if (hasPermission(roles, "payments:record")) {
    dataItems.push({ label: "Pemungutan", href: "/dashboard/pemungutan", icon: Wallet });
  }
  if (dataItems.length > 0) groups.push({ title: "Data & Iuran", items: dataItems });

  const financeItems: SettingItem[] = [];
  if (hasPermission(roles, "submissions:review")) {
    financeItems.push({ label: "Pengajuan & pemeriksaan", href: "/dashboard/pengajuan", icon: ClipboardCheck });
  }
  if (hasPermission(roles, "finance:view")) {
    financeItems.push({ label: "Buku kas", href: "/dashboard/buku-kas", icon: Wallet });
  }
  if (financeItems.length > 0) groups.push({ title: "Keuangan", items: financeItems });

  const adminItems: SettingItem[] = [];
  if (hasPermission(roles, "users:manage")) {
    adminItems.push({ label: "Pengguna & peran", href: "/dashboard/pengguna", icon: Users });
  }
  if (canAccessDataManagement(roles)) {
    adminItems.push({ label: "Manajemen data", href: "/dashboard/manajemen-data", icon: Database });
  }
  if (adminItems.length > 0) groups.push({ title: "Administrasi", items: adminItems });

  groups.push({
    title: "Publik",
    items: [{ label: "Transparansi publik", href: "/", icon: Eye }],
  });

  const roleLabels = roles.map((role: RoleCode) => ROLE_LABELS[role] ?? role);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Pengaturan</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Kelola profil dan keamanan akun Anda.
        </p>
      </header>

      <Feedback success={first(params.sukses)} error={first(params.error)} />

      <section
        aria-labelledby="profile-heading"
        className="rounded-xl border bg-card p-4 sm:p-5"
      >
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 id="profile-heading" className="font-semibold">Profil</h2>
            <p className="text-sm text-muted-foreground">
              Nama dan email yang dipakai untuk akun ini.
            </p>
          </div>
          <p className="text-xs text-muted-foreground">
            Peran: {roleLabels.length > 0 ? roleLabels.join(", ") : "—"}
          </p>
        </div>
        <OwnProfileForm
          nama={access.session.user.name ?? "Pengguna"}
          email={access.session.user.email ?? ""}
        />
      </section>

      <section
        aria-labelledby="password-heading"
        className="rounded-xl border bg-card p-4 sm:p-5"
      >
        <div className="mb-4">
          <h2 id="password-heading" className="font-semibold">Keamanan</h2>
          <p className="text-sm text-muted-foreground">
            Ganti kata sandi akun Anda. Sesi di perangkat lain tetap berlaku
            sampai kedaluwarsa.
          </p>
        </div>
        <OwnPasswordForm />
      </section>

      <section
        aria-labelledby="shortcuts-heading"
        className="space-y-4 border-t pt-5"
      >
        <div>
          <h2 id="shortcuts-heading" className="font-semibold">Pintasan</h2>
          <p className="text-sm text-muted-foreground">
            Akses cepat ke menu lain sesuai peran Anda.
          </p>
        </div>

        {groups.map((group) => (
          <section
            key={group.title}
            aria-labelledby={`grup-${group.title}`}
            className="space-y-2"
          >
            <h3
              id={`grup-${group.title}`}
              className="text-xs font-medium text-muted-foreground"
            >
              {group.title}
            </h3>
            <ul className="divide-y rounded-lg border bg-card">
              {group.items.map(({ label, href, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="flex min-h-11 items-center gap-3 px-3 py-2 text-sm font-medium transition-colors hover:bg-muted/60 active:bg-muted"
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                    <span className="flex-1">{label}</span>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>
    </div>
  );
}
