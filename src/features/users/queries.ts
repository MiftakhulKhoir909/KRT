import "server-only";

import { and, asc, count, eq, ilike, inArray, or } from "drizzle-orm";

import { getDb } from "@/db";
import { roles, userRoles, users } from "@/db/schema";
import { requireServerPermission } from "@/server/authorization";

const PAGE_SIZE = 25;

export async function listUsers(options: {
  q?: string;
  status?: "active" | "inactive" | "all";
  page?: number;
}) {
  await requireServerPermission("users:manage");
  const page =
    Number.isSafeInteger(options.page) && (options.page ?? 0) > 0
      ? options.page!
      : 1;
  const filters = [];
  const q = options.q?.trim();
  if (q) {
    filters.push(or(ilike(users.nama, `%${q}%`), ilike(users.email, `%${q}%`))!);
  }
  if (options.status === "active") filters.push(eq(users.isActive, true));
  if (options.status === "inactive") filters.push(eq(users.isActive, false));
  const where = filters.length > 0 ? and(...filters) : undefined;

  const [rows, totalRows] = await Promise.all([
    getDb()
      .select({
        id: users.id,
        nama: users.nama,
        email: users.email,
        isActive: users.isActive,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(where)
      .orderBy(asc(users.nama))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    getDb().select({ total: count() }).from(users).where(where),
  ]);

  const ids = rows.map((row) => row.id);
  const roleRows =
    ids.length === 0
      ? []
      : await getDb()
          .select({ userId: userRoles.userId, kode: roles.kode })
          .from(userRoles)
          .innerJoin(roles, eq(userRoles.roleId, roles.id))
          .where(inArray(userRoles.userId, ids));

  const rolesByUser = new Map<string, string[]>();
  for (const row of roleRows) {
    const current = rolesByUser.get(row.userId) ?? [];
    current.push(row.kode);
    rolesByUser.set(row.userId, current);
  }

  const total = totalRows[0]?.total ?? 0;
  return {
    rows: rows.map((row) => ({
      ...row,
      roles: (rolesByUser.get(row.id) ?? []).sort(),
    })),
    page,
    total,
    pageSize: PAGE_SIZE,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function getUserDetail(id: string) {
  await requireServerPermission("users:manage");
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;

  const [user] = await getDb()
    .select({
      id: users.id,
      nama: users.nama,
      email: users.email,
      isActive: users.isActive,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  if (!user) return null;

  const roleRows = await getDb()
    .select({ kode: roles.kode })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, id));

  return { ...user, roles: roleRows.map((row) => row.kode).sort() };
}

export async function listRoleOptions() {
  await requireServerPermission("users:manage");
  return getDb()
    .select({
      id: roles.id,
      kode: roles.kode,
      nama: roles.nama,
      deskripsi: roles.deskripsi,
    })
    .from(roles)
    .orderBy(asc(roles.nama));
}
