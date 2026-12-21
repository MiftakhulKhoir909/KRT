export type UserRoleChangeDecision =
  | { ok: true }
  | { ok: false; code: "role_sendiri" | "super_admin_terakhir" };

/**
 * Aturan perubahan peran: aktor tidak boleh mengubah perannya sendiri dan
 * Super Admin aktif terakhir tidak boleh kehilangan peran SUPER_ADMIN.
 */
export function evaluateUserRoleChange(input: {
  actorId: string;
  targetId: string;
  targetIsActive: boolean;
  currentRoles: readonly string[];
  nextRoles: readonly string[];
  otherActiveSuperAdmins: number;
}): UserRoleChangeDecision {
  if (input.actorId === input.targetId) {
    return { ok: false, code: "role_sendiri" };
  }

  const removingSuperAdmin =
    input.currentRoles.includes("SUPER_ADMIN") &&
    !input.nextRoles.includes("SUPER_ADMIN");

  if (
    input.targetIsActive &&
    removingSuperAdmin &&
    input.otherActiveSuperAdmins === 0
  ) {
    return { ok: false, code: "super_admin_terakhir" };
  }

  return { ok: true };
}

export type UserActivationDecision =
  | { ok: true }
  | { ok: false; code: "nonaktifkan_sendiri" | "super_admin_terakhir" };

/**
 * Aturan aktivasi akun: aktor tidak boleh menonaktifkan akunnya sendiri dan
 * Super Admin aktif terakhir tidak boleh dinonaktifkan.
 */
export function evaluateUserActivationChange(input: {
  actorId: string;
  targetId: string;
  targetIsActive: boolean;
  targetHasSuperAdmin: boolean;
  nextIsActive: boolean;
  otherActiveSuperAdmins: number;
}): UserActivationDecision {
  if (input.actorId === input.targetId && !input.nextIsActive) {
    return { ok: false, code: "nonaktifkan_sendiri" };
  }

  if (input.targetIsActive === input.nextIsActive) {
    return { ok: true };
  }

  if (
    !input.nextIsActive &&
    input.targetHasSuperAdmin &&
    input.otherActiveSuperAdmins === 0
  ) {
    return { ok: false, code: "super_admin_terakhir" };
  }

  return { ok: true };
}
