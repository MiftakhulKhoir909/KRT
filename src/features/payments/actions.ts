"use server";

import { createHash } from "node:crypto";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import {
  collectionAssignments,
  collectionPaymentBatches,
  collectionPayments,
  collectionPeriods,
  collectionSubmissions,
  householdObligations,
  households,
} from "@/db/schema";
import { writeAuditLog } from "@/features/audit/service";
import { canProcessCollectionPeriod } from "@/features/collections/access";
import {
  buildPaymentPayloadHash,
  resolveExistingBatch,
  validatePaymentRows,
} from "@/features/payments/payload";
import { parseVoidPaymentForm, savePaymentBatchSchema } from "@/features/payments/schemas";
import { calculatePeriodPaymentSummary } from "@/features/payments/summary";
import type { SavePaymentResult } from "@/features/payments/types";
import {
  canEditPaymentsForSubmission,
  canSubmitCollectionResult,
} from "@/features/submissions/policy";
import { requireServerPermission } from "@/server/authorization";

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

function redirectWith(
  path: string,
  key: "sukses" | "error",
  value: string,
): never {
  const query = new URLSearchParams({ [key]: value });
  redirect(`${path}?${query.toString()}`);
}

function revalidatePaymentPaths(periodId: string) {
  revalidatePath("/dashboard/pemungutan");
  revalidatePath(`/dashboard/pemungutan/${periodId}`);
  revalidatePath("/dashboard/pengajuan");
  revalidatePath("/dashboard/pengajuan/[id]", "page");
}

async function findExistingBatchResult(
  actorId: string,
  idempotencyKey: string,
  expectedHash: string,
): Promise<SavePaymentResult | null> {
  const [existing] = await getDb()
    .select({ payloadHash: collectionPaymentBatches.payloadHash })
    .from(collectionPaymentBatches)
    .where(
      and(
        eq(collectionPaymentBatches.recordedBy, actorId),
        eq(collectionPaymentBatches.idempotencyKey, idempotencyKey),
      ),
    )
    .limit(1);

  return resolveExistingBatch(existing ?? null, expectedHash);
}

interface MatrixBatchExpectation {
  idempotencyKey: string;
  payloadHash: string;
}

/**
 * Satu aksi "Simpan Semua" dapat mencakup beberapa periode, sedangkan
 * idempotency_key unik per aktor. Kunci batch tiap periode diturunkan secara
 * deterministik dari kunci permintaan dan id periode (maksimal 100 karakter).
 */
function matrixPeriodIdempotencyKey(
  idempotencyKey: string,
  periodId: string,
): string {
  const digest = createHash("sha256")
    .update(`${idempotencyKey}\u0000${periodId}`)
    .digest("hex");
  return `matrix:${digest.slice(0, 57)}`;
}

