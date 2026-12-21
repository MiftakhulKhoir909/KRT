import { createHash } from "node:crypto";

import type { SavePaymentResult } from "@/features/payments/types";

export interface PaymentValidationObligation {
  id: string;
  status: string;
  nominalKewajiban: number;
}

export function buildPaymentPayloadHash(
  periodId: string,
  rows: readonly { obligationId: string }[],
): string {
  const canonicalRows = [...rows]
    .sort((left, right) => left.obligationId.localeCompare(right.obligationId))
    .map((row) => ({ obligationId: row.obligationId }));
  return createHash("sha256")
    .update(JSON.stringify({ periodId, rows: canonicalRows }))
    .digest("hex");
}

/**
 * Validasi setiap baris terhadap kewajiban dan pembayaran sah yang dihitung
 * ulang dari database. Hasilnya error per baris (kunci = obligationId).
 */
export function validatePaymentRows(input: {
  rows: readonly { obligationId: string }[];
  obligationById: ReadonlyMap<string, PaymentValidationObligation>;
  paidByObligation: ReadonlyMap<string, number>;
}): Record<string, string> {
  const fieldErrors: Record<string, string> = {};

  for (const row of input.rows) {
    const obligation = input.obligationById.get(row.obligationId);
    if (!obligation) {
      fieldErrors[row.obligationId] =
        "Rumah tidak termasuk dalam periode ini.";
      continue;
    }
    if (obligation.status === "exempt") {
      fieldErrors[row.obligationId] =
        "Rumah yang dikecualikan tidak dapat menerima pembayaran.";
      continue;
    }

    if (obligation.nominalKewajiban <= 0) {
      fieldErrors[row.obligationId] = "Kewajiban ini tidak memiliki tagihan penuh.";
      continue;
    }
    const alreadyPaid = input.paidByObligation.get(obligation.id) ?? 0;
    if (alreadyPaid > 0) {
      fieldErrors[row.obligationId] = "Kewajiban rumah ini sudah lunas.";
      continue;
    }
  }

  return fieldErrors;
}

/**
 * Mengembalikan hasil idempoten bila kunci yang sama pernah tersimpan dengan
 * payload identik, atau konflik bila payload berbeda. Null berarti batch baru.
 */
export function resolveExistingBatch(
  existing: { payloadHash: string } | null,
  expectedHash: string,
): SavePaymentResult | null {
  if (!existing) return null;
  if (existing.payloadHash === expectedHash) {
    return {
      ok: true,
      message: "Pembayaran ini sudah tersimpan sebelumnya.",
      savedCount: 0,
      idempotent: true,
    };
  }
  return {
    ok: false,
    message:
      "Kunci idempotensi sudah dipakai untuk data berbeda. Muat ulang halaman lalu coba lagi.",
  };
}
