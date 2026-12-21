"use server";

import { and, count, eq, inArray, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb, type Database } from "@/db";
import { roles, userRoles, users } from "@/db/schema";
import { hashPassword } from "@/features/auth/password";
import { writeAuditLog } from "@/features/audit/service";
import { requireServerPermission } from "@/server/authorization";

import {
  evaluateUserActivationChange,
  evaluateUserRoleChange,
} from "./policy";
import {
  parseCreateManagedUserForm,
  parseResetUserPasswordForm,
  parseSetUserActiveForm,
  parseUpdateUserProfileForm,
  parseUpdateUserRolesForm,
} from "./schemas";

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function redirectWith(
  path: string,
  key: "sukses" | "error",
  value: string,
): never {
  const query = new URLSearchParams({ [key]: value });
  redirect(`${path}?${query.toString()}`);
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

function validId(id: string): boolean {
  return UUID_PATTERN.test(id);
}

function sameRoles(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((role, index) => role === right[index]);
}

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

async function countOtherActiveSuperAdmins(
  tx: Transaction,
  excludedUserId: string,
): Promise<number> {
  const [row] = await tx
    .select({ total: count() })
    .from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id))
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(
      and(
        eq(users.isActive, true),
        eq(roles.kode, "SUPER_ADMIN"),
        ne(users.id, excludedUserId),
      ),
    );

  return row?.total ?? 0;
}

export async function createUserAccount(formData: FormData) {
  const actor = await requireServerPermission("users:manage");
  const parsed = parseCreateManagedUserForm(formData);
  if (!parsed.success) {
    redirectWith("/dashboard/pengguna/tambah", "error", "validasi");
  }

  const { nama, email, password, roles: roleCodes } = parsed.data;

  const existing = await getDb()
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existing.length > 0) {
    redirectWith("/dashboard/pengguna/tambah", "error", "email_duplikat");
  }

  const passwordHash = await hashPassword(password);

  try {
    await getDb().transaction(async (tx) => {
      const [created] = await tx
        .insert(users)
        .values({ nama, email, passwordHash, isActive: true })
        .returning({ id: users.id });
      if (!created) throw new Error("Pengguna gagal dibuat.");

      const roleRows = await tx
        .select({ id: roles.id, kode: roles.kode })
        .from(roles)
        .where(inArray(roles.kode, roleCodes));

      const selectedRoleIds = roleRows.map((role) => role.id);
      if (selectedRoleIds.length !== roleCodes.length) {
        throw new Error("Peran yang dipilih tidak valid.");
      }

      await tx.insert(userRoles).values(
        selectedRoleIds.map((roleId) => ({
          userId: created.id,
          roleId,
        })),
      );

      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "user.created",
        entityType: "user",
        entityId: created.id,
        metadata: { roles: roleCodes },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      redirectWith("/dashboard/pengguna/tambah", "error", "email_duplikat");
    }
    throw error;
  }

  revalidatePath("/dashboard/pengguna");
  redirectWith("/dashboard/pengguna", "sukses", "pengguna_dibuat");
}

export async function updateUserProfile(id: string, formData: FormData) {
  const actor = await requireServerPermission("users:manage");
  if (!validId(id)) redirectWith("/dashboard/pengguna", "error", "tidak_ditemukan");

  const parsed = parseUpdateUserProfileForm(formData);
  if (!parsed.success) {
    redirectWith(`/dashboard/pengguna/${id}`, "error", "validasi");
  }

  const { nama, email } = parsed.data;

  try {
    await getDb().transaction(async (tx) => {
      const [target] = await tx
        .select({ id: users.id, nama: users.nama, email: users.email })
        .from(users)
        .where(eq(users.id, id))
        .for("update")
        .limit(1);
      if (!target) {
        redirectWith("/dashboard/pengguna", "error", "tidak_ditemukan");
      }

      const [conflict] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, email), ne(users.id, id)))
        .limit(1);
      if (conflict) {
        redirectWith(`/dashboard/pengguna/${id}`, "error", "email_duplikat");
      }

      if (target.nama === nama && target.email === email) {
        return;
      }

      await tx
        .update(users)
        .set({ nama, email, updatedAt: new Date() })
        .where(eq(users.id, id));

      const changes: Record<string, { dari: string; menjadi: string }> = {};
      if (target.nama !== nama) {
        changes.nama = { dari: target.nama, menjadi: nama };
      }
      if (target.email !== email) {
        changes.email = { dari: target.email, menjadi: email };
      }

      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "user.profile_updated",
        entityType: "user",
        entityId: id,
        metadata: { perubahan: changes },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      redirectWith(`/dashboard/pengguna/${id}`, "error", "email_duplikat");
    }
    throw error;
  }

  revalidatePath("/dashboard/pengguna");
  revalidatePath(`/dashboard/pengguna/${id}`);
  redirectWith(`/dashboard/pengguna/${id}`, "sukses", "pengguna_diperbarui");
}