function resolveExistingMatrixBatches(
  existing: readonly { idempotencyKey: string; payloadHash: string }[],
  expectations: readonly MatrixBatchExpectation[],
): SavePaymentResult | null {
  if (existing.length === 0) return null;

  const payloadHashByKey = new Map(
    existing.map((batch) => [batch.idempotencyKey, batch.payloadHash]),
  );
  const allPeriodsMatch = expectations.every(
    (expectation) =>
      payloadHashByKey.get(expectation.idempotencyKey) === expectation.payloadHash,
  );

  if (allPeriodsMatch) {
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

export async function saveCollectionMatrix(input: unknown): Promise<SavePaymentResult> {
  const actor = await requireServerPermission("payments:record");
  const { saveCollectionMatrixSchema } = await import("@/features/payments/schemas");
  const parsed = saveCollectionMatrixSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data pembayaran tidak valid." };
  }

  const { typeId, idempotencyKey, obligationIds } = parsed.data;
  const expectedHash = buildPaymentPayloadHash(typeId, obligationIds.map((obligationId) => ({ obligationId })));
  let expectations: MatrixBatchExpectation[] = [];

  try {
    return await getDb().transaction(async (tx) => {
      const obligations = await tx.select({
        id: householdObligations.id,
        householdId: householdObligations.householdId,
        collectionPeriodId: householdObligations.collectionPeriodId,
        status: householdObligations.status,
        nominalKewajiban: householdObligations.nominalKewajiban,
      }).from(householdObligations)
        .innerJoin(collectionPeriods, eq(householdObligations.collectionPeriodId, collectionPeriods.id))
        .where(and(inArray(householdObligations.id, obligationIds), eq(collectionPeriods.collectionTypeId, typeId)))
        .for("update");

      if (obligations.length !== obligationIds.length) {
        return { ok: false, message: "Ada kewajiban yang tidak terdaftar pada iuran ini." };
      }

      const periodIds = [...new Set(obligations.map((row) => row.collectionPeriodId))];
      expectations = periodIds.map((periodId) => ({
        idempotencyKey: matrixPeriodIdempotencyKey(idempotencyKey, periodId),
        payloadHash: expectedHash,
      }));

      const periods = await tx.select({ id: collectionPeriods.id, status: collectionPeriods.status })
        .from(collectionPeriods).where(inArray(collectionPeriods.id, periodIds)).for("update");
      const periodById = new Map(periods.map((period) => [period.id, period.status]));

      const existingBatches = await tx
        .select({
          idempotencyKey: collectionPaymentBatches.idempotencyKey,
          payloadHash: collectionPaymentBatches.payloadHash,
        })
        .from(collectionPaymentBatches)
        .where(
          and(
            eq(collectionPaymentBatches.recordedBy, actor.userId),
            inArray(
              collectionPaymentBatches.idempotencyKey,
              expectations.map((expectation) => expectation.idempotencyKey),
            ),
          ),
        );
      const existingResult = resolveExistingMatrixBatches(
        existingBatches,
        expectations,
      );
      if (existingResult) return existingResult;

      const fieldErrors: Record<string, string> = {};
      for (const obligation of obligations) {
        if (obligation.status === "exempt") fieldErrors[obligation.id] = "Rumah dikecualikan.";
        if (obligation.nominalKewajiban <= 0) fieldErrors[obligation.id] = "Nominal kewajiban tidak valid.";
        if (periodById.get(obligation.collectionPeriodId) !== "active") fieldErrors[obligation.id] = "Periode tidak aktif atau terkunci.";

        const [submission] = await tx.select({ status: collectionSubmissions.status })
          .from(collectionSubmissions).where(eq(collectionSubmissions.collectionPeriodId, obligation.collectionPeriodId)).limit(1);
        if (submission && ["submitted", "approved", "settled"].includes(submission.status)) {
          fieldErrors[obligation.id] = "Periode sedang diperiksa atau sudah terkunci.";
        }

        const [assignment] = await tx.select({ id: collectionAssignments.id }).from(collectionAssignments)
          .where(and(eq(collectionAssignments.collectionPeriodId, obligation.collectionPeriodId), eq(collectionAssignments.userId, actor.userId), isNull(collectionAssignments.revokedAt))).limit(1);
        if (!assignment && !actor.roles.includes("SUPER_ADMIN")) fieldErrors[obligation.id] = "Anda tidak ditugaskan pada periode ini.";

        const [existingPayment] = await tx.select({ id: collectionPayments.id }).from(collectionPayments)
          .where(and(eq(collectionPayments.obligationId, obligation.id), isNull(collectionPayments.voidedAt))).limit(1);
        if (existingPayment) fieldErrors[obligation.id] = "Kewajiban sudah lunas.";
      }
      if (Object.keys(fieldErrors).length > 0) return { ok: false, message: "Ada sel yang tidak valid. Tidak ada pembayaran tersimpan.", fieldErrors };

      const createdBatchIds: string[] = [];
      let savedCount = 0;
      for (const periodId of periodIds) {
        const periodObligations = obligations.filter((row) => row.collectionPeriodId === periodId);
        const [batch] = await tx.insert(collectionPaymentBatches).values({
          collectionPeriodId: periodId,
          recordedBy: actor.userId,
          idempotencyKey: matrixPeriodIdempotencyKey(idempotencyKey, periodId),
          payloadHash: expectedHash,
        }).returning({ id: collectionPaymentBatches.id });
        if (!batch) throw new Error("Batch pembayaran gagal dibuat.");
        createdBatchIds.push(batch.id);

        let [submission] = await tx.select({ id: collectionSubmissions.id }).from(collectionSubmissions)
          .where(eq(collectionSubmissions.collectionPeriodId, periodId)).limit(1);
        if (!submission) {
          const [created] = await tx.insert(collectionSubmissions).values({ collectionPeriodId: periodId, status: "draft", createdBy: actor.userId }).returning({ id: collectionSubmissions.id });
          submission = created;
        }

        const payments = await tx.insert(collectionPayments).values(periodObligations.map((obligation) => ({
          obligationId: obligation.id,
          batchId: batch.id,
          recordedBy: actor.userId,
          nominal: obligation.nominalKewajiban,
        }))).returning({ id: collectionPayments.id, obligationId: collectionPayments.obligationId, nominal: collectionPayments.nominal });
        savedCount += payments.length;

        for (const payment of payments) {
          await writeAuditLog(tx, {
            actorId: actor.userId,
            action: "payment.created_full",
            entityType: "collection_payment",
            entityId: payment.id,
            metadata: { collectionPeriodId: periodId, collectionSubmissionId: submission?.id, obligationId: payment.obligationId, nominal: payment.nominal, batchId: batch.id, paymentMode: "full" },
          });
        }
      }

      revalidatePath("/dashboard/pemungutan");
      revalidatePath("/dashboard/pungutan");
      return { ok: true, message: `${savedCount} pembayaran penuh berhasil disimpan.`, savedCount, idempotent: false };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      if (expectations.length > 0) {
        const existingBatches = await getDb()
          .select({
            idempotencyKey: collectionPaymentBatches.idempotencyKey,
            payloadHash: collectionPaymentBatches.payloadHash,
          })
          .from(collectionPaymentBatches)
          .where(
            and(
              eq(collectionPaymentBatches.recordedBy, actor.userId),
              inArray(
                collectionPaymentBatches.idempotencyKey,
                expectations.map((expectation) => expectation.idempotencyKey),
              ),
            ),
          );
        const existingResult = resolveExistingMatrixBatches(
          existingBatches,
          expectations,
        );
        if (existingResult) return existingResult;
      }
      return {
        ok: false,
        message:
          "Pembayaran gagal disimpan karena bentrok dengan data lain. Muat ulang halaman lalu coba lagi.",
      };
    }
    console.error(
      "Gagal menyimpan pembayaran matrix:",
      error instanceof Error ? error.message : error,
    );
    return {
      ok: false,
      message: "Pembayaran gagal disimpan. Tidak ada perubahan yang disimpan; silakan coba lagi.",
    };
  }
}

export async function savePaymentBatch(input: unknown): Promise<SavePaymentResult> {
  const actor = await requireServerPermission("payments:record");
  const parsed = savePaymentBatchSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Data pembayaran belum valid. Periksa kembali isian.",
    };
  }

  const { periodId, idempotencyKey, rows } = parsed.data;
  const expectedHash = buildPaymentPayloadHash(periodId, rows);
  const obligationIds = rows.map((row) => row.obligationId);

  try {
    return await getDb().transaction(async (tx) => {
      // Kunci periode menyerialkan seluruh perubahan pembayaran/pengajuan.
      const [period] = await tx
        .select({ id: collectionPeriods.id, status: collectionPeriods.status })
        .from(collectionPeriods)
        .where(eq(collectionPeriods.id, periodId))
        .for("update")
        .limit(1);

      if (!period) {
        return { ok: false, message: "Periode pungutan tidak ditemukan." };
      }

      if (!(await canProcessCollectionPeriod(tx, actor, periodId))) {
        return {
          ok: false,
          message: "Anda tidak ditugaskan sebagai petugas aktif pada periode ini.",
        };
      }

      const [existingBatch] = await tx
        .select({ payloadHash: collectionPaymentBatches.payloadHash })
        .from(collectionPaymentBatches)
        .where(
          and(
            eq(collectionPaymentBatches.recordedBy, actor.userId),
            eq(collectionPaymentBatches.idempotencyKey, idempotencyKey),
          ),
        )
        .limit(1);

      const existingResult = resolveExistingBatch(
        existingBatch ?? null,
        expectedHash,
      );
      if (existingResult) return existingResult;

      if (period.status !== "active") {
        return {
          ok: false,
          message: "Pembayaran hanya dapat dicatat pada periode berstatus Aktif.",
        };
      }

      const [submission] = await tx
        .select({
          id: collectionSubmissions.id,
          status: collectionSubmissions.status,
        })
        .from(collectionSubmissions)
        .where(eq(collectionSubmissions.collectionPeriodId, periodId))
        .for("update")
        .limit(1);

      if (!canEditPaymentsForSubmission(submission?.status)) {
        return {
          ok: false,
          message:
            "Data pembayaran terkunci karena pengajuan sedang diperiksa atau sudah disetujui.",
        };
      }

      const obligationRows = await tx
        .select({
          id: householdObligations.id,
          householdId: householdObligations.householdId,
          status: householdObligations.status,
          nominalKewajiban: householdObligations.nominalKewajiban,
          kodeRumah: households.kode,
        })
        .from(householdObligations)
        .innerJoin(households, eq(householdObligations.householdId, households.id))
        .where(
          and(
            eq(householdObligations.collectionPeriodId, periodId),
            inArray(householdObligations.id, obligationIds),
          ),
        );
      const obligationById = new Map(
        obligationRows.map((obligation) => [obligation.id, obligation]),
      );

      const paidRows = await tx
        .select({
          obligationId: collectionPayments.obligationId,
          total: sql<string>`coalesce(sum(${collectionPayments.nominal}), 0)`,
        })
        .from(collectionPayments)
        .where(
          and(
            inArray(collectionPayments.obligationId, obligationIds),
            isNull(collectionPayments.voidedAt),
          ),
        )
        .groupBy(collectionPayments.obligationId);
      const paidByObligation = new Map(
        paidRows.map((row) => [row.obligationId, Number(row.total)]),
      );

      const fieldErrors = validatePaymentRows({
        rows,
        obligationById,
        paidByObligation,
      });

      if (Object.keys(fieldErrors).length > 0) {
        return {
          ok: false,
          message: "Periksa kembali nominal pembayaran pada baris yang ditandai.",
          fieldErrors,
        };
      }

      const [batch] = await tx
        .insert(collectionPaymentBatches)
        .values({
          collectionPeriodId: periodId,
          recordedBy: actor.userId,
          idempotencyKey,
          payloadHash: expectedHash,
        })
        .returning({ id: collectionPaymentBatches.id });
      if (!batch) throw new Error("Batch pembayaran gagal dibuat.");

      let submissionId = submission?.id;
      if (!submission) {
        const [createdSubmission] = await tx
          .insert(collectionSubmissions)
          .values({
            collectionPeriodId: periodId,
            status: "draft",
            createdBy: actor.userId,
          })
          .returning({ id: collectionSubmissions.id });
        if (!createdSubmission) throw new Error("Pengajuan draft gagal dibuat.");
        submissionId = createdSubmission.id;

        await writeAuditLog(tx, {
          actorId: actor.userId,
          action: "submission.draft_created",
          entityType: "collection_submission",
          entityId: submissionId,
          metadata: {
            collectionPeriodId: periodId,
            fromStatus: null,
            toStatus: "draft",
          },
        });
      } else {
        await tx
          .update(collectionSubmissions)
          .set({ updatedAt: new Date() })
          .where(eq(collectionSubmissions.id, submission.id));
      }

      const insertedPayments = await tx
        .insert(collectionPayments)
        .values(
          rows.map((row) => {
            const obligation = obligationById.get(row.obligationId);
            if (!obligation) throw new Error("Kewajiban tidak ditemukan.");
            return {
              obligationId: row.obligationId,
              batchId: batch.id,
              recordedBy: actor.userId,
              nominal: obligation.nominalKewajiban,
            };
          }),
        )
        .returning({
          id: collectionPayments.id,
          obligationId: collectionPayments.obligationId,
          nominal: collectionPayments.nominal,
        });

      for (const payment of insertedPayments) {
        const obligation = obligationById.get(payment.obligationId);
        await writeAuditLog(tx, {
          actorId: actor.userId,
          action: "payment.created",
          entityType: "collection_payment",
          entityId: payment.id,
          metadata: {
            collectionPeriodId: periodId,
            collectionSubmissionId: submissionId,
            obligationId: payment.obligationId,
            householdId: obligation?.householdId,
            kodeRumah: obligation?.kodeRumah,
            nominal: payment.nominal,
            batchId: batch.id,
          },
        });
      }

      return {
        ok: true,
        message: `${insertedPayments.length} pembayaran berhasil disimpan.`,
        savedCount: insertedPayments.length,
        idempotent: false,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const existingResult = await findExistingBatchResult(
        actor.userId,
        idempotencyKey,
        expectedHash,
      );
      if (existingResult) return existingResult;
    }
    console.error("Gagal menyimpan batch pembayaran:", error instanceof Error ? error.message : error);
    return {
      ok: false,
      message: "Pembayaran gagal disimpan. Tidak ada perubahan yang disimpan; silakan coba lagi.",
    };
  }
}

export async function voidPayment(formData: FormData): Promise<void> {
  const actor = await requireServerPermission("payments:record");
  const rawPaymentId = formData.get("paymentId");
  if (typeof rawPaymentId !== "string" || !UUID_PATTERN.test(rawPaymentId)) {
    redirectWith("/dashboard/pemungutan", "error", "pembayaran_tidak_ditemukan");
  }
  const parsed = parseVoidPaymentForm(formData);
  if (!parsed.success) {
    redirectWith("/dashboard/pemungutan", "error", "alasan_wajib");
  }

  const [found] = await getDb()
    .select({ periodId: householdObligations.collectionPeriodId })
    .from(collectionPayments)
    .innerJoin(
      householdObligations,
      eq(collectionPayments.obligationId, householdObligations.id),
    )
    .where(eq(collectionPayments.id, parsed.data.paymentId))
    .limit(1);

  if (!found) {
    redirectWith("/dashboard/pemungutan", "error", "pembayaran_tidak_ditemukan");
  }

  const periodPath = `/dashboard/pemungutan/${found.periodId}`;
  const { paymentId, alasan } = parsed.data;

  const errorCode = await getDb().transaction(async (tx) => {
    const [period] = await tx
      .select({ id: collectionPeriods.id, status: collectionPeriods.status })
      .from(collectionPeriods)
      .where(eq(collectionPeriods.id, found.periodId))
      .for("update")
      .limit(1);
    if (!period) return "pembayaran_tidak_ditemukan";

    if (!(await canProcessCollectionPeriod(tx, actor, period.id))) {
      return "bukan_petugas_periode";
    }

    if (period.status !== "active") {
      return "periode_belum_aktif";
    }

    const [submission] = await tx
      .select({
        id: collectionSubmissions.id,
        status: collectionSubmissions.status,
      })
      .from(collectionSubmissions)
      .where(eq(collectionSubmissions.collectionPeriodId, period.id))
      .for("update")
      .limit(1);

    if (!canEditPaymentsForSubmission(submission?.status)) {
      return "pengajuan_terkunci";
    }

    const [payment] = await tx
      .select({
        id: collectionPayments.id,
        obligationId: collectionPayments.obligationId,
        batchId: collectionPayments.batchId,
        nominal: collectionPayments.nominal,
        voidedAt: collectionPayments.voidedAt,
      })
      .from(collectionPayments)
      .where(eq(collectionPayments.id, paymentId))
      .for("update")
      .limit(1);
    if (!payment) return "pembayaran_tidak_ditemukan";

    const [obligation] = await tx
      .select({ periodId: householdObligations.collectionPeriodId })
      .from(householdObligations)
      .where(eq(householdObligations.id, payment.obligationId))
      .limit(1);
    if (!obligation || obligation.periodId !== period.id) {
      return "pembayaran_tidak_ditemukan";
    }

    if (payment.voidedAt) return "pembayaran_sudah_dibatalkan";

    const now = new Date();
    const updated = await tx
      .update(collectionPayments)
      .set({
        voidedAt: now,
        voidedBy: actor.userId,
        alasanPembatalan: alasan,
      })
      .where(
        and(
          eq(collectionPayments.id, payment.id),
          isNull(collectionPayments.voidedAt),
        ),
      )
      .returning({ id: collectionPayments.id });
    if (updated.length === 0) return "pembayaran_sudah_dibatalkan";

    await writeAuditLog(tx, {
      actorId: actor.userId,
      action: "payment.voided",
      entityType: "collection_payment",
      entityId: payment.id,
      reason: alasan,
      metadata: {
        collectionPeriodId: period.id,
        collectionSubmissionId: submission?.id ?? null,
        obligationId: payment.obligationId,
        nominal: payment.nominal,
        batchId: payment.batchId,
      },
    });

    return null;
  });

  if (errorCode) {
    redirectWith(periodPath, "error", errorCode);
  }

  revalidatePaymentPaths(found.periodId);
  revalidatePath(periodPath);
  redirectWith(periodPath, "sukses", "pembayaran_dibatalkan");
}

export async function submitCollectionResult(periodId: string): Promise<void> {
  const actor = await requireServerPermission("payments:record");
  if (!UUID_PATTERN.test(periodId)) {
    redirectWith("/dashboard/pemungutan", "error", "tidak_ditemukan");
  }

  const periodPath = `/dashboard/pemungutan/${periodId}`;
  const outcome = await getDb().transaction(async (tx) => {
    const [period] = await tx
      .select({ id: collectionPeriods.id, status: collectionPeriods.status })
      .from(collectionPeriods)
      .where(eq(collectionPeriods.id, periodId))
      .for("update")
      .limit(1);
    if (!period) return { ok: false as const, code: "tidak_ditemukan" };

    if (!(await canProcessCollectionPeriod(tx, actor, periodId))) {
      return { ok: false as const, code: "bukan_petugas_periode" };
    }

    if (period.status !== "active") {
      return { ok: false as const, code: "pengajuan_belum_aktif" };
    }

    const [submission] = await tx
      .select({
        id: collectionSubmissions.id,
        status: collectionSubmissions.status,
        submittedBy: collectionSubmissions.submittedBy,
      })
      .from(collectionSubmissions)
      .where(eq(collectionSubmissions.collectionPeriodId, periodId))
      .for("update")
      .limit(1);

    if (submission?.status === "submitted" && submission.submittedBy === actor.userId) {
      return { ok: true as const };
    }

    if (!canSubmitCollectionResult(submission?.status)) {
      return { ok: false as const, code: "pengajuan_sudah_berjalan" };
    }

    const summary = await calculatePeriodPaymentSummary(tx, periodId);
    if (summary.totalHouseholds === 0) {
      return { ok: false as const, code: "belum_ada_kewajiban" };
    }

    const now = new Date();
    let submissionId = submission?.id;
    const fromStatus = submission?.status ?? null;

    if (!submission) {
      const [created] = await tx
        .insert(collectionSubmissions)
        .values({
          collectionPeriodId: periodId,
          status: "submitted",
          createdBy: actor.userId,
          submittedBy: actor.userId,
          submittedAt: now,
        })
        .returning({ id: collectionSubmissions.id });
      if (!created) throw new Error("Pengajuan gagal dibuat.");
      submissionId = created.id;
    } else {
      await tx
        .update(collectionSubmissions)
        .set({
          status: "submitted",
          submittedBy: actor.userId,
          submittedAt: now,
          reviewedBy: null,
          reviewedAt: null,
          rejectionReason: null,
          updatedAt: now,
        })
        .where(eq(collectionSubmissions.id, submission.id));
    }

    await writeAuditLog(tx, {
      actorId: actor.userId,
      action:
        fromStatus === "rejected"
          ? "submission.resubmitted"
          : "submission.submitted",
      entityType: "collection_submission",
      entityId: submissionId!,
      metadata: {
        collectionPeriodId: periodId,
        fromStatus,
        toStatus: "submitted",
        ringkasan: summary,
      },
    });

    return { ok: true as const };
  });

  if (!outcome.ok) {
    redirectWith(periodPath, "error", outcome.code);
  }

  revalidatePaymentPaths(periodId);
  redirectWith(periodPath, "sukses", "pengajuan_dikirim");
}
