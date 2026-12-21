"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  ClipboardCheck,
  Database,
  House,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Settings,
  Users,
  Wallet,
} from "lucide-react";

import { LogoutButton } from "@/components/auth/logout-button";
import { UserInfo } from "@/components/auth/user-info";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

type MenuPermission =
  | "dashboard"
  | "households"
  | "collections"
  | "users"
  | "payments"
  | "submissions"
  | "finance"
  | "data";

interface MenuItem {
  label: string;
  icon: LucideIcon;
  href: string;
  permission?: MenuPermission;
}

interface MenuGroup {
  label: string;
  items: MenuItem[];
}

const navigationGroups: MenuGroup[] = [
  {
    label: "Utama",
    items: [
      { label: "Ringkasan", icon: LayoutDashboard, href: "/dashboard", permission: "dashboard" },
    ],
  },
  {
    label: "Data & iuran",
    items: [
      { label: "Data rumah", icon: House, href: "/dashboard/rumah", permission: "households" },
      { label: "Iuran bulanan", icon: ReceiptText, href: "/dashboard/pungutan", permission: "collections" },
      { label: "Pemungutan", icon: Wallet, href: "/dashboard/pemungutan", permission: "payments" },
    ],
  },
  {
    label: "Pemeriksaan & kas",
    items: [
      { label: "Pengajuan", icon: ClipboardCheck, href: "/dashboard/pengajuan", permission: "submissions" },
      { label: "Buku kas", icon: Wallet, href: "/dashboard/buku-kas", permission: "finance" },
      { label: "Laporan", icon: BookOpen, href: "/dashboard/laporan", permission: "finance" },
    ],
  },
  {
    label: "Administrasi",
    items: [
      { label: "Manajemen data", icon: Database, href: "/dashboard/manajemen-data", permission: "data" },
      { label: "Pengguna", icon: Users, href: "/dashboard/pengguna", permission: "users" },
      { label: "Pengaturan", icon: Settings, href: "/dashboard/pengaturan" },
    ],
  },
];

interface SidebarPermissions {
  canViewHouseholds: boolean;
  canManageCollections: boolean;
  canManageUsers: boolean;
  canRecordPayments: boolean;
  canReviewSubmissions: boolean;
  canViewFinance: boolean;
  canManageData: boolean;
}

interface NavUser {
  nama: string;
  email: string;
  roles: readonly (
    | "SUPER_ADMIN"
    | "KETUA_RT"
    | "BENDAHARA"
    | "PETUGAS_PUNGUTAN"
  )[];
}

function isAllowed(permission: MenuPermission | undefined, perms: SidebarPermissions): boolean {
  switch (permission) {
    case undefined:
    case "dashboard":
      return true;
    case "households":
      return perms.canViewHouseholds;
    case "collections":
      return perms.canManageCollections;
    case "users":
      return perms.canManageUsers;
    case "payments":
      return perms.canRecordPayments;
    case "submissions":
      return perms.canReviewSubmissions;
    case "finance":
      return perms.canViewFinance;
    case "data":
      return perms.canManageData;
  }
}

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function primaryMobileItems(permissions: SidebarPermissions): MenuItem[] {
  const candidates: Array<{ item: MenuItem; allowed: boolean }> = [
    {
      item: { label: "Pemungutan", icon: Wallet, href: "/dashboard/pemungutan" },
      allowed: permissions.canRecordPayments,
    },
    {
      item: { label: "Pengajuan", icon: ClipboardCheck, href: "/dashboard/pengajuan" },
      allowed: permissions.canReviewSubmissions,
    },
    {
      item: { label: "Buku kas", icon: Wallet, href: "/dashboard/buku-kas" },
      allowed: permissions.canViewFinance,
    },
    {
      item: { label: "Iuran", icon: ReceiptText, href: "/dashboard/pungutan" },
      allowed: permissions.canManageCollections,
    },
    {
      item: { label: "Rumah", icon: House, href: "/dashboard/rumah" },
      allowed: permissions.canViewHouseholds,
    },
    {
      item: { label: "Pengguna", icon: Users, href: "/dashboard/pengguna" },
      allowed: permissions.canManageUsers,
    },
  ];
  return [
    { label: "Ringkasan", icon: LayoutDashboard, href: "/dashboard" },
    ...candidates
      .filter(({ allowed }) => allowed)
      .slice(0, 2)
      .map(({ item }) => item),
  ];
}

