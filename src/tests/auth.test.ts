import { describe, expect, it, vi } from "vitest";

import { hashPassword, verifyPassword } from "@/features/auth/password";
import {
  hasPermission,
  hasRole,
  requirePermission,
} from "@/features/auth/roles";
import {
  getDashboardAccess,
  getLogoutOptions,
  getRoleDashboardPath,
  resolvePostLoginPath,
  sanitizeCallbackUrl,
} from "@/features/auth/session";
import { authenticateCredentials } from "@/features/auth/service";
import { createUser } from "@/features/users/service";

describe("password dan sesi authentication", () => {
  it("membuat hash yang tidak sama dengan kata sandi asli", async () => {
    const hash = await hashPassword("kata-sandi-minimal12");

    expect(hash).not.toBe("kata-sandi-minimal12");
    expect(await verifyPassword("kata-sandi-minimal12", hash)).toBe(true);
    expect(await verifyPassword("kata-sandi-salah", hash)).toBe(false);
  }, 30_000);

  it("menerima kredensial valid dan menolak kredensial invalid", async () => {
    const hash = await hashPassword("kata-sandi-minimal12");
    const findUserByEmail = vi.fn().mockResolvedValue({
      id: "11111111-1111-4111-8111-111111111111",
      nama: "Penguji KasRT",
      email: "penguji@kasrt.test",
      passwordHash: hash,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await authenticateCredentials(
      { email: "PENGUJI@KASRT.TEST", password: "kata-sandi-minimal12" },
      {
        findUserByEmail,
        verifyPassword,
        getUserRoles: vi.fn().mockResolvedValue(["KETUA_RT"]),
      },
    );

    expect(result).toEqual({
      id: "11111111-1111-4111-8111-111111111111",
      email: "penguji@kasrt.test",
      name: "Penguji KasRT",
    });

    const invalid = await authenticateCredentials(
      { email: "penguji@kasrt.test", password: "salah" },
      {
        findUserByEmail,
        verifyPassword,
        getUserRoles: vi.fn().mockResolvedValue(["KETUA_RT"]),
      },
    );
    expect(invalid).toBeNull();
  }, 30_000);

  it("opsi logout mengarahkan kembali ke halaman login", () => {
    expect(getLogoutOptions()).toEqual({ callbackUrl: "/login" });
  });

  it("mengarahkan setiap peran ke dashboard yang sesuai", () => {
    expect(getRoleDashboardPath(["SUPER_ADMIN"])).toBe("/dashboard/pengguna");
    expect(getRoleDashboardPath(["KETUA_RT"])).toBe("/dashboard");
    expect(getRoleDashboardPath(["BENDAHARA"])).toBe("/dashboard/buku-kas");
    expect(getRoleDashboardPath(["PETUGAS_PUNGUTAN"])).toBe("/dashboard/pemungutan");
    expect(getRoleDashboardPath([])).toBe("/dashboard");
    // Peran dengan hak lebih luas diprioritaskan.
    expect(getRoleDashboardPath(["PETUGAS_PUNGUTAN", "BENDAHARA"])).toBe(
      "/dashboard/buku-kas",
    );
  });

  it("memvalidasi callbackUrl internal dan menolak open redirect", () => {
    expect(sanitizeCallbackUrl("/dashboard/rumah?q=A-01")).toBe(
      "/dashboard/rumah?q=A-01",
    );
    expect(sanitizeCallbackUrl("/dashboard/pengajuan?status=submitted")).toBe(
      "/dashboard/pengajuan?status=submitted",
    );
    expect(sanitizeCallbackUrl("https://evil.example/dashboard")).toBeNull();
    expect(sanitizeCallbackUrl("//evil.example/dashboard")).toBeNull();
    expect(sanitizeCallbackUrl("/\\evil.example")).toBeNull();
    expect(sanitizeCallbackUrl("/login")).toBeNull();
    expect(sanitizeCallbackUrl("/api/auth/session")).toBeNull();
    expect(sanitizeCallbackUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeCallbackUrl(undefined)).toBeNull();

    expect(
      resolvePostLoginPath(["BENDAHARA"], "/dashboard/laporan?tahun=2026"),
    ).toBe("/dashboard/laporan?tahun=2026");
    expect(
      resolvePostLoginPath(["PETUGAS_PUNGUTAN"], "https://evil.example"),
    ).toBe("/dashboard/pemungutan");
  });
});

describe("RBAC server", () => {
  it("membedakan empat role yang diketahui", () => {
    expect(hasRole(["SUPER_ADMIN"], "SUPER_ADMIN")).toBe(true);
    expect(hasRole(["KETUA_RT"], "BENDAHARA")).toBe(false);
  });

  it("memberi akses penuh Super Admin dan deny by default", () => {
    expect(hasPermission(["SUPER_ADMIN"], "users:manage")).toBe(true);
    expect(hasPermission([], "dashboard:view")).toBe(false);
  });

  it("menerapkan hak baseline peran", () => {
    expect(hasPermission(["PETUGAS_PUNGUTAN"], "payments:record")).toBe(true);
    expect(hasPermission(["PETUGAS_PUNGUTAN"], "households:manage")).toBe(false);
    expect(hasPermission(["PETUGAS_PUNGUTAN"], "collections:configure")).toBe(false);
    expect(hasPermission(["KETUA_RT"], "collections:configure")).toBe(true);
    expect(hasPermission(["BENDAHARA"], "collections:configure")).toBe(true);
    expect(() => requirePermission(["BENDAHARA"], "finance:manage")).not.toThrow();
  });

  it("melindungi dashboard dari sesi tanpa login atau tanpa role", () => {
    expect(getDashboardAccess(null)).toEqual({
      ok: false,
      redirect: "/login",
    });
    expect(
      getDashboardAccess({
        user: {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Tanpa Peran",
          email: "tanpa@kasrt.test",
          roles: [],
        },
        expires: "2026-12-17",
      }),
    ).toEqual({
      ok: false,
      redirect: "/login?error=tanpa_akses",
    });
  });
});

describe("pembuatan pengguna", () => {
  it("memvalidasi input, menghash, dan tidak menetapkan role otomatis", async () => {
    const insert = vi.fn().mockImplementation(async (values) => ({
      id: "22222222-2222-4222-8222-222222222222",
      nama: values.nama,
      email: values.email,
      passwordHash: values.passwordHash,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    const hash = vi.fn().mockResolvedValue("hash-bcrypt-aman");
    const result = await createUser(
      {
        nama: "Pengguna Baru",
        email: "Baru@KasRT.test",
        password: "kata-sandi-aman-12",
      },
      {
        findByEmail: vi.fn().mockResolvedValue(null),
        insert,
      },
      hash,
    );

    expect(result.ok).toBe(true);
    expect(hash).toHaveBeenCalledWith("kata-sandi-aman-12");
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        nama: "Pengguna Baru",
        email: "baru@kasrt.test",
        passwordHash: "hash-bcrypt-aman",
      }),
    );
  });

  it("menolak email duplikat dan password pendek", async () => {
    const duplicate = await createUser(
      {
        nama: "Pengguna Lama",
        email: "lama@kasrt.test",
        password: "kata-sandi-aman-12",
      },
      {
        findByEmail: vi.fn().mockResolvedValue({
          id: "33333333-3333-4333-8333-333333333333",
          nama: "Pengguna Lama",
          email: "lama@kasrt.test",
          passwordHash: "hash-lama",
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
        insert: vi.fn(),
      },
    );

    expect(duplicate.ok).toBe(false);

    const shortPassword = await createUser({
      nama: "Pengguna Baru",
      email: "baru@kasrt.test",
      password: "pendek",
    });

    expect(shortPassword.ok).toBe(false);
  });
});
