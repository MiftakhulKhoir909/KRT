import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  connection: vi.fn().mockResolvedValue(undefined),
  getPublicFinanceSummary: vi.fn(),
  getPublicTransactions: vi.fn(),
  getPublicMonthlyTotals: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: mocks.connection }));
vi.mock("@/features/finance/public-queries", () => ({
  getPublicFinanceSummary: mocks.getPublicFinanceSummary,
  getPublicTransactions: mocks.getPublicTransactions,
  getPublicMonthlyTotals: mocks.getPublicMonthlyTotals,
}));
vi.mock("@/components/finance/cash-chart", () => ({
  CashChart: () => null,
}));

import HomePage from "@/app/page";
import { PublicSiteHeader, PublicTransparency } from "@/components/public/public-site";

function findElement(
  node: ReactNode,
  predicate: (element: ReactElement) => boolean,
): ReactElement | null {
  if (node === null || node === undefined || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
    return null;
  }
  if (!("props" in node)) return null;
  const element = node as ReactElement<{ children?: ReactNode }>;
  if (predicate(element)) return element;
  return findElement(element.props.children, predicate);
}

describe("beranda publik", () => {
  beforeEach(() => {
    mocks.connection.mockClear();
    mocks.getPublicFinanceSummary.mockResolvedValue({
      totalIncome: 500_000,
      totalExpense: 125_000,
      balance: 375_000,
    });
    mocks.getPublicTransactions.mockResolvedValue([
      {
        key: "0-2026-12-01",
        transactionDate: "2026-12-01",
        type: "expense",
        category: "pengeluaran_kegiatan_rt",
        amount: 125_000,
        description: "Perbaikan pos ronda",
        proofAttachmentId: null,
      },
    ]);
    mocks.getPublicMonthlyTotals.mockResolvedValue(
      Array.from({ length: 12 }, (_, index) => ({
        month: `2026-${String(index + 1).padStart(2, "0")}`,
        label: String(index + 1),
        income: 0,
        expense: 0,
      })),
    );
  });

  it("beranda memasang transparansi publik langsung tanpa pengecekan login", async () => {
    const page = await HomePage();
    expect(mocks.connection).toHaveBeenCalled();
    const transparency = findElement(
      page,
      (element) => element.type === PublicTransparency,
    );
    expect(transparency).not.toBeNull();
    expect(transparency?.props).toMatchObject({ year: expect.any(Number) });
  });

  it("navbar publik hanya berisi nama aplikasi dan tautan masuk", () => {
    const html = renderToStaticMarkup(PublicSiteHeader());

    expect(html).toContain("KasRT");
    expect(html).toContain('href="/login"');
    expect(html).not.toContain('href="/transparansi"');
  });

  it("komponen transparansi menampilkan data publik allowlist tanpa data rumah", async () => {
    const element = await PublicTransparency({ year: 2026 });
    const html = renderToStaticMarkup(element);

    expect(mocks.getPublicFinanceSummary).toHaveBeenCalledTimes(1);
    expect(mocks.getPublicTransactions).toHaveBeenCalledTimes(1);
    expect(mocks.getPublicMonthlyTotals).toHaveBeenCalledTimes(1);
    expect(html).toContain("Saldo kas");
    expect(html).toContain("375.000");
    expect(html).toContain("Pemasukan kumulatif");
    expect(html).toContain("Pengeluaran kumulatif");
    expect(html).toContain("Perbaikan pos ronda");
    expect(html).toContain("Transaksi publik");
    expect(html).not.toMatch(/kepala keluarga/i);
  });
});
