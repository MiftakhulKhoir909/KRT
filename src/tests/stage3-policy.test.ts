import { describe, expect, it } from "vitest";

import {
  canAddObligation,
  canClosePeriod,
  canEditPaymentsForSubmission,
  canSubmitCollectionResult,
  evaluateReviewDecision,
  parseRejectionReason,
} from "@/features/submissions/policy";

describe("penguncian data berdasarkan status pengajuan", () => {
  it("hanya mengizinkan edit pembayaran saat belum ada pengajuan, draft, atau rejected", () => {
    expect(canEditPaymentsForSubmission(undefined)).toBe(true);
    expect(canEditPaymentsForSubmission(null)).toBe(true);
    expect(canEditPaymentsForSubmission("draft")).toBe(true);
    expect(canEditPaymentsForSubmission("rejected")).toBe(true);
    expect(canEditPaymentsForSubmission("submitted")).toBe(false);
    expect(canEditPaymentsForSubmission("approved")).toBe(false);
    expect(canEditPaymentsForSubmission("settled")).toBe(false);
  });

  it("mengizinkan pengajuan/pengajuan ulang hanya dari belum ada, draft, atau rejected", () => {
    expect(canSubmitCollectionResult(undefined)).toBe(true);
    expect(canSubmitCollectionResult("draft")).toBe(true);
    expect(canSubmitCollectionResult("rejected")).toBe(true);
    expect(canSubmitCollectionResult("submitted")).toBe(false);
    expect(canSubmitCollectionResult("approved")).toBe(false);
    expect(canSubmitCollectionResult("settled")).toBe(false);
  });

  it("mengunci penambahan kewajiban setelah submitted, approved, atau settled", () => {
    expect(canAddObligation(null)).toBe(true);
    expect(canAddObligation("draft")).toBe(true);
    expect(canAddObligation("rejected")).toBe(true);
    expect(canAddObligation("submitted")).toBe(false);
    expect(canAddObligation("approved")).toBe(false);
    expect(canAddObligation("settled")).toBe(false);
  });
});

describe("keputusan pemeriksaan pengajuan", () => {
  it("mengizinkan pemeriksa lain saat status submitted", () => {
    expect(
      evaluateReviewDecision({
        status: "submitted",
        submittedBy: "pengaju",
        reviewerId: "pemeriksa",
      }),
    ).toEqual({ ok: true });
  });

  it("menolak pengaju memeriksa pengajuannya sendiri", () => {
    expect(
      evaluateReviewDecision({
        status: "submitted",
        submittedBy: "orang-sama",
        reviewerId: "orang-sama",
      }),
    ).toEqual({ ok: false, code: "pengajuan_sendiri" });
  });

  it("menolak persetujuan/penolakan untuk status selain submitted atau data pengaju kosong", () => {
    for (const status of ["draft", "approved", "rejected", "settled"]) {
      expect(
        evaluateReviewDecision({
          status,
          submittedBy: "pengaju",
          reviewerId: "pemeriksa",
        }),
      ).toEqual({ ok: false, code: "pengajuan_tidak_valid" });
    }
    expect(
      evaluateReviewDecision({
        status: "submitted",
        submittedBy: null,
        reviewerId: "pemeriksa",
      }),
    ).toEqual({ ok: false, code: "pengajuan_tidak_valid" });
  });

  it("mewajibkan alasan penolakan yang diisi dan dibatasi 500 karakter", () => {
    expect(parseRejectionReason("  Nominal perlu diperbaiki  ")).toBe(
      "Nominal perlu diperbaiki",
    );
    expect(parseRejectionReason("")).toBeNull();
    expect(parseRejectionReason("   ")).toBeNull();
    expect(parseRejectionReason(null)).toBeNull();
    expect(parseRejectionReason("x".repeat(501))).toBeNull();
    expect(parseRejectionReason("x".repeat(500))).toBe("x".repeat(500));
  });
});

describe("syarat penutupan periode", () => {
  it("mengizinkan penutupan periode tanpa pengajuan dan tanpa pembayaran sah", () => {
    expect(
      canClosePeriod({ submissionStatus: null, validPaymentCount: 0 }),
    ).toBe(true);
  });

  it("menolak penutupan bila ada pembayaran sah yang belum disetujui", () => {
    expect(
      canClosePeriod({ submissionStatus: null, validPaymentCount: 1 }),
    ).toBe(false);
    expect(
      canClosePeriod({ submissionStatus: "draft", validPaymentCount: 1 }),
    ).toBe(false);
    expect(
      canClosePeriod({ submissionStatus: "rejected", validPaymentCount: 0 }),
    ).toBe(false);
    expect(
      canClosePeriod({ submissionStatus: "submitted", validPaymentCount: 0 }),
    ).toBe(false);
  });

  it("mengizinkan penutupan setelah pengajuan disetujui/diselesaikan", () => {
    expect(
      canClosePeriod({ submissionStatus: "approved", validPaymentCount: 3 }),
    ).toBe(true);
    expect(
      canClosePeriod({ submissionStatus: "settled", validPaymentCount: 3 }),
    ).toBe(true);
  });

  it("mengizinkan draft tanpa pembayaran sah (misalnya semua sudah dibatalkan)", () => {
    expect(
      canClosePeriod({ submissionStatus: "draft", validPaymentCount: 0 }),
    ).toBe(true);
  });
});
