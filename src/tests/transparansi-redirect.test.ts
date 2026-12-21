import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  permanentRedirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
}));

vi.mock("next/navigation", () => ({ permanentRedirect: mocks.permanentRedirect }));

import TransparencyPage from "@/app/transparansi/page";

describe("rute transparansi", () => {
  it("mengalihkan ke homepage", () => {
    expect(() => TransparencyPage()).toThrow("REDIRECT:/");
    expect(mocks.permanentRedirect).toHaveBeenCalledWith("/");
  });
});
