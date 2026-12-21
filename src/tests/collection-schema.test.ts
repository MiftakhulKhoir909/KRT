import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";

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
import {
  collectionPeriodSchema,
  collectionTypeSchema,
  householdObligationSchema,
} from "@/features/collections/schemas";

const uuid = "7f6d5f73-2d4d-45a9-ae38-0a792d4b8ac1";

describe("skema data dasar Tahap 2", () => {
  it("mendefinisikan tabel jenis, periode, kewajiban, dan penugasan", () => {
    expect(getTableConfig(collectionTypes).name).toBe("collection_types");
    expect(getTableConfig(collectionPeriods).name).toBe("collection_periods");
    expect(getTableConfig(householdObligations).name).toBe("household_obligations");
    expect(getTableConfig(collectionAssignments).name).toBe("collection_assignments");
  });

  it("menghubungkan data master dengan foreign key dan uniqueness", () => {
    const period = getTableConfig(collectionPeriods);
    const obligation = getTableConfig(householdObligations);
    const assignment = getTableConfig(collectionAssignments);

    expect(period.foreignKeys.some((key) => key.reference().foreignTable === collectionTypes)).toBe(true);
    expect(obligation.foreignKeys.some((key) => key.reference().foreignTable === households)).toBe(true);
    expect(obligation.foreignKeys.some((key) => key.reference().foreignTable === collectionPeriods)).toBe(true);
    expect(obligation.foreignKeys.some((key) => key.reference().foreignTable === users)).toBe(true);
    expect(obligation.uniqueConstraints.some((item) => item.columns.map((column) => column.name).join(",") === "household_id,collection_period_id")).toBe(true);
    expect(assignment.foreignKeys.some((key) => key.reference().foreignTable === users)).toBe(true);
  });

  it("menjaga multi-petugas dengan unique index aktif", () => {
    const config = getTableConfig(collectionAssignments);
    expect(config.indexes.some((item) => item.config.name === "collection_assignments_active_unique" && item.config.unique)).toBe(true);
  });

  it("mempertahankan fondasi pengguna dan role", () => {
    expect(getTableConfig(roles).name).toBe("roles");
    expect(getTableConfig(userRoles).name).toBe("user_roles");
  });
});

describe("validasi input pungutan Tahap 2", () => {
  it("menerima nominal Rupiah integer non-negatif dan menolak pecahan", () => {
    const base = { nama: "Kebersihan", deskripsi: "", aturanFrekuensi: "bulanan", ketentuanPembayaran: "" };
    expect(collectionTypeSchema.safeParse({ ...base, nominalStandar: "0" }).success).toBe(true);
    expect(collectionTypeSchema.safeParse({ ...base, nominalStandar: "1000.5" }).success).toBe(false);
    expect(collectionTypeSchema.safeParse({ ...base, nominalStandar: "9007199254740992" }).success).toBe(false);
  });

  it("menolak tanggal akhir yang lebih awal dari tanggal mulai", () => {
    const result = collectionPeriodSchema.safeParse({
      collectionTypeId: uuid,
      nama: "Januari 2027",
      tanggalMulai: "2027-01-31",
      tanggalSelesai: "2027-01-01",
      nominalKewajiban: "0",
    });
    expect(result.success).toBe(false);
  });

  it("mewajibkan alasan dan menyimpan pengecualian dengan kewajiban nol", () => {
    const excluded = householdObligationSchema.safeParse({
      householdId: uuid,
      collectionPeriodId: uuid,
      nominalKewajiban: "25000",
      status: "exempt",
      catatan: "",
      alasanPengecualian: "Rumah kosong",
    });
    expect(excluded.success).toBe(true);
    if (excluded.success) expect(excluded.data.nominalKewajiban).toBe(0);

    const missingReason = householdObligationSchema.safeParse({
      householdId: uuid,
      collectionPeriodId: uuid,
      nominalKewajiban: "0",
      status: "exempt",
      catatan: "",
      alasanPengecualian: "",
    });
    expect(missingReason.success).toBe(false);
  });
});
