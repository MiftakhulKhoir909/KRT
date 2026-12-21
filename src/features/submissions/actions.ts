"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { collectionPeriods, collectionSubmissions } from "@/db/schema";
import { writeAuditLog } from "@/features/audit/service";
import { calculatePeriodPaymentSummary } from "@/features/payments/summary";
import {
  evaluateReviewDecision,
  parseRejectionReason,
} from "@/features/submissions/policy";
import { requireServerPermission } from "@/server/authorization";

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function redirectWith(
  path: string,
  key: "sukses" | "error",
  value: string,
): never {
  const query = new URLSearchParams({ [key]: value });
  redirect(`${path}?${query.toString()}`);
}

function revalidateSubmissionPaths(submissionId: string) {
  revalidatePath("/dashboard/pengajuan");
  revalidatePath(`/dashboard/pengajuan/${submissionId}`);
  revalidatePath("/dashboard/pemungutan");
}

export async function approveSubmission(submissionId: string): Promise<void> {
  const actor = await requireServerPermission("submissions:review");
  if (!UUID_PATTERN.test(submissionId)) {
    redirectWith("/dashboard/pengajuan", "error", "tidak_ditemukan");
  }
  const detailPath = `/dashboard/pengajuan/${submissionId}`;

  const outcome = await getDb().transaction(async (tx) => {
    const [reference] = await tx
      .select({ periodId: collectionSubmissions.collectionPeriodId })
      .from(collectionSubmissions)
      .where(eq(collectionSubmissions.id, submissionId))
      .limit(1);
    if (!reference) return { ok: false as const, code: "tidak_ditemukan" };

    await tx
      .select({ id: collectionPeriods.id })
      .from(collectionPeriods)
      .where(eq(collectionPeriods.id, reference.periodId))
      .for("update")
      .limit(1);

    const [submission] = await tx
      .select({
        id: collectionSubmissions.id,
        periodId: collectionSubmissions.collectionPeriodId,
        status: collectionSubmissions.status,
        submittedBy: collectionSubmissions.submittedBy,
      })
      .from(collectionSubmissions)
      .where(eq(collectionSubmissions.id, submissionId))
      .for("update")
      .limit(1);
    if (!submission) return { ok: false as const, code: "tidak_ditemukan" };

    const decision = evaluateReviewDecision({
      status: submission.status,
      submittedBy: submission.submittedBy,
      reviewerId: actor.userId,
    });
    if (!decision.ok) {
      return { ok: false as const, code: decision.code };
    }

    const now = new Date();
    await tx
      .update(collectionSubmissions)
      .set({
        status: "approved",
        reviewedBy: actor.userId,
        reviewedAt: now,
        rejectionReason: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(collectionSubmissions.id, submission.id),
          eq(collectionSubmissions.status, "submitted"),
        ),
      );

    const summary = await calculatePeriodPaymentSummary(tx, submission.periodId);
    await writeAuditLog(tx, {
      actorId: actor.userId,
      action: "submission.approved",
      entityType: "collection_submission",
      entityId: submission.id,
      metadata: {
        collectionPeriodId: submission.periodId,
        fromStatus: "submitted",
        toStatus: "approved",
        ringkasan: summary,
      },
    });

    return { ok: true as const, periodId: submission.periodId };
  });

  if (!outcome.ok) {
    redirectWith(detailPath, "error", outcome.code);
  }

  revalidateSubmissionPaths(submissionId);
  revalidatePath(`/dashboard/pemungutan/${outcome.periodId}`);
  redirectWith(detailPath, "sukses", "pengajuan_disetujui");
}

export async function rejectSubmission(
  submissionId: string,
  formData: FormData,
): Promise<void> {
  const actor = await requireServerPermission("submissions:review");
  if (!UUID_PATTERN.test(submissionId)) {
    redirectWith("/dashboard/pengajuan", "error", "tidak_ditemukan");
  }
  const detailPath = `/dashboard/pengajuan/${submissionId}`;

  const reason = parseRejectionReason(formData.get("alasan"));
  if (!reason) {
    redirectWith(detailPath, "error", "alasan_wajib");
  }

  const outcome = await getDb().transaction(async (tx) => {
    const [reference] = await tx
      .select({ periodId: collectionSubmissions.collectionPeriodId })
      .from(collectionSubmissions)
      .where(eq(collectionSubmissions.id, submissionId))
      .limit(1);
    if (!reference) return { ok: false as const, code: "tidak_ditemukan" };

    await tx
      .select({ id: collectionPeriods.id })
      .from(collectionPeriods)
      .where(eq(collectionPeriods.id, reference.periodId))
      .for("update")
      .limit(1);

    const [submission] = await tx
      .select({
        id: collectionSubmissions.id,
        periodId: collectionSubmissions.collectionPeriodId,
        status: collectionSubmissions.status,
        submittedBy: collectionSubmissions.submittedBy,
      })
      .from(collectionSubmissions)
      .where(eq(collectionSubmissions.id, submissionId))
      .for("update")
      .limit(1);
    if (!submission) return { ok: false as const, code: "tidak_ditemukan" };

    const decision = evaluateReviewDecision({
      status: submission.status,
      submittedBy: submission.submittedBy,
      reviewerId: actor.userId,
    });
    if (!decision.ok) {
      return { ok: false as const, code: decision.code };
    }

    const now = new Date();
    await tx
      .update(collectionSubmissions)
      .set({
        status: "rejected",
        reviewedBy: actor.userId,
        reviewedAt: now,
        rejectionReason: reason,
        updatedAt: now,
      })
      .where(
        and(
          eq(collectionSubmissions.id, submission.id),
          eq(collectionSubmissions.status, "submitted"),
        ),
      );

    const summary = await calculatePeriodPaymentSummary(tx, submission.periodId);
    await writeAuditLog(tx, {
      actorId: actor.userId,
      action: "submission.rejected",
      entityType: "collection_submission",
      entityId: submission.id,
      reason,
      metadata: {
        collectionPeriodId: submission.periodId,
        fromStatus: "submitted",
        toStatus: "rejected",
        ringkasan: summary,
      },
    });

    return { ok: true as const, periodId: submission.periodId };
  });

  if (!outcome.ok) {
    redirectWith(detailPath, "error", outcome.code);
  }

  revalidateSubmissionPaths(submissionId);
  revalidatePath(`/dashboard/pemungutan/${outcome.periodId}`);
  redirectWith(detailPath, "sukses", "pengajuan_ditolak");
}
