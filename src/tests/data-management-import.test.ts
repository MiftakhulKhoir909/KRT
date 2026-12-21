import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  writeAuditLog: vi.fn(),
  autoEnroll: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ getDb: mocks.getDb }));
vi.mock("@/features/audit/service", () => ({
  writeAuditLog: mocks.writeAuditLog,
}));
vi.mock("@/features/households/enrollment", () => ({
  autoEnrollActiveHousehold: mocks.autoEnroll,
}));

import {
  collectionAssignments,
  collectionPeriods,
  collectionTypes,
  householdObligations,
  households,
} from "@/db/schema";
import {
  commitImportForActor,
  DataImportError,
  previewImportForActor,
} from "@/features/data-management/import-service";
import type { RoleCode } from "@/features/auth/roles";

import { createWorkbookBytes } from "./helpers/xlsx";

process.env.AUTH_SECRET =
  process.env.AUTH_SECRET ?? "rahasia-uji-impor-manajemen-data";

const ACTOR = {
  userId: "11111111-1111-4111-8111-111111111111",
  roles: ["SUPER_ADMIN"] as RoleCode[],
};

const HOUSEHOLD_HEADERS = [
  "Kode Rumah",
  "Nama Kepala Keluarga",
  "Status",
  "Catatan",
];
const MONTHLY_HEADERS = [
  "Nama Iuran",
  "Nominal",
  "Bulan Mulai",
  "Bulan Berakhir",
  "Petugas Pemungutan",
];

interface RecordedOperation {
  type: "execute" | "insert" | "update" | "delete";
  table?: unknown;
  values?: Record<string, unknown>[];
}

function thenable<T>(promise: Promise<T>) {
  return {
    then: promise.then.bind(promise),
    catch: promise.catch.bind(promise),
    finally: promise.finally.bind(promise),
  };
}

function rejectOrResolve<T>(value: T | Error): Promise<T> {
  return value instanceof Error ? Promise.reject(value) : Promise.resolve(value);
}

function createFakeDb() {
  const selectQueue: unknown[] = [];
  const insertQueue: unknown[] = [];
  const operations: RecordedOperation[] = [];

  function pop(queue: unknown[]): unknown {
    return queue.shift() ?? [];
  }

  const client = {
    select() {
      const promise = rejectOrResolve<unknown[]>(pop(selectQueue) as never);
      const chain = {
        from: () => chain,
        innerJoin: () => chain,
        leftJoin: () => chain,
        where: () => chain,
        orderBy: () => chain,
        groupBy: () => chain,
        for: () => chain,
        limit: () => chain,
        ...thenable(promise),
      };
      return chain;
    },
    insert(table: unknown) {
      return {
        values(values: Record<string, unknown> | Record<string, unknown>[]) {
          operations.push({
            type: "insert",
            table,
            values: Array.isArray(values) ? values : [values],
          });
          const promise = rejectOrResolve<unknown[]>(pop(insertQueue) as never);
          const result = {
            onConflictDoNothing() {
              return result;
            },
            returning() {
              return promise;
            },
            ...thenable(promise),
          };
          return result;
        },
      };
    },
    execute() {
      operations.push({ type: "execute" });
      return Promise.resolve([]);
    },
    async transaction<T>(callback: (tx: unknown) => Promise<T>): Promise<T> {
      const snapshot = operations.length;
      try {
        return await callback(client);
      } catch (error) {
        operations.length = snapshot;
        throw error;
      }
    },
  };

  return {
    client,
    operations,
    writes() {
      return operations.filter((operation) => operation.type !== "execute");
    },
    queueSelects(...values: unknown[]) {
      selectQueue.push(...values);
    },
    queueInserts(...values: unknown[]) {
      insertQueue.push(...values);
    },
  };
}

async function householdWorkbook(
  rows: (string | null)[][],
): Promise<Uint8Array> {
  return createWorkbookBytes({
    sheetName: "Data Rumah",
    headers: HOUSEHOLD_HEADERS,
    rows,
  });
}

async function monthlyWorkbook(
  rows: (string | number | null)[][],
): Promise<Uint8Array> {
  return createWorkbookBytes({
    sheetName: "Iuran Bulanan",
    headers: MONTHLY_HEADERS,
    rows,
  });
}

