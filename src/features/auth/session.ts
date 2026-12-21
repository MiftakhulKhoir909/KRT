import type { Session } from "next-auth";

import { hasAnyRole, ROLE_CODES, type RoleCode } from "./roles";

export const LOGIN_PATH = "/login";
export const DASHBOARD_PATH = "/dashboard";

/**
 * Tujuan default dashboard per peran. Semua rute sudah ada di aplikasi.
 * Jika pengguna memiliki beberapa peran, peran dengan hak paling luas dipakai.
 */
const ROLE_DASHBOARD_PATHS: { role: RoleCode; path: string }[] = [
  { role: "SUPER_ADMIN", path: "/dashboard/pengguna" },
  { role: "KETUA_RT", path: DASHBOARD_PATH },
  { role: "BENDAHARA", path: "/dashboard/buku-kas" },
  { role: "PETUGAS_PUNGUTAN", path: "/dashboard/pemungutan" },
];

export function getRoleDashboardPath(roles: readonly RoleCode[]): string {
  const match = ROLE_DASHBOARD_PATHS.find(({ role }) => roles.includes(role));
  return match?.path ?? DASHBOARD_PATH;
}

/**
 * Hanya izinkan tujuan internal di bawah /dashboard agar parameter callbackUrl
 * tidak dapat dipakai untuk open redirect. Nilai tidak valid diabaikan.
 */
export function sanitizeCallbackUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const candidate = value.trim();
  if (!candidate || candidate.length > 512) return null;
  if (!candidate.startsWith("/") || candidate.startsWith("//")) return null;
  if (candidate.includes("\\") || /[\u0000-\u001f\u007f]/.test(candidate)) return null;

  try {
    const parsed = new URL(candidate, "https://kasrt.local");
    if (parsed.origin !== "https://kasrt.local") return null;
    if (parsed.pathname !== DASHBOARD_PATH && !parsed.pathname.startsWith(`${DASHBOARD_PATH}/`)) {
      return null;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

/** Tentukan tujuan setelah login berhasil: callback internal valid atau rute peran. */
export function resolvePostLoginPath(
  roles: readonly RoleCode[],
  callbackUrl?: unknown,
): string {
  return sanitizeCallbackUrl(callbackUrl) ?? getRoleDashboardPath(roles);
}

export function getLogoutOptions(): { callbackUrl: string } {
  return { callbackUrl: LOGIN_PATH };
}

export type DashboardAccessResult =
  | { ok: true; session: Session }
  | { ok: false; redirect: string };

/**
 * Pemeriksaan akses halaman yang dipakai layout dashboard di server.
 * Sesi tanpa pengguna atau tanpa peran yang dikenal tidak diberi akses.
 */
export function getDashboardAccess(session: Session | null): DashboardAccessResult {
  if (!session?.user?.id) {
    return { ok: false, redirect: LOGIN_PATH };
  }

  if (!hasAnyRole(session.user.roles ?? [], ROLE_CODES)) {
    return {
      ok: false,
      redirect: `${LOGIN_PATH}?error=tanpa_akses`,
    };
  }

  return { ok: true, session };
}