function SidebarContent({
  permissions,
  collapsed = false,
  large = false,
  onNavigate,
}: {
  permissions: SidebarPermissions;
  collapsed?: boolean;
  large?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigasi pengurus"
      className={cn(
        "flex flex-col gap-4 overflow-y-auto py-2",
        collapsed ? "items-center px-2" : "px-3",
      )}
    >
      {navigationGroups.map((group) => {
        const items = group.items.filter((item) => isAllowed(item.permission, permissions));
        if (items.length === 0) return null;
        return (
          <div key={group.label} className="w-full space-y-0.5">
            {!collapsed ? (
              <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">
                {group.label}
              </p>
            ) : (
              <div className="mx-auto mb-2 h-px w-6 bg-border" aria-hidden="true" />
            )}
            {items.map(({ label, icon: Icon, href }) => {
              const active = isActivePath(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onNavigate}
                  title={collapsed ? label : undefined}
                  aria-label={collapsed ? label : undefined}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center rounded-lg text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                    collapsed ? "size-10 justify-center" : "gap-3 px-3",
                    large ? "min-h-12" : "min-h-10",
                    active
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  {!collapsed ? <span className="flex-1 truncate">{label}</span> : null}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}

function Brand({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", collapsed ? "justify-center" : "px-1")}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <Wallet aria-hidden="true" className="size-4" />
      </span>
      {!collapsed ? (
        <span className="truncate text-base font-semibold tracking-tight">{APP_NAME}</span>
      ) : null}
    </div>
  );
}

export function AppSidebar({
  user,
  ...props
}: SidebarPermissions & { user: NavUser }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const permissions: SidebarPermissions = {
    canViewHouseholds: props.canViewHouseholds,
    canManageCollections: props.canManageCollections,
    canManageUsers: props.canManageUsers,
    canRecordPayments: props.canRecordPayments,
    canReviewSubmissions: props.canReviewSubmissions,
    canViewFinance: props.canViewFinance,
    canManageData: props.canManageData,
  };
  const mobileItems = primaryMobileItems(permissions);

  return (
    <>
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-sidebar transition-[width] duration-200 lg:flex",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <div className="flex min-h-16 items-center justify-between gap-2 border-b px-3">
          <Brand collapsed={collapsed} />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? "Lebarkan menu" : "Ciutkan menu"}
            title={collapsed ? "Lebarkan menu" : "Ciutkan menu"}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" />
            ) : (
              <PanelLeftClose aria-hidden="true" />
            )}
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <SidebarContent permissions={permissions} collapsed={collapsed} />
        </div>
      </aside>

      <nav
        aria-label="Navigasi utama"
        className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex h-16 max-w-lg items-stretch">
          {mobileItems.map(({ label, icon: Icon, href }) => {
            const active = isActivePath(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-xs font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon aria-hidden="true" className="size-5 shrink-0" />
                <span className="max-w-full truncate">{label}</span>
              </Link>
            );
          })}

          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-xs font-medium text-muted-foreground transition-colors"
                aria-label="Buka menu lainnya"
              >
                <Menu aria-hidden="true" className="size-5 shrink-0" />
                <span>Menu</span>
              </button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[86vw] max-w-sm gap-0 p-0">
              <SheetHeader className="border-b p-4 text-left">
                <SheetTitle className="sr-only">Menu navigasi</SheetTitle>
                <div className="flex items-center justify-between gap-2 pr-10">
                  <Brand />
                </div>
                <div className="pt-3">
                  <UserInfo nama={user.nama} email={user.email} roles={user.roles} />
                </div>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <SidebarContent
                  permissions={permissions}
                  large
                  onNavigate={() => setMenuOpen(false)}
                />
              </div>
              <div className="border-t p-4">
                <LogoutButton className="w-full" />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </>
  );
}
