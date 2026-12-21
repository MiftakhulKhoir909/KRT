import "server-only";

import { and, asc, count, desc, eq, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { getDb } from "@/db";
import {
  COLLECTION_SUBMISSION_STATUSES,
  cashTransactions,
  collectionPayments,
  collectionPeriods,
  collectionSettlements,
  collectionSubmissions,
  collectionTypes,
  householdObligations,
  households,
  users,
  type CollectionSubmissionStatus,
} from "@/db/schema";
import { hasPermission } from "@/features/auth/roles";
import {
  deriveHouseholdSummary,
  derivePaymentStatus,
  deriveRemainingAmount,
  parseObligationStatus,
} from "@/features/payments/logic";
import type { PaymentTableRow } from "@/features/payments/types";
import { requireServerPermission } from "@/server/authorization";

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 25;
const creator = alias(users, "submission_creator");
const submitter = alias(users, "submission_submitter");
const reviewer = alias(users, "submission_reviewer");
const recorder = alias(users, "payment_recorder");
const voider = alias(users, "payment_voider");
const settler = alias(users, "submission_settler");

function parseStatus(value?: string): CollectionSubmissionStatus | undefined {
  if (!value) return undefined;
  return (COLLECTION_SUBMISSION_STATUSES as readonly string[]).includes(value)
    ? (value as CollectionSubmissionStatus)
    : undefined;
}

export async function listSubmissions(options: {
  status?: string;
  page?: number;
}) {
  await requireServerPermission("submissions:review");
  const page =
    Number.isSafeInteger(options.page) && (options.page ?? 0) > 0
      ? options.page!
      : 1;
  const status = parseStatus(options.status);
  const where = status ? eq(collectionSubmissions.status, status) : undefined;

  const [rows, totalRows] = await Promise.all([
    getDb()
      .select({
        id: collectionSubmissions.id,
        status: collectionSubmissions.status,
        periodId: collectionSubmissions.collectionPeriodId,
        periodNama: collectionPeriods.nama,
        jenisNama: collectionTypes.nama,
        submittedByNama: submitter.nama,
        submittedAt: collectionSubmissions.submittedAt,
        reviewedByNama: reviewer.nama,
        reviewedAt: collectionSubmissions.reviewedAt,
        rejectionReason: collectionSubmissions.rejectionReason,
        updatedAt: collectionSubmissions.updatedAt,
      })
      .from(collectionSubmissions)
      .innerJoin(
        collectionPeriods,
        eq(collectionSubmissions.collectionPeriodId, collectionPeriods.id),
      )
      .innerJoin(
        collectionTypes,
        eq(collectionPeriods.collectionTypeId, collectionTypes.id),
      )
      .leftJoin(submitter, eq(collectionSubmissions.submittedBy, submitter.id))
      .leftJoin(reviewer, eq(collectionSubmissions.reviewedBy, reviewer.id))
      .where(where)
      .orderBy(desc(collectionSubmissions.updatedAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    getDb()
      .select({ total: count() })
      .from(collectionSubmissions)
      .where(where),
  ]);

  const total = totalRows[0]?.total ?? 0;
  return {
    rows,
    page,
    pageSize: PAGE_SIZE,
    total,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function getSubmissionDetail(id: string) {
  const actor = await requireServerPermission("submissions:review");
  if (!UUID_PATTERN.test(id)) return null;

  const db = getDb();
  const [header] = await db
    .select({
      id: collectionSubmissions.id,
      status: collectionSubmissions.status,
      periodId: collectionSubmissions.collectionPeriodId,
      periodNama: collectionPeriods.nama,
      periodStatus: collectionPeriods.status,
      jenisNama: collectionTypes.nama,
      tanggalMulai: collectionPeriods.tanggalMulai,
      tanggalSelesai: collectionPeriods.tanggalSelesai,
      createdByNama: creator.nama,
      submittedBy: collectionSubmissions.submittedBy,
      submittedByNama: submitter.nama,
      submittedAt: collectionSubmissions.submittedAt,
      reviewedByNama: reviewer.nama,
      reviewedAt: collectionSubmissions.reviewedAt,
      rejectionReason: collectionSubmissions.rejectionReason,
      createdAt: collectionSubmissions.createdAt,
      updatedAt: collectionSubmissions.updatedAt,
    })
    .from(collectionSubmissions)
    .innerJoin(
      collectionPeriods,
      eq(collectionSubmissions.collectionPeriodId, collectionPeriods.id),
    )
    .innerJoin(
      collectionTypes,
      eq(collectionPeriods.collectionTypeId, collectionTypes.id),
    )
    .innerJoin(creator, eq(collectionSubmissions.createdBy, creator.id))
    .leftJoin(submitter, eq(collectionSubmissions.submittedBy, submitter.id))
    .leftJoin(reviewer, eq(collectionSubmissions.reviewedBy, reviewer.id))
    .where(eq(collectionSubmissions.id, id))
    .limit(1);

  if (!header) return null;

  const [obligationRows, paymentRows, settlementRows] = await Promise.all([
    db
      .select({
        obligationId: householdObligations.id,
        householdId: householdObligations.householdId,
        status: householdObligations.status,
        nominalKewajiban: householdObligations.nominalKewajiban,
        kodeRumah: households.kode,
        namaKepalaKeluarga: households.namaKepalaKeluarga,
      })
      .from(householdObligations)
      .innerJoin(households, eq(householdObligations.householdId, households.id))
      .where(eq(householdObligations.collectionPeriodId, header.periodId))
      .orderBy(asc(households.kode)),
    db
      .select({
        id: collectionPayments.id,
        obligationId: collectionPayments.obligationId,
        nominal: collectionPayments.nominal,
        createdAt: collectionPayments.createdAt,
        recordedByNama: recorder.nama,
        voidedAt: collectionPayments.voidedAt,
        voidedByNama: voider.nama,
        alasanPembatalan: collectionPayments.alasanPembatalan,
        kodeRumah: households.kode,
        namaKepalaKeluarga: households.namaKepalaKeluarga,
      })
      .from(collectionPayments)
      .innerJoin(
        householdObligations,
        eq(collectionPayments.obligationId, householdObligations.id),
      )
      .innerJoin(households, eq(householdObligations.householdId, households.id))
      .innerJoin(recorder, eq(collectionPayments.recordedBy, recorder.id))
      .leftJoin(voider, eq(collectionPayments.voidedBy, voider.id))
      .where(eq(householdObligations.collectionPeriodId, header.periodId))
      .orderBy(desc(collectionPayments.createdAt)),
    db
      .select({
        id: collectionSettlements.id,
        amount: collectionSettlements.amount,
        settledAt: collectionSettlements.settledAt,
        settledByNama: settler.nama,
      })
      .from(collectionSettlements)
      .leftJoin(settler, eq(collectionSettlements.settledBy, settler.id))
      .where(eq(collectionSettlements.submissionId, header.id))
      .limit(1),
  ]);

  const settlementRow = settlementRows[0] ?? null;
  let settlementIncome = null;
  if (settlementRow) {
    const [income] = await db
      .select({
        id: cashTransactions.id,
        amount: cashTransactions.amount,
        transactionDate: cashTransactions.transactionDate,
        description: cashTransactions.description,
        isPublic: cashTransactions.isPublic,
        createdAt: cashTransactions.createdAt,
      })
      .from(cashTransactions)
      .where(
        and(
          eq(cashTransactions.settlementId, settlementRow.id),
          isNull(cashTransactions.voidedAt),
        ),
      )
      .limit(1);
    settlementIncome = income ?? null;
  }
  const settlement = settlementRow
    ? { ...settlementRow, income: settlementIncome }
    : null;

  const paidByObligation = new Map<string, number>();
  for (const payment of paymentRows) {
    if (payment.voidedAt) continue;
    paidByObligation.set(
      payment.obligationId,
      (paidByObligation.get(payment.obligationId) ?? 0) + payment.nominal,
    );
  }

  const obligations: PaymentTableRow[] = obligationRows.map((row) => {
    const obligationStatus = parseObligationStatus(row.status);
    const derivationInput = {
      status: obligationStatus,
      nominalKewajiban: row.nominalKewajiban,
      totalDibayar: paidByObligation.get(row.obligationId) ?? 0,
    };
    return {
      obligationId: row.obligationId,
      householdId: row.householdId,
      kodeRumah: row.kodeRumah,
      namaKepalaKeluarga: row.namaKepalaKeluarga,
      obligationStatus,
      nominalKewajiban: row.nominalKewajiban,
      totalDibayar: derivationInput.totalDibayar,
      sisa: deriveRemainingAmount(derivationInput),
      paymentStatus: derivePaymentStatus(derivationInput),
    };
  });

  const summary = deriveHouseholdSummary(
    obligations.map((row) => ({
      status: row.obligationStatus,
      nominalKewajiban: row.nominalKewajiban,
      totalDibayar: row.totalDibayar,
    })),
  );

  const isOwnSubmission =
    header.submittedBy !== null && header.submittedBy === actor.userId;

  return {
    submission: header,
    obligations,
    payments: paymentRows,
    summary,
    settlement,
    canReview: header.status === "submitted" && !isOwnSubmission,
    canSettle: hasPermission(actor.roles, "finance:settle"),
    canManageFinance: hasPermission(actor.roles, "finance:manage"),
    isOwnSubmission,
  };
}