const NOW = new Date("2026-12-20T03:00:00.000Z");
const COLLECTOR_ID = "22222222-2222-4222-8222-222222222222";
const COLLECTORS = [
  {
    id: COLLECTOR_ID,
    nama: "Budi Santoso",
    email: "budi@kasrt.test",
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.writeAuditLog.mockResolvedValue(undefined);
  mocks.autoEnroll.mockResolvedValue(0);
});

describe("otorisasi dan pembatasan jenis impor", () => {
  it("menolak Petugas Pungutan dan jenis transaksi keuangan", async () => {
    const bytes = await householdWorkbook([["R-001", "Budi", "Aktif", null]]);

    await expect(
      previewImportForActor({
        actor: {
          userId: "u-petugas",
          roles: ["PETUGAS_PUNGUTAN"],
        },
        jenis: "rumah_tangga",
        fileName: "rumah.xlsx",
        bytes,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "AKSES_DITOLAK" });

    await expect(
      previewImportForActor({
        actor: {
          userId: "u-bendahara",
          roles: ["BENDAHARA"],
        },
        jenis: "rumah_tangga",
        fileName: "rumah.xlsx",
        bytes,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "AKSES_DITOLAK" });

    for (const forbidden of [
      "pembayaran",
      "pengajuan",
      "settlement",
      "buku_kas",
      "laporan_keuangan",
      "transaksi",
    ]) {
      await expect(
        previewImportForActor({
          actor: ACTOR,
          jenis: forbidden,
          fileName: "apapun.xlsx",
          bytes,
          now: NOW,
        }),
      ).rejects.toMatchObject({ code: "JENIS_TIDAK_DIKENAL" });
    }
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
});

describe("pratinjau impor", () => {
  it("menghasilkan ringkasan tanpa menulis ke database", async () => {
    const fake = createFakeDb();
    fake.queueSelects([{ kode: "R-OLD" }]);
    mocks.getDb.mockReturnValue(fake.client);

    const bytes = await householdWorkbook([
      ["R-001", "Budi", "Aktif", "Catatan"],
      ["r-001", "Duplikat dalam berkas", "Aktif", null],
      ["R-OLD", "Sudah ada", "Nonaktif", null],
      ["R-002", "Andi", "Mungkin", null],
    ]);

    const preview = await previewImportForActor({
      actor: ACTOR,
      jenis: "rumah_tangga",
      fileName: "C:\\data\\Rumah Warga.xlsx",
      bytes,
      now: NOW,
    });

    expect(preview.fileName).toBe("Rumah Warga.xlsx");
    expect(preview.summary).toEqual({
      totalRows: 4,
      validRows: 1,
      invalidRows: 1,
      duplicateRows: 2,
    });
    expect(preview.requiresPartialConfirmation).toBe(true);
    expect(preview.canImport).toBe(true);
    expect(preview.token.split(".")).toHaveLength(2);
    expect(fake.writes()).toEqual([]);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
    expect(preview.rows.find((row) => row.rowNumber === 3)?.messages.join(" ")).toContain(
      "duplikat dengan baris 2",
    );
    expect(preview.rows.find((row) => row.rowNumber === 4)?.messages.join(" ")).toContain(
      "sudah terdaftar",
    );
  });

  it("membatasi total periode bulanan per impor dan menolak semua baris invalid", async () => {
    const fake = createFakeDb();
    fake.queueSelects([], COLLECTORS);
    mocks.getDb.mockReturnValue(fake.client);

    const rows = Array.from({ length: 5 }, (_, index) => [
      `Iuran ${index + 1}`,
      20000,
      "2027-01",
      "2031-12",
      "Budi Santoso",
    ]);
    const preview = await previewImportForActor({
      actor: ACTOR,
      jenis: "iuran_bulanan",
      fileName: "iuran.xlsx",
      bytes: await monthlyWorkbook(rows),
      now: NOW,
    });
    expect(preview.summary).toEqual({
      totalRows: 5,
      validRows: 4,
      invalidRows: 1,
      duplicateRows: 0,
    });
    expect(preview.rows[4]?.messages.join(" ")).toContain("melebihi batas 240");

    const allInvalid = await previewImportForActor({
      actor: ACTOR,
      jenis: "rumah_tangga",
      fileName: "rusak.xlsx",
      bytes: await householdWorkbook([["", "Tanpa kode", "Salah", null]]),
      now: NOW,
    });
    expect(allInvalid.canImport).toBe(false);
    expect(allInvalid.summary).toEqual({
      totalRows: 1,
      validRows: 0,
      invalidRows: 1,
      duplicateRows: 0,
    });
  });
});

describe("konfirmasi impor dan atomisitas transaksi", () => {
  it("menolak konfirmasi tanpa token sah, token aktor lain, berkas berubah, atau kedaluwarsa", async () => {
    const bytes = await householdWorkbook([["R-001", "Budi", "Aktif", null]]);
    const makePreview = async (actor = ACTOR) => {
      const fake = createFakeDb();
      fake.queueSelects([]);
      mocks.getDb.mockReturnValue(fake.client);
      return previewImportForActor({
        actor,
        jenis: "rumah_tangga",
        fileName: "rumah.xlsx",
        bytes,
        now: NOW,
      });
    };

    const preview = await makePreview();

    const noTokenDb = createFakeDb();
    mocks.getDb.mockReturnValue(noTokenDb.client);
    await expect(
      commitImportForActor({
        actor: ACTOR,
        jenis: "rumah_tangga",
        fileName: "rumah.xlsx",
        bytes,
        token: "",
        allowPartial: false,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "TOKEN_TIDAK_VALID" });
    expect(noTokenDb.writes()).toEqual([]);

    const otherActorDb = createFakeDb();
    mocks.getDb.mockReturnValue(otherActorDb.client);
    await expect(
      commitImportForActor({
        actor: { userId: "user-lain", roles: ["SUPER_ADMIN"] },
        jenis: "rumah_tangga",
        fileName: "rumah.xlsx",
        bytes,
        token: preview.token,
        allowPartial: false,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "TOKEN_TIDAK_VALID" });

    const changedBytes = await householdWorkbook([
      ["R-001", "Budi Diubah", "Aktif", null],
    ]);
    const changedDb = createFakeDb();
    mocks.getDb.mockReturnValue(changedDb.client);
    await expect(
      commitImportForActor({
        actor: ACTOR,
        jenis: "rumah_tangga",
        fileName: "rumah.xlsx",
        bytes: changedBytes,
        token: preview.token,
        allowPartial: false,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "TOKEN_TIDAK_VALID" });
    expect(changedDb.writes()).toEqual([]);

    const expiredDb = createFakeDb();
    mocks.getDb.mockReturnValue(expiredDb.client);
    await expect(
      commitImportForActor({
        actor: ACTOR,
        jenis: "rumah_tangga",
        fileName: "rumah.xlsx",
        bytes,
        token: preview.token,
        allowPartial: false,
        now: new Date(NOW.getTime() + 31 * 60 * 1000),
      }),
    ).rejects.toMatchObject({ code: "TOKEN_KEDALUWARSA" });
    expect(expiredDb.writes()).toEqual([]);
  });

  it("tidak menyimpan apa pun sebelum konfirmasi dan mewajibkan allowPartial bila ada baris bermasalah", async () => {
    const bytes = await householdWorkbook([
      ["R-001", "Budi", "Aktif", null],
      ["R-DUP", "Sudah Ada", "Nonaktif", null],
      ["R-002", "Siti", "Nonaktif", null],
      ["R-003", "Andi", "Salah", null],
    ]);

    const previewFake = createFakeDb();
    previewFake.queueSelects([{ kode: "R-DUP" }]);
    mocks.getDb.mockReturnValue(previewFake.client);
    const preview = await previewImportForActor({
      actor: ACTOR,
      jenis: "rumah_tangga",
      fileName: "rumah.xlsx",
      bytes,
      now: NOW,
    });
    expect(preview.summary).toEqual({
      totalRows: 4,
      validRows: 2,
      invalidRows: 1,
      duplicateRows: 1,
    });
    expect(previewFake.writes()).toEqual([]);

    const strictDb = createFakeDb();
    strictDb.queueSelects([{ kode: "R-DUP" }]);
    mocks.getDb.mockReturnValue(strictDb.client);
    await expect(
      commitImportForActor({
        actor: ACTOR,
        jenis: "rumah_tangga",
        fileName: "rumah.xlsx",
        bytes,
        token: preview.token,
        allowPartial: false,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "BARIS_BERMASALAH" });
    expect(strictDb.writes()).toEqual([]);
    expect(mocks.autoEnroll).not.toHaveBeenCalled();

    const partialDb = createFakeDb();
    partialDb.queueSelects([{ kode: "R-DUP" }]);
    partialDb.queueInserts([
      { id: "h1", isActive: true },
      { id: "h2", isActive: false },
    ]);
    mocks.getDb.mockReturnValue(partialDb.client);

    const result = await commitImportForActor({
      actor: ACTOR,
      jenis: "rumah_tangga",
      fileName: "rumah.xlsx",
      bytes,
      token: preview.token,
      allowPartial: true,
      now: NOW,
    });

    expect(result.summary).toEqual({
      totalRows: 4,
      importedRows: 2,
      skippedDuplicateRows: 1,
      skippedInvalidRows: 1,
    });
    expect(result.rows.map((row) => row.outcome)).toEqual([
      "imported",
      "skipped_duplicate",
      "imported",
      "skipped_invalid",
    ]);

    const inserts = partialDb.writes();
    expect(inserts).toHaveLength(1);
    expect(inserts[0]?.type).toBe("insert");
    expect(inserts[0]?.table).toBe(households);
    expect(inserts[0]?.values).toEqual([
      {
        kode: "R-001",
        namaKepalaKeluarga: "Budi",
        isActive: true,
        catatan: null,
      },
      {
        kode: "R-002",
        namaKepalaKeluarga: "Siti",
        isActive: false,
        catatan: null,
      },
    ]);
    // Hanya rumah aktif yang di-enroll ke periode berjalan.
    expect(mocks.autoEnroll).toHaveBeenCalledTimes(1);
    expect(mocks.autoEnroll).toHaveBeenCalledWith(
      partialDb.client,
      ACTOR.userId,
      "h1",
    );
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(
      partialDb.client,
      expect.objectContaining({
        actorId: ACTOR.userId,
        action: "data_import.completed",
        metadata: expect.objectContaining({
          jenis: "rumah_tangga",
          importedRows: 2,
          skippedDuplicateRows: 1,
          skippedInvalidRows: 1,
          allowPartial: true,
        }),
      }),
    );
    expect(partialDb.operations.some((op) => op.type === "update" || op.type === "delete")).toBe(false);
  });

  it("menggabungkan seluruh penyimpanan dalam satu transaksi dan rollback saat gagal", async () => {
    const bytes = await householdWorkbook([
      ["R-001", "Budi", "Aktif", null],
      ["R-002", "Siti", "Aktif", null],
    ]);
    const previewFake = createFakeDb();
    previewFake.queueSelects([]);
    mocks.getDb.mockReturnValue(previewFake.client);
    const preview = await previewImportForActor({
      actor: ACTOR,
      jenis: "rumah_tangga",
      fileName: "rumah.xlsx",
      bytes,
      now: NOW,
    });

    const conflictError = Object.assign(new Error("duplicate key"), {
      code: "23505",
    });
    const conflictDb = createFakeDb();
    conflictDb.queueSelects([]);
    conflictDb.queueInserts(conflictError);
    mocks.getDb.mockReturnValue(conflictDb.client);
    await expect(
      commitImportForActor({
        actor: ACTOR,
        jenis: "rumah_tangga",
        fileName: "rumah.xlsx",
        bytes,
        token: preview.token,
        allowPartial: false,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "KONFLIK_DATA" });
    expect(conflictDb.writes()).toEqual([]);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
    expect(mocks.autoEnroll).not.toHaveBeenCalled();

    const failureDb = createFakeDb();
    failureDb.queueSelects([]);
    failureDb.queueInserts(new Error("koneksi database terputus"));
    mocks.getDb.mockReturnValue(failureDb.client);
    await expect(
      commitImportForActor({
        actor: ACTOR,
        jenis: "rumah_tangga",
        fileName: "rumah.xlsx",
        bytes,
        token: preview.token,
        allowPartial: false,
        now: NOW,
      }),
    ).rejects.toThrow("koneksi database terputus");
    expect(failureDb.writes()).toEqual([]);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("mengimpor iuran bulanan baru secara atomik dengan periode, penugasan, dan kewajiban", async () => {
    const bytes = await monthlyWorkbook([
      ["Keamanan", 20000, "2027-01", "2027-02", "Budi Santoso"],
      ["KEAMANAN", 15000, "2027-01", "2027-02", "budi@kasrt.test"],
      ["Kebersihan", 0, "2027-01", "2027-02", "Budi Santoso"],
    ]);

    const previewFake = createFakeDb();
    previewFake.queueSelects([{ nama: "Kebersihan Lama" }], COLLECTORS);
    mocks.getDb.mockReturnValue(previewFake.client);
    const preview = await previewImportForActor({
      actor: ACTOR,
      jenis: "iuran_bulanan",
      fileName: "iuran.xlsx",
      bytes,
      now: NOW,
    });
    expect(preview.summary).toEqual({
      totalRows: 3,
      validRows: 1,
      invalidRows: 1,
      duplicateRows: 1,
    });
    expect(previewFake.writes()).toEqual([]);

    const fake = createFakeDb();
    fake.queueSelects(
      [{ nama: "Kebersihan Lama" }],
      COLLECTORS,
      [{ id: "home-1" }, { id: "home-2" }],
    );
    fake.queueInserts(
      [{ id: "type-1" }],
      [{ id: "period-1" }],
      [],
      [],
      [{ id: "period-2" }],
      [],
      [],
    );
    mocks.getDb.mockReturnValue(fake.client);

    const result = await commitImportForActor({
      actor: ACTOR,
      jenis: "iuran_bulanan",
      fileName: "iuran.xlsx",
      bytes,
      token: preview.token,
      allowPartial: true,
      now: NOW,
    });

    expect(result.summary).toEqual({
      totalRows: 3,
      importedRows: 1,
      skippedDuplicateRows: 1,
      skippedInvalidRows: 1,
    });

    const inserts = fake.writes().filter((op) => op.type === "insert");
    expect(inserts.map((op) => op.table)).toEqual([
      collectionTypes,
      collectionPeriods,
      collectionAssignments,
      householdObligations,
      collectionPeriods,
      collectionAssignments,
      householdObligations,
    ]);
    expect(inserts[0]?.values?.[0]).toMatchObject({
      nama: "Keamanan",
      nominalStandar: 20000,
      monthlyMode: true,
      monthlyNominal: 20000,
      startMonth: "2027-01",
      endMonth: "2027-02",
      defaultCollectorId: COLLECTOR_ID,
      isActive: true,
    });
    expect(inserts[1]?.values?.[0]).toMatchObject({
      collectionTypeId: "type-1",
      nominalKewajiban: 20000,
      status: "active",
    });
    expect(inserts[2]?.values?.[0]).toMatchObject({
      collectionPeriodId: "period-1",
      userId: COLLECTOR_ID,
      assignedBy: ACTOR.userId,
    });
    expect(inserts[3]?.values).toHaveLength(2);
    expect(inserts[3]?.values?.[0]).toMatchObject({
      householdId: "home-1",
      collectionPeriodId: "period-1",
      nominalKewajiban: 20000,
      status: "included",
    });
    expect(inserts[4]?.values?.[0]).toMatchObject({
      collectionTypeId: "type-1",
      nama: expect.any(String),
    });

    expect(mocks.writeAuditLog).toHaveBeenCalledTimes(2);
    expect(mocks.writeAuditLog).toHaveBeenNthCalledWith(
      1,
      fake.client,
      expect.objectContaining({
        action: "monthly_collection.created",
        entityType: "collection_type",
        entityId: "type-1",
        metadata: expect.objectContaining({ source: "excel_import", periodCount: 2 }),
      }),
    );
    expect(mocks.writeAuditLog).toHaveBeenNthCalledWith(
      2,
      fake.client,
      expect.objectContaining({
        action: "data_import.completed",
        entityType: "data_import",
      }),
    );
    expect(
      fake.operations.some((op) => op.type === "update" || op.type === "delete"),
    ).toBe(false);
  });

  it("melempar DataImportError yang dapat dikenali pemanggil", async () => {
    await expect(
      previewImportForActor({
        actor: ACTOR,
        jenis: "tidak_ada",
        fileName: "x.xlsx",
        bytes: new Uint8Array([1]),
        now: NOW,
      }),
    ).rejects.toBeInstanceOf(DataImportError);
  });
});
