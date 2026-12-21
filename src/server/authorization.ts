import "server-only";

import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";

import { authOptions } from "@/features/auth/options";
import { hasPermission, type Permission, type RoleCode } from "@/features/auth/roles";

export interface AuthorizedActor {
  userId: string;
  roles: RoleCode[];
}

export interface ServerRequestActor extends AuthorizedActor {
  name: string;
}

export type ServerAuthorizationResult =
  | { ok: true; actor: ServerRequestActor }
  | { ok: false; status: 401 | 403 };

/** Resolve actor from signed session and enforce permission on the server. */
export async function requireServerPermission(
  permission: Permission,
): Promise<AuthorizedActor> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const roles = session.user.roles ?? [];
  if (!hasPermission(roles, permission)) {
    redirect("/dashboard?error=akses");
  }

  return { userId: session.user.id, roles };
}

/**
 * Versi non-redirect untuk route handler/API: mengembalikan status HTTP
 * 401/403 tanpa membocorkan detail internal.
 */
export async function authorizeServerRequest(
  permission: Permission,
): Promise<ServerAuthorizationResult> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return { ok: false, status: 401 };

  const roles = session.user.roles ?? [];
  if (!hasPermission(roles, permission)) {
    return { ok: false, status: 403 };
  }

  return {
    ok: true,
    actor: {
      userId: session.user.id,
      roles,
      name: session.user.name?.trim() || "Pengguna",
    },
  };
}
