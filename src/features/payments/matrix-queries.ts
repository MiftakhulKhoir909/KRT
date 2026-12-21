import "server-only";

import { and, asc, eq, isNull } from "drizzle-orm";

import { getDb } from "@/db";
import {
  collectionAssignments,
  collectionPayments,
  collectionPeriods,
  collectionSubmissions,
  collectionTypes,
  householdObligations,
  households,
} from "@/db/schema";
import { requireServerPermission } from "@/server/authorization";

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function getCollectionMatrix(typeId: string) {
  const actor = await requireServerPermission("payments:record");
  if (!UUID_PATTERN.test(typeId)) return null;
  const db = getDb();

  const [type] = await db.select({ id: collectionTypes.id, nama: collectionTypes.nama, nominal: collectionTypes.monthlyNominal }).from(collectionTypes)
    .where(and(eq(collectionTypes.id, typeId), eq(collectionTypes.monthlyMode, true), eq(collectionTypes.isActive, true))).limit(1);
  if (!type) return null;

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const periods = await db.select({
    id: collectionPeriods.id,
    nama: collectionPeriods.nama,
    tanggalMulai: collectionPeriods.tanggalMulai,
    status: collectionPeriods.status,
    submissionStatus: collectionSubmissions.status,
  }).from(collectionPeriods)
    .leftJoin(collectionSubmissions, eq(collectionSubmissions.collectionPeriodId, collectionPeriods.id))
    .where(eq(collectionPeriods.collectionTypeId, typeId))
    .orderBy(asc(collectionPeriods.tanggalMulai));

  const accessiblePeriods = [];
  for (const period of periods) {
    if (isSuperAdmin) {
      accessiblePeriods.push(period);
      continue;
    }
    const [assignment] = await db.select({ id: collectionAssignments.id }).from(collectionAssignments)
      .where(and(eq(collectionAssignments.collectionPeriodId, period.id), eq(collectionAssignments.userId, actor.userId), isNull(collectionAssignments.revokedAt))).limit(1);
    if (assignment) accessiblePeriods.push(period);
  }

  const householdsRows = await db.select({ id: households.id, kode: households.kode, nama: households.namaKepalaKeluarga })
    .from(households).where(eq(households.isActive, true)).orderBy(asc(households.kode));

  const matrix = [];
  for (const household of householdsRows) {
    const cells = [];
    for (const period of accessiblePeriods) {
      const [obligation] = await db.select({
        id: householdObligations.id,
        status: householdObligations.status,
        nominal: householdObligations.nominalKewajiban,
        alasan: householdObligations.alasanPengecualian,
      }).from(householdObligations)
        .where(and(eq(householdObligations.collectionPeriodId, period.id), eq(householdObligations.householdId, household.id))).limit(1);

      let status: "Belum Bayar" | "Lunas" | "Dikecualikan" | "Terkunci" | "Tidak Terdaftar" = "Tidak Terdaftar";
      let paymentId: string | null = null;
      if (obligation) {
        if (obligation.status === "exempt") status = "Dikecualikan";
        else {
          const [payment] = await db.select({ id: collectionPayments.id }).from(collectionPayments)
            .where(and(eq(collectionPayments.obligationId, obligation.id), isNull(collectionPayments.voidedAt))).limit(1);
          paymentId = payment?.id ?? null;
          if (payment) status = "Lunas";
          else if (period.status !== "active" || ["submitted", "approved", "settled"].includes(period.submissionStatus ?? "")) status = "Terkunci";
          else status = "Belum Bayar";
        }
      }
      if (!obligation && (period.status === "closed" || ["submitted", "approved", "settled"].includes(period.submissionStatus ?? ""))) status = "Terkunci";

      cells.push({ periodId: period.id, periodName: period.nama, obligationId: obligation?.id ?? null, paymentId, nominal: obligation?.nominal ?? type.nominal ?? 0, status, alasan: obligation?.alasan ?? null });
    }
    matrix.push({ household, cells });
  }

  return { type, periods: accessiblePeriods, matrix };
}
