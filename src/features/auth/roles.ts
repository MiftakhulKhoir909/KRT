import { z } from "zod";

export const roleCodeSchema = z.enum([
  "SUPER_ADMIN",
  "KETUA_RT",
  "BENDAHARA",
  "PETUGAS_PUNGUTAN",
]);

export type RoleCode = z.infer<typeof roleCodeSchema>;

export const ROLE_CODES = roleCodeSchema.options;

export const ROLE_LABELS: Record<RoleCode, string> = {
  SUPER_ADMIN: "Super Admin",
  KETUA_RT: "Ketua RT",
  BENDAHARA: "Bendahara",
  PETUGAS_PUNGUTAN: "Petugas Pungutan",
};

export const permissionSchema = z.enum([
  "dashboard:view",
  "users:manage",
  "households:view",
  "households:manage",
  "collections:configure",
  "payments:record",
  "submissions:review",
  "finance:view",
  "finance:manage",
  "finance:settle",
]);

export type Permission = z.infer<typeof permissionSchema>;

/**
 * Hak yang sudah dinyatakan di spesifikasi dan dikonfirmasi untuk Tahap 3.
 * Pemeriksaan pengajuan diberikan kepada Ketua RT, Bendahara, dan Super Admin
 * (lewat hak penuh); pengaju tidak dapat memeriksa pengajuannya sendiri.
 */
const PERMISSION_MATRIX: Record<
  Exclude<RoleCode, "SUPER_ADMIN">,
  readonly Permission[]
> = {
  KETUA_RT: [
    "dashboard:view",
    "households:view",
    "households:manage",
    "collections:configure",
    "submissions:review",
    "finance:view",
    "finance:settle",
  ],
  BENDAHARA: [
    "dashboard:view",
    "households:view",
    "collections:configure",
    "submissions:review",
    "finance:view",
    "finance:manage",
    "finance:settle",
  ],
  PETUGAS_PUNGUTAN: [
    "dashboard:view",
    "households:view",
    "payments:record",
  ],
};

export function hasRole(roles: readonly RoleCode[], role: RoleCode): boolean {
  return roles.includes(role);
}

export function hasAnyRole(
  roles: readonly RoleCode[],
  allowed: readonly RoleCode[],
): boolean {
  return allowed.some((role) => hasRole(roles, role));
}

/**
 * Super Admin mendapat semua hak administrasi. Peran lain hanya mendapat
 * hak yang tercantum eksplisit di matriks; tanpa peran, hasilnya selalu ditolak.
 */
export function hasPermission(
  roles: readonly RoleCode[],
  permission: Permission,
): boolean {
  if (hasRole(roles, "SUPER_ADMIN")) {
    return true;
  }

  return (Object.keys(PERMISSION_MATRIX) as Exclude<RoleCode, "SUPER_ADMIN">[])
    .filter((role) => hasRole(roles, role))
    .some((role) => PERMISSION_MATRIX[role].includes(permission));
}

export function requirePermission(
  roles: readonly RoleCode[],
  permission: Permission,
): void {
  if (!hasPermission(roles, permission)) {
    throw new Error("Akses ditolak.");
  }
}

export function requireRole(roles: readonly RoleCode[], role: RoleCode): void {
  if (!hasRole(roles, role)) {
    throw new Error("Akses ditolak.");
  }
}
