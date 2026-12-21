import bcrypt from "bcryptjs";

const SALT_ROUNDS = 12;

/**
 * Hash kata sandi memakai bcrypt dengan salt acak per pengguna.
 * Fungsi ini hanya boleh dipanggil di server.
 */
export async function hashPassword(password: string): Promise<string> {
  if (password.length === 0) {
    throw new Error("Kata sandi tidak boleh kosong.");
  }

  return bcrypt.hash(password, SALT_ROUNDS);
}

/** Verifikasi kata sandi terhadap hash bcrypt yang tersimpan. */
export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  if (password.length === 0 || passwordHash.length === 0) {
    return false;
  }

  return bcrypt.compare(password, passwordHash);
}
