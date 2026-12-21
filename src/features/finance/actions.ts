"use server";

import { randomUUID } from "node:crypto";

import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb, type Database } from "@/db";
import {
  cashTransactions,
  collectionPayments,
  collectionPeriods,
  collectionSettlements,
  collectionSubmissions,
  householdObligations,
  transactionAttachments,
} from "@/db/schema";
import { writeAuditLog } from "@/features/audit/service";
import { requireServerPermission } from "@/server/authorization";

import {
  ALLOWED_ATTACHMENT_TYPES,
  MAX_ATTACHMENT_BYTES,
  detectAttachmentType,
  isManualCategoryAllowed,
} from "./logic";
import {
  isObjectStorageConfigured,
  deleteOrphanObject,
  uploadPrivateObject,
} from "./storage";
import {
  parseManualCorrectionForm,
  parseManualTransactionForm,
  parsePublicationForm,
  parseSettlementCorrectionForm,
  parseSettlementForm,
  parseVoidTransactionForm,
} from "./schemas";

const UUID_PATTERN =
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function redirectWith(
  path: string,
  key: "sukses" | "error",
  value: string,
): never {
  const query = new URLSearchParams({ [key]: value });
  redirect(`${path}?${query.toString()}`);
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

function revalidateFinancePaths(extraPaths: string[] = []) {
  const paths = [
    "/dashboard/buku-kas",
    "/dashboard/buku-kas/pemasukan",
    "/dashboard/buku-kas/pengeluaran",
    "/dashboard/pengajuan",
    "/dashboard/laporan",
    "/",
    ...extraPaths,
  ];
  for (const path of paths) {
    revalidatePath(path);
  }
}

async function calculateValidCollectionGross(
  tx: Pick<Database, "select">,
  periodId: string,
): Promise<number> {
  const [row] = await tx
    .select({
      total: sql<string>`coalesce(sum(${collectionPayments.nominal}), 0)::text`,
    })
    .from(collectionPayments)
    .innerJoin(
      householdObligations,
      eq(collectionPayments.obligationId, householdObligations.id),
    )
    .where(
      and(
        eq(householdObligations.collectionPeriodId, periodId),
        isNull(collectionPayments.voidedAt),
      ),
    );

  const total = Number(row?.total ?? "0");
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new Error("Total pembayaran sah tidak valid.");
  }
  return total;
}

