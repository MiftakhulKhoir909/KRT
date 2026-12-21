import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connection: vi.fn().mockResolvedValue(undefined),
  getServerSession: vi.fn(),
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
  getDashboardAccess: vi.fn(),
  getRoleDashboardPath: vi.fn(),
  canAccessDataManagement: vi.fn().mockReturnValue(false),
  getCashBalance: vi.fn(),
  listMonthlyCashTotals: vi.fn(),
  listFinanceTransactions: vi.fn(),
  listSubmissions: vi.fn(),
}));

vi.mock("next-auth", () => ({ getServerSession: mocks.getServerSession }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/server", () => ({ connection: mocks.connection }));
vi.mock("@/features/auth/options", () => ({ authOptions: {} }));
vi.mock("@/features/auth/session", () => ({
  getDashboardAccess: mocks.getDashboardAccess,
  getRoleDashboardPath: mocks.getRoleDashboardPath,
}));
vi.mock("@/features/data-management/catalog", () => ({
  canAccessDataManagement: mocks.canAccessDataManagement,
}));
vi.mock("@/features/finance/queries", () => ({
  getCashBalance: mocks.getCashBalance,
  listMonthlyCashTotals: mocks.listMonthlyCashTotals,
  listFinanceTransactions: mocks.listFinanceTransactions,
}));
vi.mock("@/features/submissions/queries", () => ({
  listSubmissions: mocks.listSubmissions,
}));
vi.mock("@/components/finance/cash-chart", () => ({ CashChart: () => null }));

import DashboardPage from "@/app/dashboard/page";
import { Feedback } from "@/components/master-data/feedback";

function collectText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(" ");
  if (typeof node !== "object" || !("props" in node)) return "";
  const element = node as ReactElement<{ children?: ReactNode }>;
  return collectText(element.props.children);
}

function findFeedbackError(node: ReactNode): string | undefined {
  if (node === null || node === undefined || typeof node !== "object") {
    return undefined;
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findFeedbackError(child);
      if (found) return found;
    }
    return undefined;
  }
  if (!("props" in node)) return undefined;
  const element = node as ReactElement<{ children?: ReactNode; error?: string }>;
  if (element.type === Feedback) return element.props.error;
  return findFeedbackError(element.props.children);
}

describe("dashboard berdasarkan izin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getDashboardAccess.mockReturnValue({
      ok: true,
      session: {
        user: { name: "Petugas", roles: ["PETUGAS_PUNGUTAN"] },
      },
    });
    mocks.getRoleDashboardPath.mockReturnValue("/dashboard/pemungutan");
    mocks.canAccessDataManagement.mockReturnValue(false);
  });

  it("tidak mengambil data keuangan atau pengajuan untuk Petugas", async () => {
    const page = await DashboardPage({ searchParams: Promise.resolve({}) });
    const text = collectText(page);

    expect(text).toContain("Pemungutan");
    expect(text).not.toContain("Saldo kas");
    expect(mocks.getCashBalance).not.toHaveBeenCalled();
    expect(mocks.listMonthlyCashTotals).not.toHaveBeenCalled();
    expect(mocks.listFinanceTransactions).not.toHaveBeenCalled();
    expect(mocks.listSubmissions).not.toHaveBeenCalled();
  });

  it("menampilkan pesan saat akses ditolak lalu diarahkan ke dashboard", async () => {
    const page = await DashboardPage({
      searchParams: Promise.resolve({ error: "akses" }),
    });
    expect(findFeedbackError(page)).toBe("akses");
  });
});
