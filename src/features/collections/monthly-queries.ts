import "server-only";

import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import { getDb } from "@/db";
import {
  applicationSettings,
  collectionAssignments,
  collectionPeriods,
  collectionSubmissions,
  collectionTypes,
  householdObligations,
  households,
  roles,
  userRoles,
  users,
} from "@/db/schema";
import { requireServerPermission } from "@/server/authorization";

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function getDefaultCollectorId() {
  await requireServerPermission("collections:configure");
  const [setting] = await getDb().select({ value: applicationSettings.value })
    .from(applicationSettings).where(eq(applicationSettings.key, "default_collection_collector_id")).limit(1);
  if (!setting?.value) return null;
  return UUID_PATTERN.test(setting.value) ? setting.value : null;
}

export async function listMonthlyCollectionCards() {
  await requireServerPermission("collections:configure");
  const db = getDb();
  const types = await db.select({
    id: collectionTypes.id,
    nama: collectionTypes.nama,
    nominalPerBulan: collectionTypes.monthlyNominal,
    nominalStandar: collectionTypes.nominalStandar,
    startMonth: collectionTypes.startMonth,
    endMonth: collectionTypes.endMonth,
    isActive: collectionTypes.isActive,
  }).from(collectionTypes).where(eq(collectionTypes.monthlyMode, true)).orderBy(desc(collectionTypes.createdAt), asc(collectionTypes.nama));

  const cards = [];
  for (const type of types) {
    const periods = await db.select({ id: collectionPeriods.id, status: collectionPeriods.status })
      .from(collectionPeriods).where(eq(collectionPeriods.collectionTypeId, type.id));
    const periodIds = periods.map((period) => period.id);
    let paidCount = 0;
    let obligationCount = 0;
    if (periodIds.length > 0) {
      const [counts] = await db.select({
        obligationCount: sql<number>`count(distinct ${householdObligations.id})::int`,
        paidCount: sql<number>`count(distinct ${householdObligations.id}) filter (where exists (select 1 from collection_payments cp where cp.obligation_id = household_obligations.id and cp.voided_at is null))::int`,
      }).from(householdObligations).where(inArray(householdObligations.collectionPeriodId, periodIds));
      obligationCount = counts?.obligationCount ?? 0;
      paidCount = counts?.paidCount ?? 0;
    }
    cards.push({
      ...type,
      nominalPerBulan: type.nominalPerBulan ?? type.nominalStandar ?? 0,
      periodCount: periods.length,
      obligationCount,
      paidCount,
      status: periods.some((period) => period.status === "active") ? "Berjalan" : "Selesai",
    });
  }
  return cards;
}

export async function getMonthlyCollectionDetail(typeId: string) {
  await requireServerPermission("collections:configure");
  if (!UUID_PATTERN.test(typeId)) return null;
  const db = getDb();
  const [type] = await db.select().from(collectionTypes).where(and(eq(collectionTypes.id, typeId), eq(collectionTypes.monthlyMode, true))).limit(1);
  if (!type) return null;

  const periods = await db.select({
    id: collectionPeriods.id,
    nama: collectionPeriods.nama,
    tanggalMulai: collectionPeriods.tanggalMulai,
    tanggalSelesai: collectionPeriods.tanggalSelesai,
    nominalKewajiban: collectionPeriods.nominalKewajiban,
    status: collectionPeriods.status,
  }).from(collectionPeriods).where(eq(collectionPeriods.collectionTypeId, typeId)).orderBy(asc(collectionPeriods.tanggalMulai));

  const periodCards = [];
  for (const period of periods) {
    const [counts] = await db.select({
      total: sql<number>`count(*)::int`,
      included: sql<number>`count(*) filter (where ${householdObligations.status} = 'included')::int`,
      exempt: sql<number>`count(*) filter (where ${householdObligations.status} = 'exempt')::int`,
      paid: sql<number>`count(*) filter (where exists (select 1 from collection_payments cp where cp.obligation_id = household_obligations.id and cp.voided_at is null))::int`,
    }).from(householdObligations).where(eq(householdObligations.collectionPeriodId, period.id));
    const [submission] = await db.select({ status: collectionSubmissions.status }).from(collectionSubmissions).where(eq(collectionSubmissions.collectionPeriodId, period.id)).limit(1);
    const [assignment] = await db.select({ userId: users.id, nama: users.nama }).from(collectionAssignments).innerJoin(users, eq(collectionAssignments.userId, users.id)).where(and(eq(collectionAssignments.collectionPeriodId, period.id), isNull(collectionAssignments.revokedAt))).limit(1);
    periodCards.push({ ...period, ...counts, submissionStatus: submission?.status ?? null, collector: assignment ?? null });
  }

  const activeHouseholdCount = await db.select({ total: sql<number>`count(*)::int` }).from(households).where(eq(households.isActive, true));
  const collectors = await db.select({ id: users.id, nama: users.nama }).from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id)).innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(and(eq(users.isActive, true), eq(roles.kode, "PETUGAS_PUNGUTAN"))).orderBy(asc(users.nama));

  return { type, periods: periodCards, activeHouseholdCount: activeHouseholdCount[0]?.total ?? 0, collectors };
}

export async function listMonthlyObligations(typeId: string) {
  await requireServerPermission("collections:configure");
  if (!UUID_PATTERN.test(typeId)) return [];
  return getDb().select({
    id: householdObligations.id,
    periodId: collectionPeriods.id,
    periodName: collectionPeriods.nama,
    householdId: households.id,
    householdCode: households.kode,
    householdName: households.namaKepalaKeluarga,
    status: householdObligations.status,
    alasan: householdObligations.alasanPengecualian,
  }).from(householdObligations)
    .innerJoin(collectionPeriods, eq(householdObligations.collectionPeriodId, collectionPeriods.id))
    .innerJoin(households, eq(householdObligations.householdId, households.id))
    .where(eq(collectionPeriods.collectionTypeId, typeId))
    .orderBy(asc(collectionPeriods.tanggalMulai), asc(households.kode));
}

export async function listEligibleCollectors() {
  await requireServerPermission("collections:configure");
  return getDb().select({ id: users.id, nama: users.nama, email: users.email }).from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id)).innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(and(eq(users.isActive, true), eq(roles.kode, "PETUGAS_PUNGUTAN"))).orderBy(asc(users.nama));
}
