import { describe, expect, it, vi } from "vitest";

import { hasPermission } from "@/features/auth/roles";
import { getDashboardAccess } from "@/features/auth/session";
import { authenticateCredentials } from "@/features/auth/service";
import {
  createManagedUserSchema,
  parseCreateManagedUserForm,
  resetUserPasswordSchema,
} from "@/features/users/schemas";
import {
  evaluateUserActivationChange,
  evaluateUserRoleChange,
} from "@/features/users/policy";

const ACTOR_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";

describe("otorisasi pengguna Stage 3", () => {
  it("hanya Super Admin yang memiliki izin mengelola pengguna", () => {
    expect(hasPermission(["SUPER_ADMIN"], "users:manage")).toBe(true);
    expect(hasPermission(["KETUA_RT"], "users:manage")).toBe(false);
    expect(hasPermission(["BENDAHARA"], "users:manage")).toBe(false);
    expect(hasPermission(["PETUGAS_PUNGUTAN"], "users:manage")).toBe(false);
    expect(hasPermission([], "users:manage")).toBe(false);
  });

  it("memisahkan izin pencatatan pembayaran dan pemeriksaan pengajuan", () => {
    expect(hasPermission(["PETUGAS_PUNGUTAN"], "payments:record")).toBe(true);
    expect(hasPermission(["SUPER_ADMIN"], "payments:record")).toBe(true);
    expect(hasPermission(["KETUA_RT"], "payments:record")).toBe(false);
    expect(hasPermission(["BENDAHARA"], "payments:record")).toBe(false);

    expect(hasPermission(["KETUA_RT"], "submissions:review")).toBe(true);
    expect(hasPermission(["BENDAHARA"], "submissions:review")).toBe(true);
    expect(hasPermission(["SUPER_ADMIN"], "submissions:review")).toBe(true);
    expect(hasPermission(["PETUGAS_PUNGUTAN"], "submissions:review")).toBe(
      false,
    );
  });

  it("menolak akun nonaktif saat login walau kata sandinya benar", async () => {
    const verifyPassword = vi.fn().mockResolvedValue(true);
    const result = await authenticateCredentials(
      { email: "nonaktif@kasrt.test", password: "kata-sandi-minimal12" },
      {
        findUserByEmail: vi.fn().mockResolvedValue({
          id: ACTOR_ID,
          nama: "Akun Nonaktif",
          email: "nonaktif@kasrt.test",
          passwordHash: "hash-tidak-penting",
          isActive: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
        verifyPassword,
        getUserRoles: vi.fn().mockResolvedValue(["SUPER_ADMIN"]),
      },
    );

    expect(result).toBeNull();
    expect(verifyPassword).not.toHaveBeenCalled();
  });

  it("menolak sesi tanpa peran (termasuk akun yang baru dinonaktifkan) dari dashboard", () => {
    expect(
      getDashboardAccess({
        user: {
          id: ACTOR_ID,
          name: "Sesi Lama",
          email: "lama@kasrt.test",
          roles: [],
        },
        expires: "2026-12-31",
      }),
    ).toEqual({ ok: false, redirect: "/login?error=tanpa_akses" });
  });
});

describe("kebijakan manajemen pengguna", () => {
  it("melarang aktor mengubah peran akunnya sendiri", () => {
    expect(
      evaluateUserRoleChange({
        actorId: ACTOR_ID,
        targetId: ACTOR_ID,
        targetIsActive: true,
        currentRoles: ["SUPER_ADMIN"],
        nextRoles: ["SUPER_ADMIN", "KETUA_RT"],
        otherActiveSuperAdmins: 3,
      }),
    ).toEqual({ ok: false, code: "role_sendiri" });
  });

  it("melarang Super Admin aktif terakhir kehilangan peran SUPER_ADMIN", () => {
    expect(
      evaluateUserRoleChange({
        actorId: OTHER_ID,
        targetId: ACTOR_ID,
        targetIsActive: true,
        currentRoles: ["SUPER_ADMIN"],
        nextRoles: ["KETUA_RT"],
        otherActiveSuperAdmins: 0,
      }),
    ).toEqual({ ok: false, code: "super_admin_terakhir" });
  });

  it("mengizinkan perubahan peran bila masih ada Super Admin aktif lain", () => {
    expect(
      evaluateUserRoleChange({
        actorId: OTHER_ID,
        targetId: ACTOR_ID,
        targetIsActive: true,
        currentRoles: ["SUPER_ADMIN"],
        nextRoles: ["BENDAHARA"],
        otherActiveSuperAdmins: 1,
      }),
    ).toEqual({ ok: true });
  });

  it("melarang aktor menonaktifkan akunnya sendiri", () => {
    expect(
      evaluateUserActivationChange({
        actorId: ACTOR_ID,
        targetId: ACTOR_ID,
        targetIsActive: true,
        targetHasSuperAdmin: true,
        nextIsActive: false,
        otherActiveSuperAdmins: 2,
      }),
    ).toEqual({ ok: false, code: "nonaktifkan_sendiri" });
  });

  it("melarang penonaktifan Super Admin aktif terakhir dan mengizinkan bila ada pengganti", () => {
    expect(
      evaluateUserActivationChange({
        actorId: OTHER_ID,
        targetId: ACTOR_ID,
        targetIsActive: true,
        targetHasSuperAdmin: true,
        nextIsActive: false,
        otherActiveSuperAdmins: 0,
      }),
    ).toEqual({ ok: false, code: "super_admin_terakhir" });

    expect(
      evaluateUserActivationChange({
        actorId: OTHER_ID,
        targetId: ACTOR_ID,
        targetIsActive: true,
        targetHasSuperAdmin: true,
        nextIsActive: false,
        otherActiveSuperAdmins: 1,
      }),
    ).toEqual({ ok: true });
  });

  it("mengizinkan aktivasi akun nonaktif dan perubahan tanpa efek", () => {
    expect(
      evaluateUserActivationChange({
        actorId: ACTOR_ID,
        targetId: OTHER_ID,
        targetIsActive: false,
        targetHasSuperAdmin: false,
        nextIsActive: true,
        otherActiveSuperAdmins: 0,
      }),
    ).toEqual({ ok: true });

    expect(
      evaluateUserActivationChange({
        actorId: ACTOR_ID,
        targetId: OTHER_ID,
        targetIsActive: true,
        targetHasSuperAdmin: false,
        nextIsActive: true,
        otherActiveSuperAdmins: 0,
      }),
    ).toEqual({ ok: true });
  });
});

describe("validasi formulir manajemen pengguna", () => {
  it("menormalkan email, mengurutkan peran unik, dan menolak konfirmasi sandi berbeda", () => {
    const valid = createManagedUserSchema.safeParse({
      nama: "Petugas Baru",
      email: "Petugas@KasRT.Test",
      password: "kata-sandi-minimal12",
      passwordConfirm: "kata-sandi-minimal12",
      roles: ["PETUGAS_PUNGUTAN", "KETUA_RT", "PETUGAS_PUNGUTAN"],
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.email).toBe("petugas@kasrt.test");
      expect(valid.data.roles).toEqual(["KETUA_RT", "PETUGAS_PUNGUTAN"]);
    }

    const mismatch = createManagedUserSchema.safeParse({
      nama: "Petugas Baru",
      email: "petugas@kasrt.test",
      password: "kata-sandi-minimal12",
      passwordConfirm: "kata-sandi-berbeda-12",
      roles: ["PETUGAS_PUNGUTAN"],
    });
    expect(mismatch.success).toBe(false);

    const shortPassword = resetUserPasswordSchema.safeParse({
      password: "pendek",
      passwordConfirm: "pendek",
    });
    expect(shortPassword.success).toBe(false);
  });

  it("mewajibkan minimal satu peran yang dikenal pada form pembuatan akun", () => {
    const form = new FormData();
    form.set("nama", "Pengguna Uji");
    form.set("email", "uji@kasrt.test");
    form.set("password", "kata-sandi-minimal12");
    form.set("passwordConfirm", "kata-sandi-minimal12");
    expect(parseCreateManagedUserForm(form).success).toBe(false);

    form.append("roles", "PERAN_ASING");
    expect(parseCreateManagedUserForm(form).success).toBe(false);
  });
});
