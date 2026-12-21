import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  requireServerPermission: vi.fn(),
  autoEnroll: vi.fn(),
  redirect: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ getDb: mocks.getDb }));
vi.mock("@/server/authorization", () => ({
  requireServerPermission: mocks.requireServerPermission,
}));
vi.mock("@/features/households/enrollment", () => ({
  autoEnrollActiveHousehold: mocks.autoEnroll,
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { createHousehold } from "@/features/households/actions";

const ACTOR = {
  userId: "11111111-1111-4111-8111-111111111111",
  roles: ["SUPER_ADMIN"],
};

function householdForm(kode = "A-01") {
  const form = new FormData();
  form.set("kode", kode);
  form.set("namaKepalaKeluarga", "Budi");
  form.set("catatan", "");
  return form;
}

function createTx(options?: { insertError?: unknown }) {
  const insert = vi.fn().mockImplementation(() => ({
    values: () => ({
      returning: async () => {
        if (options?.insertError) throw options.insertError;
        return [{ id: "22222222-2222-4222-8222-222222222222" }];
      },
    }),
  }));
  const tx = { insert };
  return tx;
}

describe("aksi tambah rumah", () => {
  beforeEach(() => {
    mocks.getDb.mockReset();
    mocks.requireServerPermission.mockReset().mockResolvedValue(ACTOR);
    mocks.autoEnroll.mockReset().mockResolvedValue(1);
    mocks.redirect.mockReset().mockImplementation((url: string) => {
      throw new Error(`REDIRECT:${url}`);
    });
    mocks.revalidatePath.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("membuat rumah, menjalankan auto-enroll dalam transaksi, lalu sukses", async () => {
    const tx = createTx();
    mocks.getDb.mockReturnValue({
      transaction: vi.fn().mockImplementation(async (cb: (tx: unknown) => unknown) => cb(tx)),
    });

    await expect(createHousehold(householdForm() as never)).rejects.toThrow(
      "REDIRECT:/dashboard/rumah?sukses=rumah_dibuat",
    );
    expect(mocks.autoEnroll).toHaveBeenCalledWith(
      tx,
      ACTOR.userId,
      "22222222-2222-4222-8222-222222222222",
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/dashboard/rumah");
  });

  it("memetakan pelanggaran unik menjadi pesan duplikat", async () => {
    const error = Object.assign(new Error("duplicate"), { code: "23505" });
    const tx = createTx();
    mocks.getDb.mockReturnValue({
      transaction: vi.fn().mockImplementation(async (cb: (tx: unknown) => unknown) => {
        // insert rumah berhasil, error muncul saat auto-enroll
        await cb(tx);
      }),
    });
    mocks.autoEnroll.mockRejectedValue(error);

    await expect(createHousehold(householdForm() as never)).rejects.toThrow(
      "REDIRECT:/dashboard/rumah?error=duplikat",
    );
  });

  it("tidak membocorkan error database internal saat penyimpanan gagal", async () => {
    const internal = new Error("FOR UPDATE cannot be applied to the nullable side of an outer join");
    mocks.getDb.mockReturnValue({
      transaction: vi.fn().mockRejectedValue(internal),
    });

    await expect(createHousehold(householdForm() as never)).rejects.toThrow(
      "REDIRECT:/dashboard/rumah?error=gagal_simpan",
    );
  });

  it("menolak input tidak valid sebelum menyentuh database", async () => {
    const form = new FormData();
    form.set("kode", "");
    await expect(createHousehold(form as never)).rejects.toThrow(
      "REDIRECT:/dashboard/rumah?error=validasi",
    );
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
});
