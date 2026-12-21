import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({ getServerSession: mocks.getServerSession }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/features/auth/options", () => ({ authOptions: {} }));

import {
  authorizeServerRequest,
  requireServerPermission,
} from "@/server/authorization";

function sessionFor(roles: string[]) {
  return {
    user: {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Penguji",
      email: "penguji@kasrt.test",
      roles,
    },
    expires: "2026-12-31",
  };
}

describe("otorisasi server", () => {
  beforeEach(() => {
    mocks.getServerSession.mockReset();
    mocks.redirect.mockReset();
    mocks.redirect.mockImplementation((url: string) => {
      throw new Error(`REDIRECT:${url}`);
    });
  });

  it("menolak permintaan tanpa sesi dan mengarahkan ke login", async () => {
    mocks.getServerSession.mockResolvedValue(null);

    await expect(requireServerPermission("finance:view")).rejects.toThrow(
      "REDIRECT:/login",
    );
    expect(mocks.redirect).toHaveBeenCalledWith("/login");
  });

  it("menolak peran tanpa izin pada rute terproteksi", async () => {
    mocks.getServerSession.mockResolvedValue(
      sessionFor(["PETUGAS_PUNGUTAN"]),
    );

    await expect(requireServerPermission("finance:view")).rejects.toThrow(
      "REDIRECT:/dashboard?error=akses",
    );
    await expect(requireServerPermission("collections:configure")).rejects.toThrow(
      "REDIRECT:/dashboard?error=akses",
    );
    expect(mocks.redirect).toHaveBeenCalledWith("/dashboard?error=akses");
  });

  it("mengizinkan aktor dengan izin dan mengembalikan peran dari sesi", async () => {
    mocks.getServerSession.mockResolvedValue(sessionFor(["BENDAHARA"]));

    const actor = await requireServerPermission("finance:manage");
    expect(actor).toEqual({
      userId: "11111111-1111-4111-8111-111111111111",
      roles: ["BENDAHARA"],
    });
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("route handler non-redirect mengembalikan 401/403/ok", async () => {
    mocks.getServerSession.mockResolvedValue(null);
    await expect(authorizeServerRequest("finance:view")).resolves.toEqual({
      ok: false,
      status: 401,
    });

    mocks.getServerSession.mockResolvedValue(
      sessionFor(["PETUGAS_PUNGUTAN"]),
    );
    await expect(authorizeServerRequest("users:manage")).resolves.toEqual({
      ok: false,
      status: 403,
    });

    mocks.getServerSession.mockResolvedValue(sessionFor(["SUPER_ADMIN"]));
    await expect(authorizeServerRequest("users:manage")).resolves.toEqual({
      ok: true,
      actor: {
        userId: "11111111-1111-4111-8111-111111111111",
        name: "Penguji",
        roles: ["SUPER_ADMIN"],
      },
    });
  });
});
