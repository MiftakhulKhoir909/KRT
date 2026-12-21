import type { ReactNode } from "react";
import { getServerSession } from "next-auth";
import { connection } from "next/server";
import { redirect } from "next/navigation";

import { LogoutButton } from "@/components/auth/logout-button";
import { UserInfo } from "@/components/auth/user-info";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { authOptions } from "@/features/auth/options";
import { getDashboardAccess } from "@/features/auth/session";
import { hasPermission } from "@/features/auth/roles";
import { canAccessDataManagement } from "@/features/data-management/catalog";

export const instant = false;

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
        <header className="sticky top-0 z-20 hidden h-14 items-center justify-between gap-3 border-b bg-background/90 px-6 backdrop-blur lg:flex">
          <UserInfo nama={user.nama} email={user.email} roles={roles} />
          <LogoutButton />
        </header>
        <main className="dashboard-main mx-auto w-full max-w-[1440px] min-w-0 flex-1 px-4 pt-4 lg:px-6 lg:py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
