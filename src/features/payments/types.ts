export type SavePaymentResult =
  | {
      ok: true;
      message: string;
      savedCount: number;
      idempotent: boolean;
    }
  | {
      ok: false;
      message: string;
      fieldErrors?: Record<string, string>;
    };

export type ReviewSubmissionResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

export interface PaymentTableRow {
  obligationId: string;
  householdId: string;
  kodeRumah: string;
  namaKepalaKeluarga: string | null;
  obligationStatus: "included" | "exempt";
  nominalKewajiban: number;
  totalDibayar: number;
  sisa: number;
  paymentStatus: "belum_bayar" | "lunas" | "dikecualikan";
}
