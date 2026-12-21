import { z } from "zod";

import { roleCodeSchema } from "@/features/auth/roles";

const namaSchema = z
  .string()
  .trim()
  .min(2, "Nama minimal 2 karakter.")
  .max(120, "Nama maksimal 120 karakter.");

const emailSchema = z
  .string()
  .trim()
  .min(1, "Email wajib diisi.")
  .email("Email tidak valid.")
  .max(255, "Email terlalu panjang.")
  .transform((value) => value.toLowerCase());

const passwordSchema = z
  .string()
  .min(12, "Kata sandi minimal 12 karakter.")
  .max(128, "Kata sandi maksimal 128 karakter.");

const rolesSchema = z
  .array(roleCodeSchema)
  .min(1, "Pilih minimal satu peran.")
  .transform((values) => [...new Set(values)].sort());

export const createManagedUserSchema = z
  .object({
    nama: namaSchema,
    email: emailSchema,
    password: passwordSchema,
    passwordConfirm: z.string(),
    roles: rolesSchema,
  })
  .refine((value) => value.password === value.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "Konfirmasi kata sandi tidak sama.",
  });

export const updateUserProfileSchema = z.object({
  nama: namaSchema,
  email: emailSchema,
});

export const updateUserRolesSchema = z.object({
  roles: rolesSchema,
});

export const resetUserPasswordSchema = z
  .object({
    password: passwordSchema,
    passwordConfirm: z.string(),
  })
  .refine((value) => value.password === value.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "Konfirmasi kata sandi tidak sama.",
  });

export const setUserActiveSchema = z.object({
  isActive: z.enum(["true", "false"]).transform((value) => value === "true"),
});

export const updateOwnProfileSchema = z.object({
  nama: namaSchema,
  email: emailSchema,
  currentPassword: z.string().max(128, "Kata sandi maksimal 128 karakter.").optional().default(""),
});

export const changeOwnPasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Kata sandi saat ini wajib diisi.")
      .max(128, "Kata sandi maksimal 128 karakter."),
    password: passwordSchema,
    passwordConfirm: z.string(),
  })
  .refine((value) => value.password === value.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "Konfirmasi kata sandi tidak sama.",
  });

export function parseCreateManagedUserForm(data: FormData) {
  return createManagedUserSchema.safeParse({
    nama: data.get("nama"),
    email: data.get("email"),
    password: data.get("password"),
    passwordConfirm: data.get("passwordConfirm"),
    roles: data.getAll("roles"),
  });
}

export function parseUpdateUserProfileForm(data: FormData) {
  return updateUserProfileSchema.safeParse({
    nama: data.get("nama"),
    email: data.get("email"),
  });
}

export function parseUpdateUserRolesForm(data: FormData) {
  return updateUserRolesSchema.safeParse({
    roles: data.getAll("roles"),
  });
}

export function parseResetUserPasswordForm(data: FormData) {
  return resetUserPasswordSchema.safeParse({
    password: data.get("password"),
    passwordConfirm: data.get("passwordConfirm"),
  });
}

export function parseSetUserActiveForm(data: FormData) {
  return setUserActiveSchema.safeParse({
    isActive: data.get("isActive"),
  });
}

export function parseUpdateOwnProfileForm(data: FormData) {
  return updateOwnProfileSchema.safeParse({
    nama: data.get("nama"),
    email: data.get("email"),
    currentPassword: data.get("currentPassword") ?? "",
  });
}

export function parseChangeOwnPasswordForm(data: FormData) {
  return changeOwnPasswordSchema.safeParse({
    currentPassword: data.get("currentPassword"),
    password: data.get("password"),
    passwordConfirm: data.get("passwordConfirm"),
  });
}
