import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  requireServerPermission: vi.fn(),
  verifyPassword: vi.fn(),
  hashPassword: vi.fn(),
  writeAuditLog: vi.fn(),
  redirect: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ getDb: mocks.getDb }));
vi.mock("@/server/authorization", () => ({
  requireServerPermission: mocks.requireServerPermission,
}));
vi.mock("@/features/auth/password", () => ({
  verifyPassword: mocks.verifyPassword,
  hashPassword: mocks.hashPassword,
}));
vi.mock("@/features/audit/service", () => ({
  writeAuditLog: mocks.writeAuditLog,
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import {
  changeOwnPassword,
  updateOwnProfile,
} from "@/features/users/profile-actions";
import {
  changeOwnPasswordSchema,
  updateOwnProfileSchema,
} from "@/features/users/schemas";

const ACTOR = {
  userId: "11111111-1111-4111-8111-111111111111",
  roles: ["BENDAHARA"],
};
const OTHER_ID = "22222222-2222-4222-8222-222222222222";

function selectBuilder(rows: unknown[]) {
  const limit = vi.fn().mockResolvedValue(rows);
  const forFn = vi.fn().mockReturnValue({ limit });
  const where = vi.fn().mockReturnValue({ limit, for: forFn });
  const from = vi.fn().mockReturnValue({ where });
  return { from };
}

function createTx(selectResults: unknown[][]) {
  const queue = [...selectResults];
  const updateWhere = vi.fn().mockResolvedValue(undefined);
  const set = vi.fn().mockReturnValue({ where: updateWhere });
  const update = vi.fn().mockReturnValue({ set });
  const select = vi.fn().mockImplementation(() => {
    const rows = queue.shift();
    if (!rows) throw new Error("Select mock tidak terduga");
    return selectBuilder(rows);
  });
  const tx = { select, update };
  mocks.getDb.mockReturnValue({
    transaction: vi.fn().mockImplementation(async (cb: (tx: unknown) => unknown) => cb(tx)),
  });
  return { tx, update, set, updateWhere };
}

function profileForm(values: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return form;
}

describe("schema pengaturan akun", () => {
  it("memvalidasi profil dan mengubah email menjadi huruf kecil", () => {
    const parsed = updateOwnProfileSchema.safeParse({
      nama: "Budi Santoso",
      email: "Budi@KasRT.test",
      currentPassword: "",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.email).toBe("budi@kasrt.test");
  });

  it("menolak nama kosong dan kata sandi baru yang tidak sama", () => {
    expect(
      updateOwnProfileSchema.safeParse({
        nama: "A",
        email: "budi@kasrt.test",
        currentPassword: "",
      }).success,
    ).toBe(false);
    expect(
      changeOwnPasswordSchema.safeParse({
        currentPassword: "sandi-lama-123",
        password: "sandi-baru-1234",
        passwordConfirm: "sandi-baru-5678",
      }).success,
    ).toBe(false);
  });
});

describe("aksi profil milik sendiri", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireServerPermission.mockResolvedValue(ACTOR);
    mocks.writeAuditLog.mockResolvedValue(undefined);
    mocks.verifyPassword.mockResolvedValue(true);
    mocks.hashPassword.mockResolvedValue("hash-baru");
    mocks.redirect.mockImplementation((url: string) => {
      throw new Error(`REDIRECT:${url}`);
    });
  });

  it("mengubah nama tanpa perlu kata sandi dan selalu memakai id sesi", async () => {
    const { tx, set } = createTx([
      [
        {
          id: ACTOR.userId,
          nama: "Nama Lama",
          email: "lama@kasrt.test",
          passwordHash: "hash-lama",
        },
      ],
    ]);

    await expect(
      updateOwnProfile(
        profileForm({
          nama: "Nama Baru",
          email: "lama@kasrt.test",
          currentPassword: "",
        }) as never,
      ),
    ).rejects.toThrow("REDIRECT:/dashboard/pengaturan?sukses=profil_diperbarui");

    expect(mocks.verifyPassword).not.toHaveBeenCalled();
    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({ nama: "Nama Baru", email: "lama@kasrt.test" }),
    );
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        actorId: ACTOR.userId,
        action: "user.profile_updated",
        entityId: ACTOR.userId,
        metadata: expect.objectContaining({ oleh: "pemilik" }),
      }),
    );
  });

  it("mewajibkan kata sandi saat ini saat email berubah", async () => {
    createTx([
      [
        {
          id: ACTOR.userId,
          nama: "Nama Lama",
          email: "lama@kasrt.test",
          passwordHash: "hash-lama",
        },
      ],
    ]);

    await expect(
      updateOwnProfile(
        profileForm({
          nama: "Nama Lama",
          email: "baru@kasrt.test",
          currentPassword: "",
        }) as never,
      ),
    ).rejects.toThrow("REDIRECT:/dashboard/pengaturan?error=sandi_saat_ini_wajib");
    expect(mocks.verifyPassword).not.toHaveBeenCalled();
  });

  it("menolak kata sandi salah dan email duplikat saat mengubah email", async () => {
    const target = {
      id: ACTOR.userId,
      nama: "Nama Lama",
      email: "lama@kasrt.test",
      passwordHash: "hash-lama",
    };
    createTx([[target]]);
    mocks.verifyPassword.mockResolvedValueOnce(false);
    await expect(
      updateOwnProfile(
        profileForm({
          nama: "Nama Lama",
          email: "baru@kasrt.test",
          currentPassword: "sandi-salah",
        }) as never,
      ),
    ).rejects.toThrow("REDIRECT:/dashboard/pengaturan?error=sandi_salah");

    vi.clearAllMocks();
    mocks.requireServerPermission.mockResolvedValue(ACTOR);
    mocks.verifyPassword.mockResolvedValue(true);
    mocks.writeAuditLog.mockResolvedValue(undefined);
    mocks.redirect.mockImplementation((url: string) => {
      throw new Error(`REDIRECT:${url}`);
    });
    const { update } = createTx([[target], [{ id: OTHER_ID }]]);
    await expect(
      updateOwnProfile(
        profileForm({
          nama: "Nama Lama",
          email: "dipakai@kasrt.test",
          currentPassword: "sandi-benar",
        }) as never,
      ),
    ).rejects.toThrow("REDIRECT:/dashboard/pengaturan?error=email_duplikat");
    expect(update).not.toHaveBeenCalled();
  });

  it("menolak input tidak valid sebelum menyentuh database", async () => {
    await expect(
      updateOwnProfile(
        profileForm({ nama: "A", email: "bukan-email", currentPassword: "" }) as never,
      ),
    ).rejects.toThrow("REDIRECT:/dashboard/pengaturan?error=validasi");
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
});

