import "server-only";

import { and, asc, count, eq, ilike, or } from "drizzle-orm";

import { getDb } from "@/db";
import { households } from "@/db/schema";
import { hasPermission } from "@/features/auth/roles";
import { requireServerPermission } from "@/server/authorization";

const PAGE_SIZE = 25;

export async function listActiveHouseholdsCount() {
  await requireServerPermission("collections:configure");
  const [row] = await getDb().select({ total: count() }).from(households).where(eq(households.isActive, true));
  return row?.total ?? 0;
}

export async function listHouseholds(options: {
  q?: string;
  status?: "active" | "inactive" | "all";
  page?: number;
}) {
  await requireServerPermission("households:view");
  const page = Number.isSafeInteger(options.page) && (options.page ?? 0) > 0 ? options.page! : 1;
  const filters = [];
  const q = options.q?.trim();
  if (q) {
    filters.push(or(ilike(households.kode, `%${q}%`), ilike(households.namaKepalaKeluarga, `%${q}%`))!);
  }
  if (options.status === "active") filters.push(eq(households.isActive, true));
  if (options.status === "inactive") filters.push(eq(households.isActive, false));
  const where = filters.length > 0 ? and(...filters) : undefined;

  const [rows, totalRows] = await Promise.all([
    getDb().select({
      id: households.id,
      kode: households.kode,
      namaKepalaKeluarga: households.namaKepalaKeluarga,
      isActive: households.isActive,
      createdAt: households.createdAt,
      updatedAt: households.updatedAt,
    }).from(households).where(where)
      .orderBy(asc(households.kode))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    getDb().select({ total: count() }).from(households).where(where),
  ]);

  return {
    rows,
    page,
    pageSize: PAGE_SIZE,
    total: totalRows[0]?.total ?? 0,
    totalPages: Math.max(1, Math.ceil((totalRows[0]?.total ?? 0) / PAGE_SIZE)),
  };
}

export async function getHousehold(id: string) {
  const actor = await requireServerPermission("households:view");
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  const [row] = await getDb().select().from(households).where(eq(households.id, id)).limit(1);
  if (!row) return null;
  return hasPermission(actor.roles, "households:manage")
    ? row
    : { ...row, catatan: null };
}
