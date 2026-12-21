"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { users } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/features/auth/password";
import { writeAuditLog } from "@/features/audit/service";
import { requireServerPermission } from "@/server/authorization";

import {
  parseChangeOwnPasswordForm,
  parseUpdateOwnProfileForm,
} from "./schemas";

const PROFILE_PATH = "/dashboard/pengaturan";

function redirectWith(
  key: "sukses" | "error",
  value: string,
): never {
  const query = new URLSearchParams({ [key]: value });
  redirect(`${PROFILE_PATH}?${query.toString()}`);
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

/**
 * Memperbarui nama/email milik pengguna yang sedang login. Target selalu
 * diambil dari sesi; form tidak pernah menentukan user id, peran, atau status.
 */
export async function updateOwnProfile(formData: FormData): Promise<void> {
  const actor = await requireServerPermission("dashboard:view");
  const parsed = parseUpdateOwnProfileForm(formData);
  if (!parsed.success) redirectWith("error", "validasi");

  const { nama, email, currentPassword } = parsed.data;

  try {
    await getDb().transaction(async (tx) => {
      const [target] = await tx
        .select({
          id: users.id,
          nama: users.nama,
          email: users.email,
          passwordHash: users.passwordHash,
        })
        .from(users)
        .where(eq(users.id, actor.userId))
        .for("update")
        .limit(1);
      if (!target) redirectWith("error", "tidak_ditemukan");

      const emailChanged = target.email !== email;

      if (emailChanged) {
        if (currentPassword.length === 0) {
          redirectWith("error", "sandi_saat_ini_wajib");
        }
        const validPassword = await verifyPassword(
          currentPassword,
          target.passwordHash,
        );
        if (!validPassword) redirectWith("error", "sandi_salah");

        const [conflict] = await tx
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.email, email), ne(users.id, actor.userId)))
          .limit(1);
        if (conflict) redirectWith("error", "email_duplikat");
      }

      if (target.nama === nama && !emailChanged) return;

      await tx
        .update(users)
        .set({ nama, email, updatedAt: new Date() })
        .where(eq(users.id, actor.userId));

      const changes: Record<string, { dari: string; menjadi: string }> = {};
      if (target.nama !== nama) {
        changes.nama = { dari: target.nama, menjadi: nama };
      }
      if (emailChanged) {
        changes.email = { dari: target.email, menjadi: email };
      }

      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "user.profile_updated",
        entityType: "user",
        entityId: actor.userId,
        metadata: { oleh: "pemilik", perubahan: changes },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) redirectWith("error", "email_duplikat");
    throw error;
  }

  revalidatePath("/dashboard", "layout");
  revalidatePath(PROFILE_PATH);
  redirectWith("sukses", "profil_diperbarui");
}

/**
 * Mengganti kata sandi milik pengguna yang sedang login setelah memverifikasi
 * kata sandi saat ini. Hash dan kata sandi tidak pernah masuk audit log.
 */
export async function changeOwnPassword(formData: FormData): Promise<void> {
  const actor = await requireServerPermission("dashboard:view");
  const parsed = parseChangeOwnPasswordForm(formData);
  if (!parsed.success) redirectWith("error", "validasi");

  const { currentPassword, password } = parsed.data;

  await getDb().transaction(async (tx) => {
    const [target] = await tx
      .select({ id: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, actor.userId))
      .for("update")
      .limit(1);
    if (!target) redirectWith("error", "tidak_ditemukan");

    const validCurrent = await verifyPassword(
      currentPassword,
      target.passwordHash,
    );
    if (!validCurrent) redirectWith("error", "sandi_salah");

    const sameAsCurrent = await verifyPassword(password, target.passwordHash);
    if (sameAsCurrent) redirectWith("error", "sandi_baru_sama");

    const passwordHash = await hashPassword(password);
    await tx
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, actor.userId));

    await writeAuditLog(tx, {
      actorId: actor.userId,
      action: "user.password_changed",
      entityType: "user",
      entityId: actor.userId,
      metadata: { oleh: "pemilik" },
    });
  });

  revalidatePath(PROFILE_PATH);
  redirectWith("sukses", "sandi_diperbarui");
}
