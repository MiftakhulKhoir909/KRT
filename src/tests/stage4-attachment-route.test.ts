import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  getServerSession: vi.fn(),
  downloadPrivateObject: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ getDb: mocks.getDb }));
vi.mock("next-auth", () => ({ getServerSession: mocks.getServerSession }));
vi.mock("@/features/auth/options", () => ({ authOptions: {} }));
vi.mock("@/features/finance/storage", () => ({
  downloadPrivateObject: mocks.downloadPrivateObject,
}));

import { GET } from "@/app/api/bukti/[attachmentId]/route";

const ATTACHMENT = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function createDb(result: unknown[] | Error) {
  return {
    select: () => ({
      from: () => ({
        innerJoin: () => ({
          where: () => ({
            limit: () =>
              result instanceof Error
                ? Promise.reject(result)
                : Promise.resolve(result),
          }),
        }),
      }),
    }),
  };
}

function context(attachmentId = ATTACHMENT) {
  return { params: Promise.resolve({ attachmentId }) };
}

function attachmentRow(overrides?: Partial<{ isPublic: boolean; voidedAt: Date | null }>) {
  return {
    fileName: "Bukti Pembayaran.png",
    contentType: "image/png",
    storageKey: `bukti/tx/${ATTACHMENT}.png`,
    transactionIsPublic: overrides?.isPublic ?? true,
    transactionVoidedAt: overrides?.voidedAt ?? null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(null);
  mocks.downloadPrivateObject.mockResolvedValue({
    contentType: "image/png",
    body: new Uint8Array([1, 2, 3, 4]),
  });
});

describe("rute bukti transaksi /api/bukti/[attachmentId]", () => {
  it("menolak ID tidak valid dan bukti yang tidak ada dengan 404", async () => {
    const invalid = await GET(
      new Request("http://localhost/api/bukti/x"),
      context("bukan-uuid"),
    );
    expect(invalid.status).toBe(404);
    expect(mocks.getDb).not.toHaveBeenCalled();

    mocks.getDb.mockReturnValue(createDb([]));
    const missing = await GET(new Request("http://localhost/api/bukti/a"), context());
    expect(missing.status).toBe(404);
    expect(mocks.downloadPrivateObject).not.toHaveBeenCalled();
  });

  it("melayani bukti transaksi publik yang sah tanpa sesi", async () => {
    mocks.getDb.mockReturnValue(createDb([attachmentRow()]));

    const response = await GET(
      new Request("http://localhost/api/bukti/a"),
      context(),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Content-Disposition")).toContain(
      "Bukti Pembayaran.png",
    );
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3, 4]),
    );
    expect(mocks.getServerSession).not.toHaveBeenCalled();
    expect(mocks.downloadPrivateObject).toHaveBeenCalledWith(
      `bukti/tx/${ATTACHMENT}.png`,
    );
  });

  it("menolak akses publik untuk transaksi privat atau sudah dibatalkan", async () => {
    mocks.getDb.mockReturnValue(createDb([attachmentRow({ isPublic: false })]));
    const privateResponse = await GET(
      new Request("http://localhost/api/bukti/a"),
      context(),
    );
    expect(privateResponse.status).toBe(404);
    expect(mocks.downloadPrivateObject).not.toHaveBeenCalled();

    mocks.getDb.mockReturnValue(
      createDb([attachmentRow({ isPublic: true, voidedAt: new Date() })]),
    );
    const voidedResponse = await GET(
      new Request("http://localhost/api/bukti/a"),
      context(),
    );
    expect(voidedResponse.status).toBe(404);
    expect(mocks.downloadPrivateObject).not.toHaveBeenCalled();
  });

  it("mengizinkan sesi dengan finance:view dan menolak Petugas Pungutan", async () => {
    mocks.getDb.mockReturnValue(createDb([attachmentRow({ isPublic: false })]));
    mocks.getServerSession.mockResolvedValue({
      user: { id: "u1", roles: ["BENDAHARA"] },
    });
    const allowed = await GET(new Request("http://localhost/api/bukti/a"), context());
    expect(allowed.status).toBe(200);
    expect(mocks.downloadPrivateObject).toHaveBeenCalledTimes(1);

    vi.clearAllMocks();
    mocks.downloadPrivateObject.mockResolvedValue({
      contentType: "image/png",
      body: new Uint8Array([1]),
    });
    mocks.getDb.mockReturnValue(createDb([attachmentRow({ isPublic: false })]));
    mocks.getServerSession.mockResolvedValue({
      user: { id: "u2", roles: ["PETUGAS_PUNGUTAN"] },
    });
    const denied = await GET(new Request("http://localhost/api/bukti/a"), context());
    expect(denied.status).toBe(404);
    expect(mocks.downloadPrivateObject).not.toHaveBeenCalled();
  });

  it("mengembalikan 503 tanpa detail internal saat penyimpanan gagal", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getDb.mockReturnValue(createDb([attachmentRow()]));
    mocks.downloadPrivateObject.mockRejectedValue(new Error("S3 down"));

    const response = await GET(new Request("http://localhost/api/bukti/a"), context());

    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("S3 down");
    errorSpy.mockRestore();
  });
});
