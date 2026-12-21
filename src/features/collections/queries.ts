import "server-only";

import { and, asc, count, desc, eq, ilike, or, sql } from "drizzle-orm";

import { getDb } from "@/db";
import {
  collectionAssignments,
  collectionPeriods,
  collectionTypes,
  householdObligations,
  households,
  roles,
  userRoles,
  users,
} from "@/db/schema";
import { requireServerPermission } from "@/server/authorization";

const PAGE_SIZE = 25;

export async function listCollectionTypes(options: {
  q?: string;
  status?: "active" | "inactive" | "all";
  page?: number;
}) {
  await requireServerPermission("collections:configure");
  const page = Number.isSafeInteger(options.page) && (options.page ?? 0) > 0 ? options.page! : 1;
  const filters = [];
  const q = options.q?.trim();
  if (q) filters.push(or(ilike(collectionTypes.nama, `%${q}%`), ilike(collectionTypes.deskripsi, `%${q}%`))!);
  if (options.status === "active") filters.push(eq(collectionTypes.isActive, true));
  if (options.status === "inactive") filters.push(eq(collectionTypes.isActive, false));
  const where = filters.length > 0 ? and(...filters) : undefined;

  const [rows, totalRows] = await Promise.all([
    getDb().select().from(collectionTypes).where(where)
      .orderBy(asc(collectionTypes.nama))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    getDb().select({ total: count() }).from(collectionTypes).where(where),
  ]);
  const total = totalRows[0]?.total ?? 0;
  return { rows, page, total, pageSize: PAGE_SIZE, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function getCollectionType(id: string) {
  await requireServerPermission("collections:configure");
  const [row] = await getDb().select().from(collectionTypes).where(eq(collectionTypes.id, id)).limit(1);
  return row ?? null;
}

export async function listCollectionPeriods(options: {
  q?: string;
  typeId?: string;
  status?: "draft" | "active" | "closed" | "all";
  page?: number;
}) {
  await requireServerPermission("collections:configure");
  const page = Number.isSafeInteger(options.page) && (options.page ?? 0) > 0 ? options.page! : 1;
  const filters = [];
  const q = options.q?.trim();
  if (q) filters.push(or(ilike(collectionPeriods.nama, `%${q}%`), ilike(collectionTypes.nama, `%${q}%`))!);
  if (options.typeId && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(options.typeId)) {
    filters.push(eq(collectionPeriods.collectionTypeId, options.typeId));
  }
  if (options.status && options.status !== "all") filters.push(eq(collectionPeriods.status, options.status));
  const where = filters.length > 0 ? and(...filters) : undefined;

  const [rows, totalRows] = await Promise.all([
    getDb().select({
      id: collectionPeriods.id,
      nama: collectionPeriods.nama,
      tanggalMulai: collectionPeriods.tanggalMulai,
      tanggalSelesai: collectionPeriods.tanggalSelesai,
      nominalKewajiban: collectionPeriods.nominalKewajiban,
      status: collectionPeriods.status,
      collectionTypeId: collectionTypes.id,
      namaJenis: collectionTypes.nama,
    })
      .from(collectionPeriods)
      .innerJoin(collectionTypes, eq(collectionPeriods.collectionTypeId, collectionTypes.id))
      .where(where)
      .orderBy(desc(collectionPeriods.tanggalMulai), asc(collectionTypes.nama))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    getDb().select({ total: count() })
      .from(collectionPeriods)
      .innerJoin(collectionTypes, eq(collectionPeriods.collectionTypeId, collectionTypes.id))
      .where(where),
  ]);
  const total = totalRows[0]?.total ?? 0;
  return { rows, page, total, pageSize: PAGE_SIZE, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function listActiveCollectionTypes() {
  await requireServerPermission("collections:configure");
  return getDb().select({
    id: collectionTypes.id,
    nama: collectionTypes.nama,
    nominalStandar: collectionTypes.nominalStandar,
  })
    .from(collectionTypes)
    .where(eq(collectionTypes.isActive, true))
    .orderBy(asc(collectionTypes.nama));
}

export async function getCollectionPeriodDetail(id: string) {
  await requireServerPermission("collections:configure");
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;

  const db = getDb();
  const [periodRows, obligationRows, assignmentRows, availableHouseholds, eligibleCollectors] = await Promise.all([
    db.select({
      id: collectionPeriods.id,
      collectionTypeId: collectionPeriods.collectionTypeId,
      nama: collectionPeriods.nama,
      tanggalMulai: collectionPeriods.tanggalMulai,
      tanggalSelesai: collectionPeriods.tanggalSelesai,
      nominalKewajiban: collectionPeriods.nominalKewajiban,
      status: collectionPeriods.status,
      namaJenis: collectionTypes.nama,
      jenisAktif: collectionTypes.isActive,
    })
      .from(collectionPeriods)
      .innerJoin(collectionTypes, eq(collectionPeriods.collectionTypeId, collectionTypes.id))
      .where(eq(collectionPeriods.id, id))
      .limit(1),
    db.select({
      id: householdObligations.id,
      householdId: householdObligations.householdId,
      kodeRumah: households.kode,
      namaKepalaKeluarga: households.namaKepalaKeluarga,
      rumahAktif: households.isActive,
      nominalKewajiban: householdObligations.nominalKewajiban,
      status: householdObligations.status,
      alasanPengecualian: householdObligations.alasanPengecualian,
      catatan: householdObligations.catatan,
    })
      .from(householdObligations)
      .innerJoin(households, eq(householdObligations.householdId, households.id))
      .where(eq(householdObligations.collectionPeriodId, id))
      .orderBy(asc(households.kode)),
    db.select({
      id: collectionAssignments.id,
      userId: users.id,
      nama: users.nama,
      email: users.email,
      createdAt: collectionAssignments.createdAt,
    })
      .from(collectionAssignments)
      .innerJoin(users, eq(collectionAssignments.userId, users.id))
      .where(and(eq(collectionAssignments.collectionPeriodId, id), sql`${collectionAssignments.revokedAt} is null`))
      .orderBy(asc(users.nama)),
    db.select({ id: households.id, kode: households.kode, namaKepalaKeluarga: households.namaKepalaKeluarga })
      .from(households)
      .where(and(
        eq(households.isActive, true),
        sql`not exists (select 1 from household_obligations o where o.household_id = ${households.id} and o.collection_period_id = ${id})`,
      ))
      .orderBy(asc(households.kode)),
    db.select({ id: users.id, nama: users.nama, email: users.email })
      .from(users)
      .innerJoin(userRoles, eq(userRoles.userId, users.id))
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(and(
        eq(users.isActive, true),
        eq(roles.kode, "PETUGAS_PUNGUTAN"),
        sql`not exists (select 1 from collection_assignments a where a.user_id = ${users.id} and a.collection_period_id = ${id} and a.revoked_at is null)`,
      ))
      .orderBy(asc(users.nama)),
  ]);

  const period = periodRows[0];
  if (!period) return null;

  const summaryRows = await db.select({
    includedCount: sql<number>`count(*) filter (where ${householdObligations.status} = 'included')::int`,
    exemptCount: sql<number>`count(*) filter (where ${householdObligations.status} = 'exempt')::int`,
    totalAmount: sql<string>`coalesce(sum(case when ${householdObligations.status} = 'included' then ${householdObligations.nominalKewajiban} else 0 end), 0)::text`,
  })
    .from(householdObligations)
    .where(eq(householdObligations.collectionPeriodId, id));

  return {
    period,
    obligations: obligationRows,
    assignments: assignmentRows,
    availableHouseholds,
    eligibleCollectors,
    summary: summaryRows[0] ?? { includedCount: 0, exemptCount: 0, totalAmount: "0" },
  };
}

export async function listActiveCollectionTypesForFilter() {
  await requireServerPermission("collections:configure");
  return getDb().select({ id: collectionTypes.id, nama: collectionTypes.nama })
    .from(collectionTypes)
    .orderBy(asc(collectionTypes.nama));
}
