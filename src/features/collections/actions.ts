"use server";

import { and, count, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import {
  collectionAssignments,
  collectionPayments,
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
import {
  canAddObligation,
  canClosePeriod,
} from "@/features/submissions/policy";
import { requireServerPermission } from "@/server/authorization";

import {
  assignmentSchema,
  parseCollectionTypeInput,
  parseObligationInput,
  parsePeriodInput,
} from "./schemas";

function redirectWith(path: string, key: "sukses" | "error", value: string): never {
  const query = new URLSearchParams({ [key]: value });
  redirect(`${path}?${query.toString()}`);
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

function validId(id: string): boolean {
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
}

export async function createCollectionType(formData: FormData) {
  await requireServerPermission("collections:configure");
  const parsed = parseCollectionTypeInput(formData);
  if (!parsed.success) redirectWith("/dashboard/pungutan/jenis", "error", "validasi");

  await getDb().insert(collectionTypes).values(parsed.data);
  revalidatePath("/dashboard/pungutan");
  revalidatePath("/dashboard/pungutan/jenis");
  redirectWith("/dashboard/pungutan/jenis", "sukses", "jenis_dibuat");
}

export async function updateCollectionType(id: string, formData: FormData) {
  await requireServerPermission("collections:configure");
  if (!validId(id)) redirectWith("/dashboard/pungutan/jenis", "error", "tidak_ditemukan");
  const parsed = parseCollectionTypeInput(formData);
  if (!parsed.success) redirectWith(`/dashboard/pungutan/jenis/${id}`, "error", "validasi");

  const result = await getDb().update(collectionTypes)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(collectionTypes.id, id))
    .returning({ id: collectionTypes.id });
  if (result.length === 0) redirectWith("/dashboard/pungutan/jenis", "error", "tidak_ditemukan");

  revalidatePath("/dashboard/pungutan");
  revalidatePath("/dashboard/pungutan/jenis");
  revalidatePath(`/dashboard/pungutan/jenis/${id}`);
  redirectWith(`/dashboard/pungutan/jenis/${id}`, "sukses", "jenis_diperbarui");
}

export async function setCollectionTypeActive(id: string, formData: FormData) {
  await requireServerPermission("collections:configure");
  if (!validId(id)) redirectWith("/dashboard/pungutan/jenis", "error", "tidak_ditemukan");
  const isActive = formData.get("isActive");
  if (isActive !== "true" && isActive !== "false") redirectWith(`/dashboard/pungutan/jenis/${id}`, "error", "validasi");

  const result = await getDb().update(collectionTypes)
    .set({ isActive: isActive === "true", updatedAt: new Date() })
    .where(eq(collectionTypes.id, id))
    .returning({ id: collectionTypes.id });
  if (result.length === 0) redirectWith("/dashboard/pungutan/jenis", "error", "tidak_ditemukan");

  revalidatePath("/dashboard/pungutan");
  revalidatePath("/dashboard/pungutan/jenis");
  revalidatePath(`/dashboard/pungutan/jenis/${id}`);
  redirectWith(`/dashboard/pungutan/jenis/${id}`, "sukses", "status_jenis_diperbarui");
}

export async function createCollectionPeriod(formData: FormData) {
  await requireServerPermission("collections:configure");
  const parsed = parsePeriodInput(formData);
  if (!parsed.success) redirectWith("/dashboard/pungutan/periode", "error", "validasi");

  const [type] = await getDb().select({ id: collectionTypes.id, isActive: collectionTypes.isActive })
    .from(collectionTypes)
    .where(eq(collectionTypes.id, parsed.data.collectionTypeId))
    .limit(1);
  if (!type || !type.isActive) redirectWith("/dashboard/pungutan/periode", "error", "jenis_tidak_aktif");

  try {
    await getDb().insert(collectionPeriods).values({ ...parsed.data, status: "draft" });
  } catch (error) {
    if (isUniqueViolation(error)) redirectWith("/dashboard/pungutan/periode", "error", "periode_duplikat");
    throw error;
  }

  revalidatePath("/dashboard/pungutan");
  revalidatePath("/dashboard/pungutan/periode");
  redirectWith("/dashboard/pungutan/periode", "sukses", "periode_dibuat");
}

export async function updateCollectionPeriod(id: string, formData: FormData) {
  await requireServerPermission("collections:configure");
  if (!validId(id)) redirectWith("/dashboard/pungutan/periode", "error", "tidak_ditemukan");
  const parsed = parsePeriodInput(formData);
  if (!parsed.success) redirectWith(`/dashboard/pungutan/periode/${id}`, "error", "validasi");

  const db = getDb();
  await db.transaction(async (tx) => {
    const [period] = await tx.select().from(collectionPeriods)
      .where(eq(collectionPeriods.id, id))
      .for("update")
      .limit(1);
    if (!period) redirectWith("/dashboard/pungutan/periode", "error", "tidak_ditemukan");
    if (period.status !== "draft") redirectWith(`/dashboard/pungutan/periode/${id}`, "error", "periode_terkunci");

    const [obligations] = await tx.select({ total: count() })
      .from(householdObligations)
      .where(eq(householdObligations.collectionPeriodId, id));
    const [assignments] = await tx.select({ total: count() })
      .from(collectionAssignments)
      .where(eq(collectionAssignments.collectionPeriodId, id));
    if ((obligations?.total ?? 0) > 0 || (assignments?.total ?? 0) > 0) {
      redirectWith(`/dashboard/pungutan/periode/${id}`, "error", "periode_terkunci_data");
    }

    const [type] = await tx.select({ id: collectionTypes.id, isActive: collectionTypes.isActive })
      .from(collectionTypes)
      .where(eq(collectionTypes.id, parsed.data.collectionTypeId))
      .limit(1);
    if (!type || !type.isActive) redirectWith(`/dashboard/pungutan/periode/${id}`, "error", "jenis_tidak_aktif");

    try {
      await tx.update(collectionPeriods)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(and(eq(collectionPeriods.id, id), eq(collectionPeriods.status, "draft")));
    } catch (error) {
      if (isUniqueViolation(error)) redirectWith(`/dashboard/pungutan/periode/${id}`, "error", "periode_duplikat");
      throw error;
    }
  });

  revalidatePath("/dashboard/pungutan");
  revalidatePath("/dashboard/pungutan/periode");
  revalidatePath(`/dashboard/pungutan/periode/${id}`);
  redirectWith(`/dashboard/pungutan/periode/${id}`, "sukses", "periode_diperbarui");
}

export async function activateCollectionPeriod(id: string) {
  await requireServerPermission("collections:configure");
  if (!validId(id)) redirectWith("/dashboard/pungutan/periode", "error", "tidak_ditemukan");

  const result = await getDb().update(collectionPeriods)
    .set({ status: "active", updatedAt: new Date() })
    .where(and(eq(collectionPeriods.id, id), eq(collectionPeriods.status, "draft")))
    .returning({ id: collectionPeriods.id });
  if (result.length === 0) redirectWith(`/dashboard/pungutan/periode/${id}`, "error", "status_periode_tidak_valid");

  revalidatePath("/dashboard/pungutan/periode");
  revalidatePath(`/dashboard/pungutan/periode/${id}`);
  redirectWith(`/dashboard/pungutan/periode/${id}`, "sukses", "periode_diaktifkan");
}

export async function closeCollectionPeriod(id: string) {
  const actor = await requireServerPermission("collections:configure");
  if (!validId(id)) redirectWith("/dashboard/pungutan/periode", "error", "tidak_ditemukan");

  const outcome = await getDb().transaction(async (tx): Promise<string | null> => {
    const [period] = await tx
      .select({ id: collectionPeriods.id, status: collectionPeriods.status })
      .from(collectionPeriods)
      .where(eq(collectionPeriods.id, id))
      .for("update")
      .limit(1);
    if (!period) return "tidak_ditemukan";
    if (period.status !== "active") return "status_periode_tidak_valid";

    const [submission] = await tx
      .select({ status: collectionSubmissions.status })
      .from(collectionSubmissions)
      .where(eq(collectionSubmissions.collectionPeriodId, id))
      .for("update")
      .limit(1);

    const [validPayments] = await tx
      .select({ total: count() })
      .from(collectionPayments)
      .innerJoin(
        householdObligations,
        eq(collectionPayments.obligationId, householdObligations.id),
      )
      .where(
        and(
          eq(householdObligations.collectionPeriodId, id),
          isNull(collectionPayments.voidedAt),
        ),
      );

    if (
      !canClosePeriod({
        submissionStatus: submission?.status ?? null,
        validPaymentCount: validPayments?.total ?? 0,
      })
    ) {
      return "periode_belum_selesai";
    }

    await tx
      .update(collectionPeriods)
      .set({ status: "closed", updatedAt: new Date() })
      .where(eq(collectionPeriods.id, id));

    await writeAuditLog(tx, {
      actorId: actor.userId,
      action: "collection_period.closed",
      entityType: "collection_period",
      entityId: id,
      metadata: { fromStatus: "active", toStatus: "closed" },
    });

    return null;
  });

  if (outcome) {
    const fallbackPath = outcome === "tidak_ditemukan"
      ? "/dashboard/pungutan/periode"
      : `/dashboard/pungutan/periode/${id}`;
    redirectWith(fallbackPath, "error", outcome);
  }

  revalidatePath("/dashboard/pungutan/periode");
  revalidatePath(`/dashboard/pungutan/periode/${id}`);
  redirectWith(`/dashboard/pungutan/periode/${id}`, "sukses", "periode_ditutup");
}

export async function createHouseholdObligation(formData: FormData) {
  const actor = await requireServerPermission("collections:configure");
  const parsed = parseObligationInput(formData);
  if (!parsed.success) redirectWith("/dashboard/pungutan/periode", "error", "validasi");

  const db = getDb();
  await db.transaction(async (tx) => {
    const [period] = await tx.select({ id: collectionPeriods.id, status: collectionPeriods.status })
      .from(collectionPeriods)
      .where(eq(collectionPeriods.id, parsed.data.collectionPeriodId))
      .for("update")
      .limit(1);
    if (!period || period.status === "closed") {
      redirectWith(`/dashboard/pungutan/periode/${parsed.data.collectionPeriodId}`, "error", "periode_tertutup");
    }

    const [submission] = await tx
      .select({ status: collectionSubmissions.status })
      .from(collectionSubmissions)
      .where(
        eq(collectionSubmissions.collectionPeriodId, parsed.data.collectionPeriodId),
      )
      .for("update")
      .limit(1);
    if (!canAddObligation(submission?.status)) {
      redirectWith(`/dashboard/pungutan/periode/${period.id}`, "error", "kewajiban_terkunci");
    }

    const [household] = await tx.select({ id: households.id, isActive: households.isActive })
      .from(households)
      .where(eq(households.id, parsed.data.householdId))
      .limit(1);
    if (!household || !household.isActive) {
      redirectWith(`/dashboard/pungutan/periode/${period.id}`, "error", "rumah_tidak_aktif");
    }

    try {
      await tx.insert(householdObligations).values({
        ...parsed.data,
        dibuatOleh: actor.userId,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        redirectWith(`/dashboard/pungutan/periode/${period.id}`, "error", "kewajiban_duplikat");
      }
      throw error;
    }
  });

  revalidatePath(`/dashboard/pungutan/periode/${parsed.data.collectionPeriodId}`);
  redirectWith(`/dashboard/pungutan/periode/${parsed.data.collectionPeriodId}`, "sukses", "kewajiban_dibuat");
}

export async function createCollectionAssignment(formData: FormData) {
  const actor = await requireServerPermission("collections:configure");
  const parsed = assignmentSchema.safeParse({
    collectionPeriodId: formData.get("collectionPeriodId"),
    userId: formData.get("userId"),
  });
  if (!parsed.success) redirectWith("/dashboard/pungutan/periode", "error", "validasi");

  const db = getDb();
  await db.transaction(async (tx) => {
    const [period] = await tx.select({ id: collectionPeriods.id, status: collectionPeriods.status })
      .from(collectionPeriods)
      .where(eq(collectionPeriods.id, parsed.data.collectionPeriodId))
      .for("update")
      .limit(1);
    if (!period || period.status === "closed") {
      redirectWith(`/dashboard/pungutan/periode/${parsed.data.collectionPeriodId}`, "error", "periode_tertutup");
    }

    // Keputusan Tahap 4: satu periode hanya boleh punya satu petugas aktif.
    const [activeAssignment] = await tx
      .select({ id: collectionAssignments.id })
      .from(collectionAssignments)
      .where(
        and(
          eq(collectionAssignments.collectionPeriodId, parsed.data.collectionPeriodId),
          isNull(collectionAssignments.revokedAt),
        ),
      )
      .limit(1);
    if (activeAssignment) {
      redirectWith(
        `/dashboard/pungutan/periode/${period.id}`,
        "error",
        "petugas_sudah_ada",
      );
    }

    const [eligible] = await tx.select({ userId: users.id })
      .from(users)
      .innerJoin(userRoles, eq(userRoles.userId, users.id))
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(and(eq(users.id, parsed.data.userId), eq(users.isActive, true), eq(roles.kode, "PETUGAS_PUNGUTAN")))
      .limit(1);
    if (!eligible) redirectWith(`/dashboard/pungutan/periode/${period.id}`, "error", "bukan_petugas_aktif");

    try {
      await tx.insert(collectionAssignments).values({
        ...parsed.data,
        assignedBy: actor.userId,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        redirectWith(`/dashboard/pungutan/periode/${period.id}`, "error", "petugas_sudah_ada");
      }
      throw error;
    }
  });

  revalidatePath(`/dashboard/pungutan/periode/${parsed.data.collectionPeriodId}`);
  redirectWith(`/dashboard/pungutan/periode/${parsed.data.collectionPeriodId}`, "sukses", "petugas_ditugaskan");
}

export async function revokeCollectionAssignment(id: string, periodId: string) {
  const actor = await requireServerPermission("collections:configure");
  if (!validId(id) || !validId(periodId)) redirectWith("/dashboard/pungutan/periode", "error", "tidak_ditemukan");

  const db = getDb();
  await db.transaction(async (tx) => {
    const [period] = await tx.select({ status: collectionPeriods.status })
      .from(collectionPeriods)
      .where(eq(collectionPeriods.id, periodId))
      .for("update")
      .limit(1);
    if (!period || period.status === "closed") {
      redirectWith(`/dashboard/pungutan/periode/${periodId}`, "error", "periode_tertutup");
    }

    const result = await tx.update(collectionAssignments)
      .set({ revokedAt: new Date(), revokedBy: actor.userId })
      .where(and(
        eq(collectionAssignments.id, id),
        eq(collectionAssignments.collectionPeriodId, periodId),
        isNull(collectionAssignments.revokedAt),
      ))
      .returning({ id: collectionAssignments.id });
    if (result.length === 0) {
      redirectWith(`/dashboard/pungutan/periode/${periodId}`, "error", "penugasan_tidak_ditemukan");
    }
  });

  revalidatePath(`/dashboard/pungutan/periode/${periodId}`);
  redirectWith(`/dashboard/pungutan/periode/${periodId}`, "sukses", "penugasan_dicabut");
}
