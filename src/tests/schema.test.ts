import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";

import { households, roles, userRoles, users } from "@/db/schema";

describe("skema Tahap 1", () => {
  it("memuat empat tabel yang diminta", () => {
    expect(getTableConfig(users).name).toBe("users");
    expect(getTableConfig(roles).name).toBe("roles");
    expect(getTableConfig(userRoles).name).toBe("user_roles");
    expect(getTableConfig(households).name).toBe("households");
  });

  it("memiliki unique email dan kode rumah", () => {
    const usersConfig = getTableConfig(users);
    const householdsConfig = getTableConfig(households);

    expect(usersConfig.uniqueConstraints.some((item) =>
      item.columns.some((column) => column.name === "email"),
    )).toBe(true);

    expect(householdsConfig.uniqueConstraints.some((item) =>
      item.columns.some((column) => column.name === "kode"),
    )).toBe(true);
  });

  it("memiliki relasi user_roles ke users dan roles", () => {
    const config = getTableConfig(userRoles);

    expect(config.foreignKeys).toHaveLength(2);
    expect(config.foreignKeys.some((item) =>
      item.reference().foreignTable === users,
    )).toBe(true);
    expect(config.foreignKeys.some((item) =>
      item.reference().foreignTable === roles,
    )).toBe(true);
  });
});
