import { and, eq } from "drizzle-orm";

import { getDb } from "@/db";
import { roles, userRoles, users, type User } from "@/db/schema";
import { findUserByEmail } from "@/features/users/service";

import { verifyPassword } from "./password";
import { roleCodeSchema, type RoleCode } from "./roles";
import { loginSchema } from "./schemas";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthDependencies {
  findUserByEmail: (email: string) => Promise<User | null>;
  verifyPassword: (
    password: string,
    passwordHash: string,
  ) => Promise<boolean>;
  getUserRoles: (userId: string) => Promise<RoleCode[]>;
}

/**
 * Peran selalu dibaca dari database, bukan dipercaya dari token/klien.
 * Akun nonaktif tidak memperoleh peran sehingga sesi lamanya langsung tidak
 * memiliki akses pada pemeriksaan server berikutnya.
 */
export async function getUserRoles(userId: string): Promise<RoleCode[]> {
  const rows = await getDb()
    .select({ kode: roles.kode })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .innerJoin(users, eq(userRoles.userId, users.id))
    .where(and(eq(userRoles.userId, userId), eq(users.isActive, true)));

  return rows.flatMap((row) => {
    const parsed = roleCodeSchema.safeParse(row.kode);
    return parsed.success ? [parsed.data] : [];
  });
}

/**
 * Nama dan email terbaru pengguna aktif untuk sesi berjalan. Dipisahkan dari
 * token agar perubahan profil langsung terlihat tanpa perlu login ulang.
 */
export async function getActiveUserIdentity(
  userId: string,
): Promise<{ name: string; email: string } | null> {
  const [row] = await getDb()
    .select({ nama: users.nama, email: users.email })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.isActive, true)))
    .limit(1);

  return row ? { name: row.nama, email: row.email } : null;
}

export const authDependencies: AuthDependencies = {
  findUserByEmail,
  verifyPassword,
  getUserRoles,
};

/**
 * Memeriksa kredensial login. Mengembalikan null untuk semua kegagalan agar
 * tidak membedakan antara email tidak ditemukan, akun nonaktif, dan sandi salah.
 */
export async function authenticateCredentials(
  input: unknown,
  deps: AuthDependencies = authDependencies,
): Promise<AuthenticatedUser | null> {
  if (typeof input !== "object" || input === null) {
    return null;
  }

  const candidate = input as Record<string, unknown>;
  const parsed = loginSchema.safeParse({
    email: candidate.email,
    password: candidate.password,
  });

  if (!parsed.success) {
    return null;
  }

  const user = await deps.findUserByEmail(parsed.data.email);

  if (!user || !user.isActive) {
    return null;
  }

  const valid = await deps.verifyPassword(
    parsed.data.password,
    user.passwordHash,
  );

  if (!valid) {
    return null;
  }

  return { id: user.id, email: user.email, name: user.nama };
}
