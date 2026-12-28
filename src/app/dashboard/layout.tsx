import type { ReactNode } from "react";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Wallet } from "lucide-react";

import { LogoutButton } from "@/components/auth/logout-button";
import { UserInfo } from "@/components/auth/user-info";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { authOptions } from "@/features/auth/options";
import { getDashboardAccess } from "@/features/auth/session";
import { hasPermission } from "@/features/auth/roles";
import { canAccessDataManagement } from "@/features/data-management/catalog";

export const instant = false;

function initials(nama: string) {
  return (
    nama
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "P"
  );
}

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Cegah pembacaan sesi saat build; dashboard selalu dinamis.
  await connection();

  const session = await getServerSession(authOptions);
  const access = getDashboardAccess(session);

  if (!access.ok) {
    redirect(access.redirect);
  }

  const roles = access.session.user.roles ?? [];
  const user = {
    nama: access.session.user.name ?? "Pengguna",
    email: access.session.user.email ?? "",
    roles,
  };

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <AppSidebar
        user={user}
        canViewHouseholds={hasPermission(roles, "households:view")}
        canManageCollections={hasPermission(roles, "collections:configure")}
        canManageUsers={hasPermission(roles, "users:manage")}
        canRecordPayments={hasPermission(roles, "payments:record")}
        canReviewSubmissions={hasPermission(roles, "submissions:review")}
        canViewFinance={hasPermission(roles, "finance:view")}
        canManageData={canAccessDataManagement(roles)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-top sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border/80 bg-background/90 px-4 backdrop-blur lg:hidden">
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Wallet aria-hidden="true" className="size-4" />
            </span>
            <span className="text-base font-bold tracking-tight">KasRT</span>
          </Link>
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="max-w-36 truncate text-sm font-medium">{user.nama}</span>
            <Link
              href="/dashboard/pengaturan"
              aria-label="Pengaturan akun"
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground"
            >
              {initials(user.nama)}
            </Link>
          </div>
        </header>
        <header className="sticky top-0 z-20 hidden h-16 items-center justify-between gap-3 border-b border-border/80 bg-background/90 px-8 backdrop-blur lg:flex">
          <UserInfo nama={user.nama} email={user.email} roles={roles} />
          <LogoutButton />
        </header>
        <main className="dashboard-main mx-auto w-full max-w-[1440px] min-w-0 flex-1 px-4 pt-5 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
