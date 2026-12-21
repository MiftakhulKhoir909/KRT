export type HouseholdObligationStatus = "included" | "exempt";

export function parseObligationStatus(value: string): HouseholdObligationStatus {
  if (value === "included" || value === "exempt") return value;
  throw new Error("Status kewajiban tidak dikenal.");
}

export type PaymentDisplayStatus =
  | "belum_bayar"
  | "lunas"
  | "dikecualikan";

export const PAYMENT_STATUS_LABELS: Record<PaymentDisplayStatus, string> = {
  belum_bayar: "Belum Bayar",
  lunas: "Lunas",
  dikecualikan: "Dikecualikan",
};

export interface PaymentDerivationInput {
  status: HouseholdObligationStatus | string;
  nominalKewajiban: number;
  totalDibayar: number;
}

/**
 * Status pembayaran selalu diturunkan dari kewajiban dan total pembayaran sah.
 * Rumah yang dikecualikan bukan tagihan; kewajiban Rp0 yang termasuk tagihan
 * dianggap Lunas karena tidak ada sisa yang perlu dibayar.
 */
export function derivePaymentStatus(
  input: PaymentDerivationInput,
): PaymentDisplayStatus {
  if (!Number.isSafeInteger(input.nominalKewajiban) || input.nominalKewajiban < 0) {
    throw new Error("Nominal kewajiban tidak valid.");
  }
  if (!Number.isSafeInteger(input.totalDibayar) || input.totalDibayar < 0) {
    throw new Error("Total pembayaran tidak valid.");
  }

  if (input.status === "exempt") {
    return "dikecualikan";
  }

  if (input.nominalKewajiban === 0 || input.totalDibayar >= input.nominalKewajiban) {
    return "lunas";
  }

  return "belum_bayar";
}

export function deriveRemainingAmount(input: PaymentDerivationInput): number {
  if (!Number.isSafeInteger(input.nominalKewajiban) || input.nominalKewajiban < 0) {
    throw new Error("Nominal kewajiban tidak valid.");
  }
  if (!Number.isSafeInteger(input.totalDibayar) || input.totalDibayar < 0) {
    throw new Error("Total pembayaran tidak valid.");
  }
  if (input.status === "exempt") return 0;
  return Math.max(0, input.nominalKewajiban - input.totalDibayar);
}

export function canAcceptPayment(input: PaymentDerivationInput): boolean {
  if (input.status === "exempt") return false;
  if (input.nominalKewajiban === 0 || input.totalDibayar > 0) return false;
  return deriveRemainingAmount(input) === input.nominalKewajiban;
}

export function deriveHouseholdSummary(
  rows: readonly PaymentDerivationInput[],
): {
  totalHouseholds: number;
  counts: Record<PaymentDisplayStatus, number>;
  totalKewajiban: number;
  totalDibayar: number;
  totalSisa: number;
} {
  const counts: Record<PaymentDisplayStatus, number> = {
    belum_bayar: 0,
    lunas: 0,
    dikecualikan: 0,
  };
  let totalKewajiban = 0;
  let totalDibayar = 0;
  let totalSisa = 0;

  for (const row of rows) {
    const status = derivePaymentStatus(row);
    counts[status] += 1;

    if (row.status !== "exempt") {
      totalKewajiban += row.nominalKewajiban;
      totalDibayar += row.totalDibayar;
      totalSisa += deriveRemainingAmount(row);
    }
  }

  return {
    totalHouseholds: rows.length,
    counts,
    totalKewajiban,
    totalDibayar,
    totalSisa,
  };
}