describe("aksi ganti kata sandi milik sendiri", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireServerPermission.mockResolvedValue(ACTOR);
    mocks.writeAuditLog.mockResolvedValue(undefined);
    mocks.hashPassword.mockResolvedValue("hash-baru");
    mocks.redirect.mockImplementation((url: string) => {
      throw new Error(`REDIRECT:${url}`);
    });
  });

  it("menolak kata sandi saat ini yang salah", async () => {
    const { update } = createTx([
      [{ id: ACTOR.userId, passwordHash: "hash-lama" }],
    ]);
    mocks.verifyPassword.mockResolvedValueOnce(false);

    await expect(
      changeOwnPassword(
        profileForm({
          currentPassword: "sandi-salah",
          password: "sandi-baru-1234",
          passwordConfirm: "sandi-baru-1234",
        }) as never,
      ),
    ).rejects.toThrow("REDIRECT:/dashboard/pengaturan?error=sandi_salah");
    expect(mocks.hashPassword).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("menolak kata sandi baru yang sama dengan kata sandi saat ini", async () => {
    const { update } = createTx([
      [{ id: ACTOR.userId, passwordHash: "hash-lama" }],
    ]);
    mocks.verifyPassword.mockResolvedValue(true);

    await expect(
      changeOwnPassword(
        profileForm({
          currentPassword: "sandi-lama-1234",
          password: "sandi-lama-1234",
          passwordConfirm: "sandi-lama-1234",
        }) as never,
      ),
    ).rejects.toThrow("REDIRECT:/dashboard/pengaturan?error=sandi_baru_sama");
    expect(mocks.hashPassword).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("menyimpan hash baru dan menulis audit tanpa kata sandi", async () => {
    const { tx, set } = createTx([
      [{ id: ACTOR.userId, passwordHash: "hash-lama" }],
    ]);
    mocks.verifyPassword
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    await expect(
      changeOwnPassword(
        profileForm({
          currentPassword: "sandi-lama-1234",
          password: "sandi-baru-1234",
          passwordConfirm: "sandi-baru-1234",
        }) as never,
      ),
    ).rejects.toThrow("REDIRECT:/dashboard/pengaturan?sukses=sandi_diperbarui");

    expect(mocks.hashPassword).toHaveBeenCalledWith("sandi-baru-1234");
    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({ passwordHash: "hash-baru" }),
    );
    const auditCall = mocks.writeAuditLog.mock.calls[0];
    expect(auditCall?.[0]).toBe(tx);
    expect(auditCall?.[1]).toEqual(
      expect.objectContaining({
        actorId: ACTOR.userId,
        action: "user.password_changed",
        entityId: ACTOR.userId,
        metadata: { oleh: "pemilik" },
      }),
    );
    expect(JSON.stringify(auditCall?.[1])).not.toContain("sandi-baru-1234");
  });

  it("menolak konfirmasi kata sandi yang tidak sama", async () => {
    await expect(
      changeOwnPassword(
        profileForm({
          currentPassword: "sandi-lama-1234",
          password: "sandi-baru-1234",
          passwordConfirm: "sandi-baru-lain",
        }) as never,
      ),
    ).rejects.toThrow("REDIRECT:/dashboard/pengaturan?error=validasi");
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
});
