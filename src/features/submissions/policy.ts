import type { CollectionSubmissionStatus } from "@/db/schema";

export type SubmissionStatusInput =
  | CollectionSubmissionStatus
  | string
  | null
  | undefined;

/**
 * Data pembayaran hanya dapat diubah ketika belum ada pengajuan, masih draft,
 * atau dikembalikan (rejected) untuk diperbaiki.
 */
export function canEditPaymentsForSubmission(
  status: SubmissionStatusInput,
): boolean {
  return !status || status === "draft" || status === "rejected";
}

/**
 * Hasil pungutan dapat diajukan/diajukan ulang saat belum ada pengajuan,
 * masih draft, atau berstatus rejected.
 */
export function canSubmitCollectionResult(
  status: SubmissionStatusInput,
): boolean {
  return !status || status === "draft" || status === "rejected";
}

export function canAddObligation(status: SubmissionStatusInput): boolean {
  return !(
    status === "submitted" ||
    status === "approved" ||
    status === "settled"
  );
}

export type ReviewDecision =
  | { ok: true }
  | { ok: false; code: "pengajuan_tidak_valid" | "pengajuan_sendiri" };

export function evaluateReviewDecision(input: {
  status: string;
  submittedBy: string | null;
  reviewerId: string;
}): ReviewDecision {
  if (input.status !== "submitted" || input.submittedBy === null) {
    return { ok: false, code: "pengajuan_tidak_valid" };
  }
  if (input.submittedBy === input.reviewerId) {
    return { ok: false, code: "pengajuan_sendiri" };
  }
  return { ok: true };
}

export function parseRejectionReason(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const reason = value.trim();
  if (reason.length === 0 || reason.length > 500) return null;
  return reason;
}

/**
 * Periode aktif boleh ditutup bila tidak ada pengajuan yang sedang diperiksa
 * atau ditolak, dan tidak ada pembayaran sah yang belum disetujui.
 */
export function canClosePeriod(input: {
  submissionStatus: SubmissionStatusInput;
  validPaymentCount: number;
}): boolean {
  if (
    input.submissionStatus === "submitted" ||
    input.submissionStatus === "rejected"
  ) {
    return false;
  }

  const approved =
    input.submissionStatus === "approved" ||
    input.submissionStatus === "settled";

  if (!approved && input.validPaymentCount > 0) {
    return false;
  }

  return true;
}
