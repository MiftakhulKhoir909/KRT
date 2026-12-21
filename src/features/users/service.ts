import { eq } from "drizzle-orm";

import { getDb } from "@/db";
import { users, type NewUser, type User } from "@/db/schema";
import { hashPassword } from "@/features/auth/password";
import { createUserSchema } from "@/features/auth/schemas";

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  insert(values: NewUser): Promise<User>;
}

export const userRepository: UserRepository = {
  async findByEmail(email) {
    const [user] = await getDb()
      .select()
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()))
      .limit(1);

    return user ?? null;
  },

  async insert(values) {
    const [created] = await getDb().insert(users).values(values).returning();

    if (!created) {
      throw new Error("Pengguna gagal dibuat.");
    }

    return created;
  },
};

export type CreateUserResult =
  | { ok: true; user: User }
  | { ok: false; pesan: string; fieldErrors: Record<string, string[]> };

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

/**
 * Membuat akun pengguna. Tidak menetapkan peran dan tidak dipanggil otomatis
 * dari antarmuka: penetapan peran dan pembuatan akun pertama tetap memerlukan
 * keputusan/ kredensial dari pengelola.
 */
export async function createUser(
  input: unknown,
  repository: UserRepository = userRepository,
  hash: (password: string) => Promise<string> = hashPassword,
): Promise<CreateUserResult> {
  const parsed = createUserSchema.safeParse(input);

  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};

    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "form");
      fieldErrors[field] = [...(fieldErrors[field] ?? []), issue.message];
    }

    return {
      ok: false,
      pesan: "Periksa kembali data pengguna.",
      fieldErrors,
    };
  }

  const { nama, email, password } = parsed.data;

  if (await repository.findByEmail(email)) {
    return {
      ok: false,
      pesan: "Email sudah terdaftar.",
      fieldErrors: { email: ["Email sudah terdaftar."] },
    };
  }

  const passwordHash = await hash(password);

  try {
    const user = await repository.insert({
      nama,
      email,
      passwordHash,
      isActive: true,
    });

    return { ok: true, user };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        pesan: "Email sudah terdaftar.",
        fieldErrors: { email: ["Email sudah terdaftar."] },
      };
    }

    throw error;
  }
}

export async function findUserByEmail(
  email: string,
  repository: UserRepository = userRepository,
): Promise<User | null> {
  return repository.findByEmail(email.trim().toLowerCase());
}
