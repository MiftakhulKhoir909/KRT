import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connection: vi.fn().mockResolvedValue(undefined),
  getCollectionMatrix: vi.fn(),
  submitCollectionResult: vi.fn(),
  getDb: vi.fn(() => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    }),
  })),
  notFound: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: mocks.connection }));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));
vi.mock("@/db", () => ({ getDb: mocks.getDb }));
vi.mock("@/features/payments/matrix-queries", () => ({
  getCollectionMatrix: mocks.getCollectionMatrix,
}));
vi.mock("@/features/payments/actions", () => ({
  submitCollectionResult: mocks.submitCollectionResult,
}));
vi.mock("@/components/payments/collection-matrix", () => ({
  CollectionMatrix: () => null,
}));

import CollectionMatrixPage from "@/app/dashboard/pemungutan/[typeId]/page";

function collect(node: ReactNode, result: { text: string; forms: number }) {
  if (node === null || node === undefined || typeof node === "boolean") return;
  if (typeof node === "string" || typeof node === "number") {
    result.text += ` ${node}`;
    return;
  }
  if (Array.isArray(node)) {
    for (const child of node) collect(child, result);
    return;
  }
  if (typeof node !== "object") return;
  if (!("props" in node)) return;
  const element = node as ReactElement<{ children?: ReactNode }>;
  if (element.type === "form") result.forms += 1;
  collect(element.props.children, result);
}

describe("halaman pemungutan — pengajuan hasil", () => {
  beforeEach(() => {
    mocks.connection.mockClear();
    mocks.getCollectionMatrix.mockReset();
  });

  it("menampilkan tombol ajukan per periode aktif dan status pengajuan lain", async () => {
    mocks.getCollectionMatrix.mockResolvedValue({
      type: { id: "type-1", nama: "Iuran Kebersihan", nominal: 20_000 },
      periods: [
        {
          id: "period-baru",
          nama: "Januari 2026",
          tanggalMulai: "2026-01-01",
          status: "active",
          submissionStatus: null,
        },
        {
          id: "period-tolak",
          nama: "Februari 2026",
          tanggalMulai: "2026-02-01",
          status: "active",
          submissionStatus: "rejected",
        },
        {
          id: "period-diajukan",
          nama: "Maret 2026",
          tanggalMulai: "2026-03-01",
          status: "active",
          submissionStatus: "submitted",
        },
        {
          id: "period-tutup",
          nama: "April 2026",
          tanggalMulai: "2026-04-01",
          status: "closed",
          submissionStatus: "approved",
        },
      ],
      matrix: [],
    });

    const page = await CollectionMatrixPage({
      params: Promise.resolve({ typeId: "type-1" }),
      searchParams: Promise.resolve({ sukses: "pengajuan_dikirim" }),
    });

    const result = { text: "", forms: 0 };
    collect(page, result);

    expect(mocks.connection).toHaveBeenCalled();
    expect(mocks.getCollectionMatrix).toHaveBeenCalledWith("type-1");
    // Hanya periode aktif tanpa pengajuan dan periode ditolak yang dapat diajukan.
    expect(result.forms).toBe(2);
    expect(result.text).toContain("Pembayaran rumah");
    expect(result.text).toContain("Ajukan ulang");
    expect(result.text).toContain("Ajukan");
    expect(result.text).toContain("Diajukan");
    expect(result.text).toContain("Ditutup");
  });

  it("mengembalikan notFound bila jenis atau periode tidak ditemukan", async () => {
    mocks.getCollectionMatrix.mockResolvedValue(null);

    await expect(
      CollectionMatrixPage({
        params: Promise.resolve({ typeId: "tidak-ada" }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NOT_FOUND");
    expect(mocks.notFound).toHaveBeenCalled();
  });
});
