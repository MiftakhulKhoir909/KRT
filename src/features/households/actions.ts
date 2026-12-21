"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { households } from "@/db/schema";
import { requireServerPermission } from "@/server/authorization";

import { autoEnrollActiveHousehold } from "./enrollment";
import { parseHouseholdInput } from "./schemas";

function redirectWith(path: string, key: "sukses" | "error", value: string): never {
  const query = new URLSearchParams({ [key]: value });
  redirect(`${path}?${query.toString()}`);
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

export async function createHousehold(formData: FormData) {
  const actor = await requireServerPermission("households:manage");
  const parsed = parseHouseholdInput(formData);
  if (!parsed.success) redirectWith("/dashboard/rumah", "error", "validasi");

  try {
    await getDb().transaction(async (tx) => {
      const [created] = await tx.insert(households).values(parsed.data).returning({ id: households.id });
      if (created?.id) await autoEnrollActiveHousehold(tx, actor.userId, created.id);
    });
  } catch (error) {
    if (isUniqueViolation(error)) redirectWith("/dashboard/rumah", "error", "duplikat");
    console.error("Gagal membuat rumah", error);
    redirectWith("/dashboard/rumah", "error", "gagal_simpan");
  }

  revalidatePath("/dashboard/rumah");
  redirectWith("/dashboard/rumah", "sukses", "rumah_dibuat");
}

export async function updateHousehold(id: string, formData: FormData) {
  await requireServerPermission("households:manage");
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) redirectWith("/dashboard/rumah", "error", "tidak_ditemukan");
  const parsed = parseHouseholdInput(formData);
  if (!parsed.success) redirectWith(`/dashboard/rumah/${id}`, "error", "validasi");

  try {
    const result = await getDb().update(households)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(households.id, id))
      .returning({ id: households.id });
    if (result.length === 0) redirectWith("/dashboard/rumah", "error", "tidak_ditemukan");
  } catch (error) {
    if (isUniqueViolation(error)) redirectWith(`/dashboard/rumah/${id}`, "error", "duplikat");
    console.error("Gagal memperbarui rumah", error);
    redirectWith(`/dashboard/rumah/${id}`, "error", "gagal_simpan");
  }

  revalidatePath("/dashboard/rumah");
  revalidatePath(`/dashboard/rumah/${id}`);
  redirectWith(`/dashboard/rumah/${id}`, "sukses", "rumah_diperbarui");
}

export async function setHouseholdActive(id: string, formData: FormData) {
  const actor = await requireServerPermission("households:manage");
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) redirectWith("/dashboard/rumah", "error", "tidak_ditemukan");
  const active = formData.get("isActive");
  if (active !== "true" && active !== "false") {
    redirectWith(`/dashboard/rumah/${id}`, "error", "validasi");
  }

  let result: { id: string }[];
  try {
    result = await getDb().transaction(async (tx) => {
      const updated = await tx.update(households)
        .set({ isActive: active === "true", updatedAt: new Date() })
        .where(eq(households.id, id))
        .returning({ id: households.id });
      if (active === "true" && updated[0]?.id) {
        await autoEnrollActiveHousehold(tx, actor.userId, updated[0].id);
      }
      return updated;
    });
  } catch (error) {
    console.error("Gagal memperbarui status rumah", error);
    redirectWith(`/dashboard/rumah/${id}`, "error", "gagal_simpan");
  }

  if (result.length === 0) redirectWith("/dashboard/rumah", "error", "tidak_ditemukan");
  revalidatePath("/dashboard/rumah");
  revalidatePath(`/dashboard/rumah/${id}`);
  redirectWith(`/dashboard/rumah/${id}`, "sukses", "status_rumah_diperbarui");
}
