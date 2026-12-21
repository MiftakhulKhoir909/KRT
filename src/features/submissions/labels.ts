import type { CollectionSubmissionStatus } from "@/db/schema";

export const SUBMISSION_STATUS_LABELS: Record<
  CollectionSubmissionStatus,
  string
> = {
  draft: "Draft — belum diajukan",
  submitted: "Diajukan — menunggu pemeriksaan",
  approved: "Disetujui",
  rejected: "Ditolak — perlu perbaikan",
  settled: "Diselesaikan",
};

export const SUBMISSION_STATUS_SHORT_LABELS: Record<
  CollectionSubmissionStatus,
  string
> = {
  draft: "Draft",
  submitted: "Diajukan",
  approved: "Disetujui",
  rejected: "Ditolak",
  settled: "Diselesaikan",
};

export function submissionStatusLabel(status: string): string {
  return SUBMISSION_STATUS_LABELS[status as CollectionSubmissionStatus] ?? status;
}
