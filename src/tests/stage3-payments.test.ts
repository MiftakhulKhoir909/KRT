import { describe, expect, it } from "vitest";

import {
  buildPaymentPayloadHash,
  resolveExistingBatch,
  validatePaymentRows,
} from "@/features/payments/payload";
import {
  canAcceptPayment,
  deriveHouseholdSummary,
  derivePaymentStatus,
  deriveRemainingAmount,
  parseObligationStatus,
} from "@/features/payments/logic";
import {
  parseVoidPaymentForm,
  savePaymentBatchSchema,
} from "@/features/payments/schemas";

const PERIOD_A = "11111111-1111-4111-8111-111111111111";
const PERIOD_B = "22222222-2222-4222-8222-222222222222";
const OBLIGATION_A = "33333333-3333-4333-8333-333333333333";
const OBLIGATION_B = "44444444-4444-4444-8444-444444444444";
const PAYMENT_ID = "55555555-5555-4555-8555-555555555555";

describe("perhitungan status dan sisa pembayaran", () => {
  it("menurunkan status Belum Bayar dan Lunas dari pembayaran penuh yang sah", () => {
    expect(
      derivePaymentStatus({
        status: "included",
        nominalKewajiban: 50_000,
        totalDibayar: 0,
      }),
    ).toBe("belum_bayar");
    expect(
      derivePaymentStatus({
        status: "included",
        nominalKewajiban: 50_000,
        totalDibayar: 20_000,
      }),
    ).toBe("belum_bayar");
    expect(
      derivePaymentStatus({
        status: "included",
        nominalKewajiban: 50_000,
        totalDibayar: 50_000,
      }),
    ).toBe("lunas");
  });

  it("menganggap kewajiban Rp0 berstatus Lunas dan rumah dikecualikan sebagai Dikecualikan", () => {
    expect(
      derivePaymentStatus({
        status: "included",
        nominalKewajiban: 0,
        totalDibayar: 0,
      }),
    ).toBe("lunas");
    expect(
      derivePaymentStatus({
        status: "exempt",
        nominalKewajiban: 0,
        totalDibayar: 0,
      }),
    ).toBe("dikecualikan");
    expect(
      derivePaymentStatus({
        status: "exempt",
        nominalKewajiban: 0,
        totalDibayar: 10_000,
      }),
    ).toBe("dikecualikan");
  });

  it("menghitung sisa dari kewajiban dikurangi pembayaran sah dan tidak pernah negatif", () => {
    expect(
      deriveRemainingAmount({
        status: "included",
        nominalKewajiban: 50_000,
        totalDibayar: 20_000,
      }),
    ).toBe(30_000);
    expect(
      deriveRemainingAmount({
        status: "included",
        nominalKewajiban: 50_000,
        totalDibayar: 60_000,
      }),
    ).toBe(0);
    expect(
      deriveRemainingAmount({
        status: "exempt",
        nominalKewajiban: 0,
        totalDibayar: 0,
      }),
    ).toBe(0);
  });

  it("menolak pembayaran untuk rumah dikecualikan atau yang sudah lunas", () => {
    expect(
      canAcceptPayment({
        status: "exempt",
        nominalKewajiban: 0,
        totalDibayar: 0,
      }),
    ).toBe(false);
    expect(
      canAcceptPayment({
        status: "included",
        nominalKewajiban: 50_000,
        totalDibayar: 50_000,
      }),
    ).toBe(false);
    expect(
      canAcceptPayment({
        status: "included",
        nominalKewajiban: 50_000,
        totalDibayar: 20_000,
      }),
    ).toBe(false);
    expect(
      canAcceptPayment({
        status: "included",
        nominalKewajiban: 0,
        totalDibayar: 0,
      }),
    ).toBe(false);
  });

  it("meringkas jumlah status dan total tanpa menghitung rumah dikecualikan sebagai tagihan", () => {
    const summary = deriveHouseholdSummary([
      { status: "included", nominalKewajiban: 50_000, totalDibayar: 0 },
      { status: "included", nominalKewajiban: 50_000, totalDibayar: 20_000 },
      { status: "included", nominalKewajiban: 50_000, totalDibayar: 50_000 },
      { status: "included", nominalKewajiban: 0, totalDibayar: 0 },
      { status: "exempt", nominalKewajiban: 0, totalDibayar: 0 },
    ]);
    expect(summary.totalHouseholds).toBe(5);
    expect(summary.counts).toEqual({
      belum_bayar: 2,
      lunas: 2,
      dikecualikan: 1,
    });
    expect(summary.totalKewajiban).toBe(150_000);
    expect(summary.totalDibayar).toBe(70_000);
    expect(summary.totalSisa).toBe(80_000);
  });

  it("menolak nominal tidak valid dan status kewajiban yang tidak dikenal", () => {
    expect(() =>
      derivePaymentStatus({
        status: "included",
        nominalKewajiban: -1,
        totalDibayar: 0,
      }),
    ).toThrow();
    expect(() =>
      deriveRemainingAmount({
        status: "included",
        nominalKewajiban: 1000,
        totalDibayar: 1.5,
      }),
    ).toThrow();
    expect(() => parseObligationStatus("lain")).toThrow();
    expect(parseObligationStatus("included")).toBe("included");
  });
});

