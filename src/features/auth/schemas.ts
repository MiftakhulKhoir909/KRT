import { z } from "zod";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email wajib diisi.")
    .email("Email tidak valid.")
    .max(255, "Email terlalu panjang.")
    .transform((value) => value.toLowerCase()),
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const createUserSchema = z.object({
  nama: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(120, "Nama maksimal 120 karakter."),
  email: z
    .string()
    .trim()
    .min(1, "Email wajib diisi.")
    .email("Email tidak valid.")
    .max(255, "Email terlalu panjang.")
    .transform((value) => value.toLowerCase()),
  password: z
    .string()
    .min(12, "Kata sandi minimal 12 karakter.")
    .max(128, "Kata sandi maksimal 128 karakter."),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
