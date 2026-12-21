import "server-only";

import { and, asc, desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { getDb } from "@/db";
import {
  collectionAssignments,
  collectionPayments,
  collectionPeriods,
  collectionSubmissions,
  collectionTypes,
  householdObligations,
  households,
  users,
} from "@/db/schema";
import { canProcessCollectionPeriod } from "@/features/collections/access";
import {
  deriveHouseholdSummary,
  derivePaymentStatus,
  deriveRemainingAmount,
  parseObligationStatus,
} from "@/features/payments/logic";
import type { PaymentTableRow } from "@/features/payments/types";
import { canEditPaymentsForSubmission } from "@/features/submissions/policy";
import { requireServerPermission } from "@/server/authorization";

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const recorder = alias(users, "payment_recorder");
const voider = alias(users, "payment_voider");

export async function listPaymentCollectionTypes() {
  const actor = await requireServerPermission("payments:record");
  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");

  const accessFilter = isSuperAdmin
    ? undefined
    : sql`exists (select 1 from collection_assignments a where a.collection_period_id = ${collectionPeriods.id} and a.user_id = ${actor.userId} and a.revoked_at is null)`;

  const filters = [
    eq(collectionTypes.isActive, true),
    eq(collectionPeriods.status, "active"),
  ];
  if (accessFilter) filters.push(accessFilter);

  return getDb()
    .selectDistinct({
      id: collectionTypes.id,
      nama: collectionTypes.nama,
      deskripsi: collectionTypes.deskripsi,
    })
    .from(collectionTypes)
    .innerJoin(
      collectionPeriods,
      eq(collectionPeriods.collectionTypeId, collectionTypes.id),
    )
    .where(and(...filters))
    .orderBy(asc(collectionTypes.nama));
}

export async function getPaymentTypePeriods(typeId: string) {
  const actor = await requireServerPermission("payments:record");
  if (!UUID_PATTERN.test(typeId)) return null;

  const [type] = await getDb()
    .select({
      id: collectionTypes.id,
      nama: collectionTypes.nama,
      deskripsi: collectionTypes.deskripsi,
    })
    .from(collectionTypes)
    .where(and(eq(collectionTypes.id, typeId), eq(collectionTypes.isActive, true)))
    .limit(1);
  if (!type) return null;

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const accessFilter = isSuperAdmin
    ? undefined
    : sql`exists (select 1 from collection_assignments a where a.collection_period_id = ${collectionPeriods.id} and a.user_id = ${actor.userId} and a.revoked_at is null)`;

  const filters = [
    eq(collectionPeriods.collectionTypeId, typeId),
    eq(collectionPeriods.status, "active"),
  ];
  if (accessFilter) filters.push(accessFilter);

  const periods = await getDb()
    .select({
      id: collectionPeriods.id,
      nama: collectionPeriods.nama,
      tanggalMulai: collectionPeriods.tanggalMulai,
      tanggalSelesai: collectionPeriods.tanggalSelesai,
      nominalKewajiban: collectionPeriods.nominalKewajiban,
      submissionStatus: collectionSubmissions.status,
    })
    .from(collectionPeriods)
    .leftJoin(
      collectionSubmissions,
      eq(collectionSubmissions.collectionPeriodId, collectionPeriods.id),
    )
    .where(and(...filters))
    .orderBy(desc(collectionPeriods.tanggalMulai), asc(collectionPeriods.nama));

  return { type, periods };
}

export async function getPaymentPeriodWorkspace(periodId: string) {
  const actor = await requireServerPermission("payments:record");
  if (!UUID_PATTERN.test(periodId)) return null;

  const db = getDb();
  const [period] = await db
    .select({
      id: collectionPeriods.id,
      nama: collectionPeriods.nama,
      collectionTypeId: collectionPeriods.collectionTypeId,
      namaJenis: collectionTypes.nama,
      tanggalMulai: collectionPeriods.tanggalMulai,
      tanggalSelesai: collectionPeriods.tanggalSelesai,
      status: collectionPeriods.status,
    })
    .from(collectionPeriods)
    .innerJoin(
      collectionTypes,
      eq(collectionPeriods.collectionTypeId, collectionTypes.id),
    )
    .where(eq(collectionPeriods.id, periodId))
    .limit(1);
  if (!period) return null;

  if (!(await canProcessCollectionPeriod(db, actor, periodId))) {
    return null;
  }

  const [submissionRows, obligationRows, paymentRows, assignmentRows] =
    await Promise.all([
      db
        .select({
          id: collectionSubmissions.id,
          status: collectionSubmissions.status,
          submittedBy: collectionSubmissions.submittedBy,
          submittedAt: collectionSubmissions.submittedAt,
          reviewedBy: collectionSubmissions.reviewedBy,
          reviewedAt: collectionSubmissions.reviewedAt,
          rejectionReason: collectionSubmissions.rejectionReason,
          updatedAt: collectionSubmissions.updatedAt,
        })
        .from(collectionSubmissions)
        .where(eq(collectionSubmissions.collectionPeriodId, periodId))
        .limit(1),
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
        .where(eq(householdObligations.collectionPeriodId, periodId))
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
        .where(eq(householdObligations.collectionPeriodId, periodId))
        .orderBy(desc(collectionPayments.createdAt)),
      db
        .select({ id: users.id, nama: users.nama })
        .from(collectionAssignments)
        .innerJoin(users, eq(collectionAssignments.userId, users.id))
        .where(
          and(
            eq(collectionAssignments.collectionPeriodId, periodId),
            sql`${collectionAssignments.revokedAt} is null`,
          ),
        )
        .orderBy(asc(users.nama)),
    ]);

  const submission = submissionRows[0] ?? null;

  const paidByObligation = new Map<string, number>();
  for (const payment of paymentRows) {
    if (payment.voidedAt) continue;
    paidByObligation.set(
      payment.obligationId,
      (paidByObligation.get(payment.obligationId) ?? 0) + payment.nominal,
    );
  }

  const tableRows: PaymentTableRow[] = obligationRows.map((row) => {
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
    tableRows.map((row) => ({
      status: row.obligationStatus,
      nominalKewajiban: row.nominalKewajiban,
      totalDibayar: row.totalDibayar,
    })),
  );

  const canEdit =
    period.status === "active" &&
    canEditPaymentsForSubmission(submission?.status);

  return {
    period,
    submission,
    obligations: tableRows,
    payments: paymentRows,
    assignedCollectors: assignmentRows,
    summary,
    canEdit,
  };
}