describe("validasi batch Simpan Semua", () => {
  const obligations = new Map([
    [
      OBLIGATION_A,
      { id: OBLIGATION_A, status: "included", nominalKewajiban: 50_000 },
    ],
    [
      OBLIGATION_B,
      { id: OBLIGATION_B, status: "exempt", nominalKewajiban: 0 },
    ],
  ]);

  it("mengembalikan error per baris untuk kewajiban lunas, dikecualikan, dan tidak terdaftar", () => {
    const errors = validatePaymentRows({
      rows: [
        { obligationId: OBLIGATION_A },
        { obligationId: OBLIGATION_B },
        { obligationId: "66666666-6666-4666-8666-666666666666" },
      ],
      obligationById: obligations,
      paidByObligation: new Map([[OBLIGATION_A, 50_000]]),
    });

    expect(Object.keys(errors)).toHaveLength(3);
    expect(errors[OBLIGATION_A]).toContain("sudah lunas");
    expect(errors[OBLIGATION_B]).toContain("dikecualikan");
    expect(errors["66666666-6666-4666-8666-666666666666"]).toContain("tidak termasuk");
  });

  it("tidak menghasilkan error untuk kewajiban penuh yang belum dibayar", () => {
    const errors = validatePaymentRows({
      rows: [{ obligationId: OBLIGATION_A }],
      obligationById: obligations,
      paidByObligation: new Map(),
    });
    expect(errors).toEqual({});
  });

  it("memvalidasi baris ganda dan kunci idempotensi", () => {
    expect(
      savePaymentBatchSchema.safeParse({
        periodId: PERIOD_A,
        idempotencyKey: "kunci-idempotensi-1",
        rows: [{ obligationId: OBLIGATION_A }],
      }).success,
    ).toBe(true);

    expect(
      savePaymentBatchSchema.safeParse({
        periodId: PERIOD_A,
        idempotencyKey: "kunci-idempotensi-1",
        rows: [
          { obligationId: OBLIGATION_A },
          { obligationId: OBLIGATION_A },
        ],
      }).success,
    ).toBe(false);

    expect(
      savePaymentBatchSchema.safeParse({
        periodId: PERIOD_A,
        idempotencyKey: "pendek",
        rows: [{ obligationId: OBLIGATION_A }],
      }).success,
    ).toBe(false);

    expect(
      savePaymentBatchSchema.safeParse({
        periodId: PERIOD_A,
        idempotencyKey: "kunci-idempotensi-1",
        rows: [],
      }).success,
    ).toBe(false);
  });

  it("mewajibkan alasan pembatalan yang tidak kosong dan ID pembayaran valid", () => {
    const validForm = new FormData();
    validForm.set("paymentId", PAYMENT_ID);
    validForm.set("alasan", "  Salah input nominal  ");
    const parsed = parseVoidPaymentForm(validForm);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.alasan).toBe("Salah input nominal");
    }

    const blankReason = new FormData();
    blankReason.set("paymentId", PAYMENT_ID);
    blankReason.set("alasan", "   ");
    expect(parseVoidPaymentForm(blankReason).success).toBe(false);

    const invalidId = new FormData();
    invalidId.set("paymentId", "bukan-uuid");
    invalidId.set("alasan", "Salah input");
    expect(parseVoidPaymentForm(invalidId).success).toBe(false);
  });
});

describe("hash payload dan idempotensi batch", () => {
  const rows = [
    { obligationId: OBLIGATION_A },
    { obligationId: OBLIGATION_B },
  ];

  it("menghasilkan hash yang stabil, tidak bergantung urutan baris, dan berbeda bila kewajiban/periode berubah", () => {
    const base = buildPaymentPayloadHash(PERIOD_A, rows);
    expect(base).toMatch(/^[0-9a-f]{64}$/);
    expect(buildPaymentPayloadHash(PERIOD_A, [...rows].reverse())).toBe(base);
    expect(
      buildPaymentPayloadHash(PERIOD_A, [{ obligationId: OBLIGATION_A }]),
    ).not.toBe(base);
    expect(buildPaymentPayloadHash(PERIOD_B, rows)).not.toBe(base);
  });

  it("mengembalikan hasil idempoten untuk payload sama dan konflik untuk payload berbeda", () => {
    const hash = buildPaymentPayloadHash(PERIOD_A, rows);

    expect(resolveExistingBatch(null, hash)).toBeNull();

    const duplicate = resolveExistingBatch({ payloadHash: hash }, hash);
    expect(duplicate).toMatchObject({
      ok: true,
      idempotent: true,
      savedCount: 0,
    });

    const conflict = resolveExistingBatch(
      { payloadHash: buildPaymentPayloadHash(PERIOD_B, rows) },
      hash,
    );
    expect(conflict).toMatchObject({ ok: false });
  });
});