export async function settleSubmission(
  submissionId: string,
  formData: FormData,
): Promise<void> {
  const actor = await requireServerPermission("finance:settle");
  if (!UUID_PATTERN.test(submissionId)) {
    redirectWith("/dashboard/pengajuan", "error", "tidak_ditemukan");
  }
  const detailPath = `/dashboard/pengajuan/${submissionId}`;

  const parsed = parseSettlementForm(formData);
  if (!parsed.success) {
    redirectWith(detailPath, "error", "validasi");
  }

  let outcome:
    | { ok: true; transactionId: string; periodId: string; amount: number }
    | { ok: false; code: string };

  try {
    outcome = await getDb().transaction(async (tx) => {
      const [reference] = await tx
        .select({ periodId: collectionSubmissions.collectionPeriodId })
        .from(collectionSubmissions)
        .where(eq(collectionSubmissions.id, submissionId))
        .limit(1);
      if (!reference) return { ok: false as const, code: "tidak_ditemukan" };

      const [period] = await tx
        .select({ id: collectionPeriods.id, nama: collectionPeriods.nama })
        .from(collectionPeriods)
        .where(eq(collectionPeriods.id, reference.periodId))
        .for("update")
        .limit(1);
      if (!period) return { ok: false as const, code: "tidak_ditemukan" };

      const [submission] = await tx
        .select({
          id: collectionSubmissions.id,
          status: collectionSubmissions.status,
          periodId: collectionSubmissions.collectionPeriodId,
        })
        .from(collectionSubmissions)
        .where(eq(collectionSubmissions.id, submissionId))
        .for("update")
        .limit(1);
      if (!submission) return { ok: false as const, code: "tidak_ditemukan" };

      if (submission.status === "settled") {
        return { ok: false as const, code: "pengajuan_sudah_diselesaikan" };
      }
      if (submission.status !== "approved") {
        return { ok: false as const, code: "status_pengajuan_tidak_valid" };
      }

      const [existing] = await tx
        .select({ id: collectionSettlements.id })
        .from(collectionSettlements)
        .where(eq(collectionSettlements.submissionId, submission.id))
        .limit(1);
      if (existing) {
        return { ok: false as const, code: "pengajuan_sudah_diselesaikan" };
      }

      const gross = await calculateValidCollectionGross(tx, submission.periodId);
      if (gross <= 0) {
        return { ok: false as const, code: "belum_ada_pembayaran_sah" };
      }

      const [settlement] = await tx
        .insert(collectionSettlements)
        .values({
          submissionId: submission.id,
          collectionPeriodId: submission.periodId,
          amount: gross,
          settledBy: actor.userId,
        })
        .returning({ id: collectionSettlements.id });
      if (!settlement) throw new Error("Penyelesaian gagal dibuat.");

      const description =
        parsed.data.keterangan && parsed.data.keterangan.trim().length > 0
          ? parsed.data.keterangan
          : `Pungutan ${period.nama}`;

      const [transaction] = await tx
        .insert(cashTransactions)
        .values({
          type: "income",
          category: "pungutan_rt",
          amount: gross,
          transactionDate: parsed.data.tanggalTransaksi,
          description,
          settlementId: settlement.id,
          isPublic: parsed.data.isPublic,
          createdBy: actor.userId,
        })
        .returning({ id: cashTransactions.id });
      if (!transaction) throw new Error("Transaksi pemasukan gagal dibuat.");

      const updated = await tx
        .update(collectionSubmissions)
        .set({ status: "settled", updatedAt: new Date() })
        .where(
          and(
            eq(collectionSubmissions.id, submission.id),
            eq(collectionSubmissions.status, "approved"),
          ),
        )
        .returning({ id: collectionSubmissions.id });
      if (updated.length === 0) throw new Error("Status pengajuan gagal diperbarui.");

      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "settlement.created",
        entityType: "collection_settlement",
        entityId: settlement.id,
        metadata: {
          submissionId: submission.id,
          collectionPeriodId: submission.periodId,
          amount: gross,
          transactionId: transaction.id,
          isPublic: parsed.data.isPublic,
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "transaction.created",
        entityType: "cash_transaction",
        entityId: transaction.id,
        metadata: {
          type: "income",
          category: "pungutan_rt",
          amount: gross,
          settlementId: settlement.id,
          isPublic: parsed.data.isPublic,
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "submission.settled",
        entityType: "collection_submission",
        entityId: submission.id,
        metadata: {
          collectionPeriodId: submission.periodId,
          fromStatus: "approved",
          toStatus: "settled",
          settlementId: settlement.id,
          amount: gross,
        },
      });

      return {
        ok: true as const,
        transactionId: transaction.id,
        periodId: submission.periodId,
        amount: gross,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      redirectWith(detailPath, "error", "pengajuan_sudah_diselesaikan");
    }
    console.error(
      "Gagal menyelesaikan pengajuan:",
      error instanceof Error ? error.message : "kesalahan tidak diketahui",
    );
    redirectWith(detailPath, "error", "penyelesaian_gagal");
  }

  if (!outcome.ok) {
    redirectWith(detailPath, "error", outcome.code);
  }

  revalidateFinancePaths([
    detailPath,
    `/dashboard/pemungutan/${outcome.periodId}`,
  ]);
  redirectWith(detailPath, "sukses", "pengajuan_diselesaikan");
}

export async function correctSettlementTransaction(
  transactionId: string,
  formData: FormData,
): Promise<void> {
  const actor = await requireServerPermission("finance:settle");
  if (!UUID_PATTERN.test(transactionId)) {
    redirectWith("/dashboard/buku-kas", "error", "transaksi_tidak_ditemukan");
  }
  const detailPath = `/dashboard/buku-kas/transaksi/${transactionId}`;
  const parsed = parseSettlementCorrectionForm(formData);
  if (!parsed.success) {
    redirectWith(detailPath, "error", "validasi");
  }

  let outcome:
    | { ok: true; newTransactionId: string; submissionId: string }
    | { ok: false; code: string };

  try {
    outcome = await getDb().transaction(async (tx) => {
      const [lookup] = await tx
        .select({ settlementId: cashTransactions.settlementId })
        .from(cashTransactions)
        .where(eq(cashTransactions.id, transactionId))
        .limit(1);
      if (!lookup) return { ok: false as const, code: "transaksi_tidak_ditemukan" };
      if (!lookup.settlementId) {
        return { ok: false as const, code: "bukan_transaksi_pungutan" };
      }

      const [settlementRef] = await tx
        .select({
          submissionId: collectionSettlements.submissionId,
          periodId: collectionSettlements.collectionPeriodId,
        })
        .from(collectionSettlements)
        .where(eq(collectionSettlements.id, lookup.settlementId))
        .limit(1);
      if (!settlementRef) {
        return { ok: false as const, code: "transaksi_tidak_ditemukan" };
      }

      const [period] = await tx
        .select({ id: collectionPeriods.id })
        .from(collectionPeriods)
        .where(eq(collectionPeriods.id, settlementRef.periodId))
        .for("update")
        .limit(1);
      if (!period) return { ok: false as const, code: "transaksi_tidak_ditemukan" };

      const [submission] = await tx
        .select({ id: collectionSubmissions.id })
        .from(collectionSubmissions)
        .where(eq(collectionSubmissions.id, settlementRef.submissionId))
        .for("update")
        .limit(1);
      if (!submission) {
        return { ok: false as const, code: "transaksi_tidak_ditemukan" };
      }

      const [settlement] = await tx
        .select({
          id: collectionSettlements.id,
          amount: collectionSettlements.amount,
          submissionId: collectionSettlements.submissionId,
        })
        .from(collectionSettlements)
        .where(eq(collectionSettlements.id, lookup.settlementId))
        .for("update")
        .limit(1);
      if (!settlement) {
        return { ok: false as const, code: "transaksi_tidak_ditemukan" };
      }

      const [old] = await tx
        .select({
          id: cashTransactions.id,
          type: cashTransactions.type,
          category: cashTransactions.category,
          amount: cashTransactions.amount,
          settlementId: cashTransactions.settlementId,
          isPublic: cashTransactions.isPublic,
          voidedAt: cashTransactions.voidedAt,
        })
        .from(cashTransactions)
        .where(eq(cashTransactions.id, transactionId))
        .for("update")
        .limit(1);
      if (!old || old.settlementId !== settlement.id) {
        return { ok: false as const, code: "transaksi_tidak_ditemukan" };
      }
      if (old.voidedAt) {
        return { ok: false as const, code: "transaksi_sudah_dibatalkan" };
      }

      const gross = await calculateValidCollectionGross(tx, settlementRef.periodId);
      if (gross <= 0) {
        return { ok: false as const, code: "belum_ada_pembayaran_sah" };
      }

      const now = new Date();
      const voided = await tx
        .update(cashTransactions)
        .set({
          voidedAt: now,
          voidedBy: actor.userId,
          voidReason: parsed.data.alasan,
        })
        .where(
          and(
            eq(cashTransactions.id, old.id),
            isNull(cashTransactions.voidedAt),
          ),
        )
        .returning({ id: cashTransactions.id });
      if (voided.length === 0) {
        return { ok: false as const, code: "transaksi_sudah_dibatalkan" };
      }

      const [replacement] = await tx
        .insert(cashTransactions)
        .values({
          type: "income",
          category: "pungutan_rt",
          amount: gross,
          transactionDate: parsed.data.tanggalTransaksi,
          description: parsed.data.description,
          settlementId: settlement.id,
          replacesTransactionId: old.id,
          isPublic: old.isPublic,
          createdBy: actor.userId,
        })
        .returning({ id: cashTransactions.id });
      if (!replacement) throw new Error("Transaksi pengganti gagal dibuat.");

      await tx
        .update(collectionSettlements)
        .set({ amount: gross })
        .where(eq(collectionSettlements.id, settlement.id));

      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "transaction.voided",
        entityType: "cash_transaction",
        entityId: old.id,
        reason: parsed.data.alasan,
        metadata: {
          type: "income",
          category: "pungutan_rt",
          amount: old.amount,
          settlementId: settlement.id,
          replacementTransactionId: replacement.id,
          via: "settlement_correction",
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "transaction.created",
        entityType: "cash_transaction",
        entityId: replacement.id,
        metadata: {
          type: "income",
          category: "pungutan_rt",
          amount: gross,
          settlementId: settlement.id,
          replacesTransactionId: old.id,
          isPublic: old.isPublic,
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "settlement.corrected",
        entityType: "collection_settlement",
        entityId: settlement.id,
        reason: parsed.data.alasan,
        metadata: {
          submissionId: settlement.submissionId,
          fromAmount: settlement.amount,
          toAmount: gross,
          voidedTransactionId: old.id,
          replacementTransactionId: replacement.id,
        },
      });

      return {
        ok: true as const,
        newTransactionId: replacement.id,
        submissionId: settlement.submissionId,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      redirectWith(detailPath, "error", "koreksi_ganda");
    }
    console.error(
      "Gagal mengoreksi transaksi pungutan:",
      error instanceof Error ? error.message : "kesalahan tidak diketahui",
    );
    redirectWith(detailPath, "error", "koreksi_gagal");
  }

  if (!outcome.ok) {
    redirectWith(detailPath, "error", outcome.code);
  }

  revalidateFinancePaths([
    detailPath,
    `/dashboard/buku-kas/transaksi/${outcome.newTransactionId}`,
    `/dashboard/pengajuan/${outcome.submissionId}`,
  ]);
  redirectWith(
    `/dashboard/buku-kas/transaksi/${outcome.newTransactionId}`,
    "sukses",
    "transaksi_dikoreksi",
  );
}

export async function createManualTransaction(formData: FormData): Promise<void> {
  const actor = await requireServerPermission("finance:manage");
  const parsed = parseManualTransactionForm(formData);
  if (!parsed.success) {
    redirectWith("/dashboard/buku-kas", "error", "validasi");
  }

  const { type, category, amount, transactionDate, description } = parsed.data;
  const basePath =
    type === "income"
      ? "/dashboard/buku-kas/pemasukan"
      : "/dashboard/buku-kas/pengeluaran";

  let failed = false;
  try {
    await getDb().transaction(async (tx) => {
      const [inserted] = await tx
        .insert(cashTransactions)
        .values({
          type,
          category,
          amount,
          transactionDate,
          description,
          isPublic: false,
          createdBy: actor.userId,
        })
        .returning({ id: cashTransactions.id });
      if (!inserted) throw new Error("Transaksi gagal dibuat.");

      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "transaction.created",
        entityType: "cash_transaction",
        entityId: inserted.id,
        metadata: {
          type,
          category,
          amount,
          transactionDate,
          isPublic: false,
          via: "manual",
        },
      });
    });
  } catch (error) {
    failed = true;
    console.error(
      "Gagal mencatat transaksi manual:",
      error instanceof Error ? error.message : "kesalahan tidak diketahui",
    );
  }

  if (failed) {
    redirectWith(basePath, "error", "transaksi_gagal_dicatat");
  }

  revalidateFinancePaths();
  redirectWith(basePath, "sukses", "transaksi_dicatat");
}

export async function voidCashTransaction(
  transactionId: string,
  formData: FormData,
): Promise<void> {
  const actor = await requireServerPermission("finance:manage");
  if (!UUID_PATTERN.test(transactionId)) {
    redirectWith("/dashboard/buku-kas", "error", "transaksi_tidak_ditemukan");
  }
  const detailPath = `/dashboard/buku-kas/transaksi/${transactionId}`;
  const parsed = parseVoidTransactionForm(formData);
  if (!parsed.success) {
    redirectWith(detailPath, "error", "alasan_wajib");
  }

  const outcome = await getDb().transaction(async (tx): Promise<string | null> => {
    const [old] = await tx
      .select({
        id: cashTransactions.id,
        type: cashTransactions.type,
        category: cashTransactions.category,
        amount: cashTransactions.amount,
        settlementId: cashTransactions.settlementId,
        voidedAt: cashTransactions.voidedAt,
      })
      .from(cashTransactions)
      .where(eq(cashTransactions.id, transactionId))
      .for("update")
      .limit(1);
    if (!old) return "transaksi_tidak_ditemukan";
    if (old.voidedAt) return "transaksi_sudah_dibatalkan";
    if (old.settlementId !== null) {
      return "transaksi_pungutan_tidak_dapat_dibatalkan";
    }

    const now = new Date();
    const updated = await tx
      .update(cashTransactions)
      .set({
        voidedAt: now,
        voidedBy: actor.userId,
        voidReason: parsed.data.alasan,
      })
      .where(
        and(
          eq(cashTransactions.id, old.id),
          isNull(cashTransactions.voidedAt),
        ),
      )
      .returning({ id: cashTransactions.id });
    if (updated.length === 0) return "transaksi_sudah_dibatalkan";

    await writeAuditLog(tx, {
      actorId: actor.userId,
      action: "transaction.voided",
      entityType: "cash_transaction",
      entityId: old.id,
      reason: parsed.data.alasan,
      metadata: {
        type: old.type,
        category: old.category,
        amount: old.amount,
        via: "void",
      },
    });

    return null;
  });

  if (outcome) {
    redirectWith(detailPath, "error", outcome);
  }

  revalidateFinancePaths([detailPath]);
  redirectWith(detailPath, "sukses", "transaksi_dibatalkan");
}

export async function correctManualTransaction(
  transactionId: string,
  formData: FormData,
): Promise<void> {
  const actor = await requireServerPermission("finance:manage");
  if (!UUID_PATTERN.test(transactionId)) {
    redirectWith("/dashboard/buku-kas", "error", "transaksi_tidak_ditemukan");
  }
  const detailPath = `/dashboard/buku-kas/transaksi/${transactionId}`;
  const parsed = parseManualCorrectionForm(formData);
  if (!parsed.success) {
    redirectWith(detailPath, "error", "validasi");
  }

  let outcome:
    | { ok: true; newTransactionId: string }
    | { ok: false; code: string };

  try {
    outcome = await getDb().transaction(async (tx) => {
      const [old] = await tx
        .select({
          id: cashTransactions.id,
          type: cashTransactions.type,
          category: cashTransactions.category,
          amount: cashTransactions.amount,
          settlementId: cashTransactions.settlementId,
          voidedAt: cashTransactions.voidedAt,
        })
        .from(cashTransactions)
        .where(eq(cashTransactions.id, transactionId))
        .for("update")
        .limit(1);
      if (!old) return { ok: false as const, code: "transaksi_tidak_ditemukan" };
      if (old.settlementId !== null) {
        return { ok: false as const, code: "gunakan_koreksi_pungutan" };
      }
      if (old.voidedAt) {
        return { ok: false as const, code: "transaksi_sudah_dibatalkan" };
      }
      if (old.type !== "income" && old.type !== "expense") {
        throw new Error("Jenis transaksi lama tidak dikenal.");
      }
      if (!isManualCategoryAllowed(old.type, parsed.data.category)) {
        return { ok: false as const, code: "kategori_tidak_sesuai" };
      }

      const now = new Date();
      const voided = await tx
        .update(cashTransactions)
        .set({
          voidedAt: now,
          voidedBy: actor.userId,
          voidReason: parsed.data.alasan,
        })
        .where(
          and(
            eq(cashTransactions.id, old.id),
            isNull(cashTransactions.voidedAt),
          ),
        )
        .returning({ id: cashTransactions.id });
      if (voided.length === 0) {
        return { ok: false as const, code: "transaksi_sudah_dibatalkan" };
      }

      const [replacement] = await tx
        .insert(cashTransactions)
        .values({
          type: old.type,
          category: parsed.data.category,
          amount: parsed.data.amount,
          transactionDate: parsed.data.transactionDate,
          description: parsed.data.description,
          replacesTransactionId: old.id,
          isPublic: false,
          createdBy: actor.userId,
        })
        .returning({ id: cashTransactions.id });
      if (!replacement) throw new Error("Transaksi pengganti gagal dibuat.");

      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "transaction.voided",
        entityType: "cash_transaction",
        entityId: old.id,
        reason: parsed.data.alasan,
        metadata: {
          type: old.type,
          category: old.category,
          amount: old.amount,
          replacementTransactionId: replacement.id,
          via: "manual_correction",
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "transaction.created",
        entityType: "cash_transaction",
        entityId: replacement.id,
        metadata: {
          type: old.type,
          category: parsed.data.category,
          amount: parsed.data.amount,
          replacesTransactionId: old.id,
          isPublic: false,
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "transaction.corrected",
        entityType: "cash_transaction",
        entityId: old.id,
        reason: parsed.data.alasan,
        metadata: {
          replacementTransactionId: replacement.id,
          fromAmount: old.amount,
          toAmount: parsed.data.amount,
          fromCategory: old.category,
          toCategory: parsed.data.category,
        },
      });

      return { ok: true as const, newTransactionId: replacement.id };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      redirectWith(detailPath, "error", "koreksi_ganda");
    }
    console.error(
      "Gagal mengoreksi transaksi manual:",
      error instanceof Error ? error.message : "kesalahan tidak diketahui",
    );
    redirectWith(detailPath, "error", "koreksi_gagal");
  }

  if (!outcome.ok) {
    redirectWith(detailPath, "error", outcome.code);
  }

  revalidateFinancePaths([
    detailPath,
    `/dashboard/buku-kas/transaksi/${outcome.newTransactionId}`,
  ]);
  redirectWith(
    `/dashboard/buku-kas/transaksi/${outcome.newTransactionId}`,
    "sukses",
    "transaksi_dikoreksi",
  );
}

export async function updateTransactionPublication(
  transactionId: string,
  formData: FormData,
): Promise<void> {
  const actor = await requireServerPermission("finance:manage");
  if (!UUID_PATTERN.test(transactionId)) {
    redirectWith("/dashboard/buku-kas", "error", "transaksi_tidak_ditemukan");
  }
  const detailPath = `/dashboard/buku-kas/transaksi/${transactionId}`;
  const parsed = parsePublicationForm(formData);
  if (!parsed.success) {
    redirectWith(detailPath, "error", "validasi");
  }

  const outcome = await getDb().transaction(async (tx): Promise<string | null> => {
    const [transaction] = await tx
      .select({
        id: cashTransactions.id,
        isPublic: cashTransactions.isPublic,
        voidedAt: cashTransactions.voidedAt,
      })
      .from(cashTransactions)
      .where(eq(cashTransactions.id, transactionId))
      .for("update")
      .limit(1);
    if (!transaction) return "transaksi_tidak_ditemukan";
    if (transaction.voidedAt) return "transaksi_sudah_dibatalkan";

    if (transaction.isPublic === parsed.data.isPublic) return null;

    const attachments = await tx
      .select({ id: transactionAttachments.id })
      .from(transactionAttachments)
      .where(eq(transactionAttachments.transactionId, transaction.id));
    const hasProof = attachments.length > 0;

    if (parsed.data.isPublic && hasProof && !parsed.data.konfirmasiBukti) {
      return "konfirmasi_bukti_diperlukan";
    }

    await tx
      .update(cashTransactions)
      .set({ isPublic: parsed.data.isPublic })
      .where(eq(cashTransactions.id, transaction.id));

    await writeAuditLog(tx, {
      actorId: actor.userId,
      action: "transaction.publication_changed",
      entityType: "cash_transaction",
      entityId: transaction.id,
      metadata: {
        fromPublic: transaction.isPublic,
        toPublic: parsed.data.isPublic,
        hasProof,
      },
    });

    return null;
  });

  if (outcome) {
    redirectWith(detailPath, "error", outcome);
  }

  revalidateFinancePaths([detailPath]);
  redirectWith(detailPath, "sukses", "status_publik_diperbarui");
}

export async function uploadTransactionProof(
  transactionId: string,
  formData: FormData,
): Promise<void> {
  const actor = await requireServerPermission("finance:manage");
  if (!UUID_PATTERN.test(transactionId)) {
    redirectWith("/dashboard/buku-kas", "error", "transaksi_tidak_ditemukan");
  }
  const detailPath = `/dashboard/buku-kas/transaksi/${transactionId}`;

  const file = formData.get("bukti");
  if (!file || typeof file === "string") {
    redirectWith(detailPath, "error", "validasi");
  }
  if (file.size <= 0) {
    redirectWith(detailPath, "error", "validasi");
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    redirectWith(detailPath, "error", "ukuran_bukti_terlalu_besar");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length <= 0) {
    redirectWith(detailPath, "error", "validasi");
  }
  if (bytes.length > MAX_ATTACHMENT_BYTES) {
    redirectWith(detailPath, "error", "ukuran_bukti_terlalu_besar");
  }

  const detected = detectAttachmentType(bytes);
  if (!detected) {
    redirectWith(detailPath, "error", "tipe_bukti_tidak_didukung");
  }
  if (!isObjectStorageConfigured()) {
    redirectWith(detailPath, "error", "penyimpanan_belum_siap");
  }

  const [target] = await getDb()
    .select({
      id: cashTransactions.id,
      voidedAt: cashTransactions.voidedAt,
    })
    .from(cashTransactions)
    .where(eq(cashTransactions.id, transactionId))
    .limit(1);
  if (!target) {
    redirectWith("/dashboard/buku-kas", "error", "transaksi_tidak_ditemukan");
  }
  if (target.voidedAt) {
    redirectWith(detailPath, "error", "transaksi_sudah_dibatalkan");
  }

  const sanitizedName =
    file.name
      .replace(/[\\/]/g, "_")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 255) || `bukti.${ALLOWED_ATTACHMENT_TYPES[detected]}`;
  const storageKey = `bukti/${transactionId}/${randomUUID()}.${ALLOWED_ATTACHMENT_TYPES[detected]}`;

  try {
    await uploadPrivateObject({
      key: storageKey,
      body: bytes,
      contentType: detected,
    });
  } catch (error) {
    console.error(
      "Gagal mengunggah bukti ke penyimpanan:",
      error instanceof Error ? error.message : "kesalahan tidak diketahui",
    );
    redirectWith(detailPath, "error", "bukti_gagal_diunggah");
  }

  let failureCode: string | null = null;
  let unexpectedFailure = false;
  try {
    await getDb().transaction(async (tx) => {
      const [locked] = await tx
        .select({
          id: cashTransactions.id,
          voidedAt: cashTransactions.voidedAt,
        })
        .from(cashTransactions)
        .where(eq(cashTransactions.id, transactionId))
        .for("update")
        .limit(1);
      if (!locked) {
        failureCode = "transaksi_tidak_ditemukan";
        return;
      }
      if (locked.voidedAt) {
        failureCode = "transaksi_sudah_dibatalkan";
        return;
      }

      const [attachment] = await tx
        .insert(transactionAttachments)
        .values({
          transactionId: locked.id,
          fileName: sanitizedName,
          contentType: detected,
          sizeBytes: bytes.length,
          storageKey,
          uploadedBy: actor.userId,
        })
        .returning({ id: transactionAttachments.id });
      if (!attachment) throw new Error("Metadata bukti gagal dibuat.");

      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "attachment.uploaded",
        entityType: "transaction_attachment",
        entityId: attachment.id,
        metadata: {
          transactionId: locked.id,
          fileName: sanitizedName,
          contentType: detected,
          sizeBytes: bytes.length,
        },
      });
    });
  } catch (error) {
    unexpectedFailure = true;
    console.error(
      "Gagal menyimpan metadata bukti:",
      error instanceof Error ? error.message : "kesalahan tidak diketahui",
    );
  }

  if (unexpectedFailure || failureCode) {
    await deleteOrphanObject(storageKey);
    redirectWith(
      detailPath,
      "error",
      failureCode ?? "bukti_gagal_diunggah",
    );
  }

  revalidateFinancePaths([detailPath]);
  redirectWith(detailPath, "sukses", "bukti_diunggah");
}
