"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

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
import { writeAuditLog } from "@/features/audit/service";
import { requireServerPermission } from "@/server/authorization";

import { monthlyPeriodDates } from "./monthly";
import { parseMonthlyCollectionInput } from "./monthly-schemas";

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function redirectWith(path: string, key: "sukses" | "error", value: string): never {
  const query = new URLSearchParams({ [key]: value });
  redirect(`${path}?${query.toString()}`);
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

async function verifyCollector(tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0], collectorId: string) {
  const [collector] = await tx
    .select({ id: users.id })
    .from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id))
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(and(eq(users.id, collectorId), eq(users.isActive, true), eq(roles.kode, "PETUGAS_PUNGUTAN")))
    .limit(1);
  return collector ?? null;
}

export async function createMonthlyCollection(formData: FormData) {
  const actor = await requireServerPermission("collections:configure");
  const parsed = parseMonthlyCollectionInput(formData);
  if (!parsed.success) redirectWith("/dashboard/pungutan/baru", "error", "validasi");

  const periods = monthlyPeriodDates(parsed.data.bulanMulai, parsed.data.bulanSelesai);
  if (periods.length === 0) redirectWith("/dashboard/pungutan/baru", "error", "rentang_tidak_valid");

  let typeId = "";
  try {
    await getDb().transaction(async (tx) => {
      const collector = await verifyCollector(tx, parsed.data.collectorId);
      if (!collector) redirectWith("/dashboard/pungutan/baru", "error", "petugas_tidak_valid");

      const [createdType] = await tx.insert(collectionTypes).values({
        nama: parsed.data.nama,
        nominalStandar: parsed.data.nominalPerBulan,
        monthlyMode: true,
        monthlyNominal: parsed.data.nominalPerBulan,
        startMonth: parsed.data.bulanMulai.slice(0, 7),
        endMonth: parsed.data.bulanSelesai.slice(0, 7),
        defaultCollectorId: parsed.data.collectorId,
        isActive: true,
      }).returning({ id: collectionTypes.id });
      if (!createdType) throw new Error("Iuran gagal dibuat.");
      typeId = createdType.id;

      await tx.insert(applicationSettings).values({
        key: "default_collection_collector_id",
        value: parsed.data.collectorId,
      }).onConflictDoUpdate({ target: applicationSettings.key, set: { value: parsed.data.collectorId, updatedAt: new Date() } });

      const activeHouseholds = await tx.select({ id: households.id }).from(households).where(eq(households.isActive, true));

      for (const period of periods) {
        const [createdPeriod] = await tx.insert(collectionPeriods).values({
          collectionTypeId: typeId,
          nama: period.name,
          tanggalMulai: period.start,
          tanggalSelesai: period.end,
          nominalKewajiban: parsed.data.nominalPerBulan,
          status: "active",
        }).returning({ id: collectionPeriods.id });
        if (!createdPeriod) throw new Error("Periode iuran gagal dibuat.");

        await tx.insert(collectionAssignments).values({
          collectionPeriodId: createdPeriod.id,
          userId: parsed.data.collectorId,
          assignedBy: actor.userId,
        });

        if (activeHouseholds.length > 0) {
          await tx.insert(householdObligations).values(activeHouseholds.map((household) => ({
            householdId: household.id,
            collectionPeriodId: createdPeriod.id,
            nominalKewajiban: parsed.data.nominalPerBulan,
            status: "included" as const,
            dibuatOleh: actor.userId,
          })));
        }

        await writeAuditLog(tx, {
          actorId: actor.userId,
          action: "monthly_collection_period.created",
          entityType: "collection_period",
          entityId: createdPeriod.id,
          metadata: { collectionTypeId: typeId, periodName: period.name, householdCount: activeHouseholds.length, collectorId: parsed.data.collectorId },
        });
      }

      await writeAuditLog(tx, {
        actorId: actor.userId,
        action: "monthly_collection.created",
        entityType: "collection_type",
        entityId: typeId,
        metadata: { name: parsed.data.nama, nominalPerBulan: parsed.data.nominalPerBulan, periodCount: periods.length, householdCount: activeHouseholds.length, collectorId: parsed.data.collectorId },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) redirectWith("/dashboard/pungutan/baru", "error", "iuran_duplikat");
    throw error;
  }

  revalidatePath("/dashboard/pungutan");
  revalidatePath("/dashboard/pemungutan");
  redirectWith(`/dashboard/pungutan/${typeId}`, "sukses", "iuran_dibuat");
}

export async function syncActiveHouseholds(typeId: string) {
  const actor = await requireServerPermission("collections:configure");
  if (!UUID_PATTERN.test(typeId)) redirectWith("/dashboard/pungutan", "error", "tidak_ditemukan");

  let created = 0;
  await getDb().transaction(async (tx) => {
    const [type] = await tx.select({ id: collectionTypes.id, nominalStandar: collectionTypes.nominalStandar, monthlyNominal: collectionTypes.monthlyNominal })
      .from(collectionTypes).where(eq(collectionTypes.id, typeId)).for("update").limit(1);
    if (!type) redirectWith("/dashboard/pungutan", "error", "tidak_ditemukan");

    const nowMonth = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
    const nominal = type.monthlyNominal ?? type.nominalStandar ?? 0;
    const activeHouseholds = await tx.select({ id: households.id }).from(households).where(eq(households.isActive, true));

    const periods = await tx.select({ id: collectionPeriods.id, tanggalMulai: collectionPeriods.tanggalMulai, status: collectionPeriods.status })
      .from(collectionPeriods).where(and(eq(collectionPeriods.collectionTypeId, typeId), eq(collectionPeriods.status, "active")))
      .for("update");

    for (const period of periods) {
      if (period.tanggalMulai.slice(0, 7) < nowMonth) continue;
      const existing = await tx.select({ householdId: householdObligations.householdId })
        .from(householdObligations).where(eq(householdObligations.collectionPeriodId, period.id));
      const existingIds = new Set(existing.map((row) => row.householdId));
      const [submission] = await tx.select({ status: collectionSubmissions.status })
        .from(collectionSubmissions).where(eq(collectionSubmissions.collectionPeriodId, period.id)).limit(1);
      if (submission && ["submitted", "approved", "settled"].includes(submission.status)) continue;

      const missing = activeHouseholds.filter((household) => !existingIds.has(household.id));
      if (missing.length === 0) continue;
      await tx.insert(householdObligations).values(missing.map((household) => ({
        householdId: household.id,
        collectionPeriodId: period.id,
        nominalKewajiban: nominal,
        status: "included" as const,
        dibuatOleh: actor.userId,
      })));
      created += missing.length;
    }
  });

  await writeAuditLog(getDb(), {
    actorId: actor.userId,
    action: "monthly_collection.households_synced",
    entityType: "collection_type",
    entityId: typeId,
    metadata: { createdObligationCount: created },
  });
  revalidatePath(`/dashboard/pungutan/${typeId}`);
  revalidatePath("/dashboard/pemungutan");
  redirectWith(`/dashboard/pungutan/${typeId}`, "sukses", "rumah_disinkronkan");
}

export async function changeCollectionCollector(typeId: string, formData: FormData) {
  const actor = await requireServerPermission("collections:configure");
  const collectorId = String(formData.get("collectorId") ?? "");
  if (!UUID_PATTERN.test(typeId) || !UUID_PATTERN.test(collectorId)) {
    redirectWith(`/dashboard/pungutan/${typeId}`, "error", "validasi");
  }

  await getDb().transaction(async (tx) => {
    const collector = await verifyCollector(tx, collectorId);
    if (!collector) redirectWith(`/dashboard/pungutan/${typeId}`, "error", "petugas_tidak_valid");

    const periods = await tx.select({ id: collectionPeriods.id, status: collectionPeriods.status })
      .from(collectionPeriods).where(eq(collectionPeriods.collectionTypeId, typeId)).for("update");

    for (const period of periods) {
      if (period.status === "closed") continue;
      const [submission] = await tx.select({ status: collectionSubmissions.status })
        .from(collectionSubmissions).where(eq(collectionSubmissions.collectionPeriodId, period.id)).limit(1);
      if (submission && ["submitted", "approved", "settled"].includes(submission.status)) continue;

      const activeAssignments = await tx.select({ id: collectionAssignments.id, userId: collectionAssignments.userId })
        .from(collectionAssignments).where(and(eq(collectionAssignments.collectionPeriodId, period.id), isNull(collectionAssignments.revokedAt))).for("update");
      for (const assignment of activeAssignments) {
        await tx.update(collectionAssignments).set({ revokedAt: new Date(), revokedBy: actor.userId })
          .where(eq(collectionAssignments.id, assignment.id));
      }
      await tx.insert(collectionAssignments).values({ collectionPeriodId: period.id, userId: collectorId, assignedBy: actor.userId });
    }

    await tx.update(collectionTypes).set({ defaultCollectorId: collectorId, updatedAt: new Date() }).where(eq(collectionTypes.id, typeId));
  });

  await writeAuditLog(getDb(), { actorId: actor.userId, action: "monthly_collection.collector_changed", entityType: "collection_type", entityId: typeId, metadata: { collectorId } });
  revalidatePath(`/dashboard/pungutan/${typeId}`);
  revalidatePath("/dashboard/pemungutan");
  redirectWith(`/dashboard/pungutan/${typeId}`, "sukses", "petugas_diganti");
}

export async function setMonthlyExemption(obligationId: string, exempt: boolean, formData: FormData) {
  const actor = await requireServerPermission("collections:configure");
  const reason = String(formData.get("reason") ?? "");
  if (!UUID_PATTERN.test(obligationId) || (exempt && reason.trim().length === 0)) {
    redirectWith("/dashboard/pungutan", "error", "validasi");
  }

  await getDb().transaction(async (tx) => {
    const [obligation] = await tx.select({
      id: householdObligations.id,
      collectionPeriodId: householdObligations.collectionPeriodId,
    }).from(householdObligations).where(eq(householdObligations.id, obligationId)).for("update").limit(1);
    if (!obligation) redirectWith("/dashboard/pungutan", "error", "tidak_ditemukan");

    const [period] = await tx.select({ status: collectionPeriods.status })
      .from(collectionPeriods).where(eq(collectionPeriods.id, obligation.collectionPeriodId)).for("update").limit(1);
    if (!period || period.status === "closed") redirectWith("/dashboard/pungutan", "error", "periode_terkunci");

    const [submission] = await tx.select({ status: collectionSubmissions.status })
      .from(collectionSubmissions).where(eq(collectionSubmissions.collectionPeriodId, obligation.collectionPeriodId)).for("update").limit(1);
    if (submission && ["submitted", "approved", "settled"].includes(submission.status)) {
      redirectWith("/dashboard/pungutan", "error", "kewajiban_terkunci");
    }

    const [periodValue] = await tx.select({ nominalKewajiban: collectionPeriods.nominalKewajiban })
      .from(collectionPeriods).where(eq(collectionPeriods.id, obligation.collectionPeriodId)).limit(1);
    await tx.update(householdObligations).set({
      status: exempt ? "exempt" : "included",
      nominalKewajiban: exempt ? 0 : (periodValue?.nominalKewajiban ?? 0),
      alasanPengecualian: exempt ? reason.trim() : null,
      updatedAt: new Date(),
    }).where(eq(householdObligations.id, obligationId));

    await writeAuditLog(tx, {
      actorId: actor.userId,
      action: exempt ? "obligation.exempted" : "obligation.exemption_removed",
      entityType: "household_obligation",
      entityId: obligationId,
      metadata: { collectionPeriodId: obligation.collectionPeriodId, reason: exempt ? reason.trim() : null },
    });
  });

  revalidatePath("/dashboard/pungutan");
  revalidatePath("/dashboard/pemungutan");
}

export async function setDefaultCollector(collectorId: string) {
  const actor = await requireServerPermission("collections:configure");
  if (!UUID_PATTERN.test(collectorId)) redirectWith("/dashboard/pengaturan", "error", "petugas_tidak_valid");

  await getDb().insert(applicationSettings).values({ key: "default_collection_collector_id", value: collectorId })
    .onConflictDoUpdate({ target: applicationSettings.key, set: { value: collectorId, updatedAt: new Date() } });
  await writeAuditLog(getDb(), { actorId: actor.userId, action: "application_setting.default_collector_updated", entityType: "application_setting", entityId: "default_collection_collector_id", metadata: { collectorId } });
  revalidatePath("/dashboard/pungutan/baru");
  redirectWith("/dashboard/pungutan/baru", "sukses", "petugas_default_disimpan");
}