export async function updateUserRoles(id: string, formData: FormData) {
  const actor = await requireServerPermission("users:manage");
  if (!validId(id)) redirectWith("/dashboard/pengguna", "error", "tidak_ditemukan");

  const parsed = parseUpdateUserRolesForm(formData);
  if (!parsed.success) {
    redirectWith(`/dashboard/pengguna/${id}`, "error", "validasi");
  }

  const nextRoles = parsed.data.roles;

  await getDb().transaction(async (tx) => {
    const [target] = await tx
      .select({ id: users.id, isActive: users.isActive })
      .from(users)
      .where(eq(users.id, id))
      .for("update")
      .limit(1);
    if (!target) {
      redirectWith("/dashboard/pengguna", "error", "tidak_ditemukan");
    }

    const currentRows = await tx
      .select({ kode: roles.kode })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, id));
    const currentRoles = currentRows.map((row) => row.kode).sort();

    const removingSuperAdmin =
      target.isActive &&
      currentRoles.includes("SUPER_ADMIN") &&
      !nextRoles.includes("SUPER_ADMIN");
    const others = removingSuperAdmin
      ? await countOtherActiveSuperAdmins(tx, id)
      : 0;
    const decision = evaluateUserRoleChange({
      actorId: actor.userId,
      targetId: id,
      targetIsActive: target.isActive,
      currentRoles,
      nextRoles,
      otherActiveSuperAdmins: others,
    });
    if (!decision.ok) {
      redirectWith(`/dashboard/pengguna/${id}`, "error", decision.code);
    }

    if (sameRoles(currentRoles, nextRoles)) {
      return;
    }

    const allRoles = await tx.select({ id: roles.id, kode: roles.kode }).from(roles);
    const selectedRoleIds = allRoles
      .filter((role) => nextRoles.includes(role.kode as (typeof nextRoles)[number]))
      .map((role) => role.id);
    if (selectedRoleIds.length !== nextRoles.length) {
      redirectWith(`/dashboard/pengguna/${id}`, "error", "validasi");
    }

    await tx.delete(userRoles).where(eq(userRoles.userId, id));
    await tx.insert(userRoles).values(
      selectedRoleIds.map((roleId) => ({ userId: id, roleId })),
    );

    await writeAuditLog(tx, {
      actorId: actor.userId,
      action: "user.roles_changed",
      entityType: "user",
      entityId: id,
      metadata: { dari: currentRoles, menjadi: nextRoles },
    });
  });

  revalidatePath("/dashboard/pengguna");
  revalidatePath(`/dashboard/pengguna/${id}`);
  redirectWith(`/dashboard/pengguna/${id}`, "sukses", "role_diperbarui");
}

export async function setUserActive(id: string, formData: FormData) {
  const actor = await requireServerPermission("users:manage");
  if (!validId(id)) redirectWith("/dashboard/pengguna", "error", "tidak_ditemukan");

  const parsed = parseSetUserActiveForm(formData);
  if (!parsed.success) {
    redirectWith(`/dashboard/pengguna/${id}`, "error", "validasi");
  }

  const nextActive = parsed.data.isActive;

  await getDb().transaction(async (tx) => {
    const [target] = await tx
      .select({ id: users.id, isActive: users.isActive })
      .from(users)
      .where(eq(users.id, id))
      .for("update")
      .limit(1);
    if (!target) {
      redirectWith("/dashboard/pengguna", "error", "tidak_ditemukan");
    }

    if (target.isActive === nextActive) {
      return;
    }

    let targetHasSuperAdmin = false;
    if (!nextActive && target.isActive) {
      const [superAdmin] = await tx
        .select({ total: count() })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .where(and(eq(userRoles.userId, id), eq(roles.kode, "SUPER_ADMIN")));
      targetHasSuperAdmin = (superAdmin?.total ?? 0) > 0;
    }
    const others =
      !nextActive && targetHasSuperAdmin
        ? await countOtherActiveSuperAdmins(tx, id)
        : 0;
    const decision = evaluateUserActivationChange({
      actorId: actor.userId,
      targetId: id,
      targetIsActive: target.isActive,
      targetHasSuperAdmin,
      nextIsActive: nextActive,
      otherActiveSuperAdmins: others,
    });
    if (!decision.ok) {
      redirectWith(`/dashboard/pengguna/${id}`, "error", decision.code);
    }

    await tx
      .update(users)
      .set({ isActive: nextActive, updatedAt: new Date() })
      .where(eq(users.id, id));

    await writeAuditLog(tx, {
      actorId: actor.userId,
      action: nextActive ? "user.activated" : "user.deactivated",
      entityType: "user",
      entityId: id,
      metadata: { isActive: nextActive },
    });
  });

  revalidatePath("/dashboard/pengguna");
  revalidatePath(`/dashboard/pengguna/${id}`);
  redirectWith(
    `/dashboard/pengguna/${id}`,
    "sukses",
    nextActive ? "pengguna_diaktifkan" : "pengguna_dinonaktifkan",
  );
}

export async function resetUserPassword(id: string, formData: FormData) {
  const actor = await requireServerPermission("users:manage");
  if (!validId(id)) redirectWith("/dashboard/pengguna", "error", "tidak_ditemukan");

  const parsed = parseResetUserPasswordForm(formData);
  if (!parsed.success) {
    redirectWith(`/dashboard/pengguna/${id}`, "error", "validasi");
  }

  const passwordHash = await hashPassword(parsed.data.password);

  await getDb().transaction(async (tx) => {
    const [target] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, id))
      .for("update")
      .limit(1);
    if (!target) {
      redirectWith("/dashboard/pengguna", "error", "tidak_ditemukan");
    }

    await tx
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, id));

    await writeAuditLog(tx, {
      actorId: actor.userId,
      action: "user.password_reset",
      entityType: "user",
      entityId: id,
      metadata: {},
    });
  });

  revalidatePath(`/dashboard/pengguna/${id}`);
  redirectWith(`/dashboard/pengguna/${id}`, "sukses", "sandi_direset");
}
