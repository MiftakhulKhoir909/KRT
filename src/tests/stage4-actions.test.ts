import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  requireServerPermission: vi.fn(),
  writeAuditLog: vi.fn(),
  redirect: vi.fn(),
  revalidatePath: vi.fn(),
  uploadPrivateObject: vi.fn(),
  downloadPrivateObject: vi.fn(),
  deleteOrphanObject: vi.fn(),
  isObjectStorageConfigured: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ getDb: mocks.getDb }));
vi.mock("@/features/audit/service", () => ({
  writeAuditLog: mocks.writeAuditLog,
}));
vi.mock("@/server/authorization", () => ({
  requireServerPermission: mocks.requireServerPermission,
}));
vi.mock("@/features/finance/storage", () => ({
  uploadPrivateObject: mocks.uploadPrivateObject,
  downloadPrivateObject: mocks.downloadPrivateObject,
  deleteOrphanObject: mocks.deleteOrphanObject,
  isObjectStorageConfigured: mocks.isObjectStorageConfigured,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import {
  cashTransactions,
  collectionAssignments,
  collectionSettlements,
  collectionSubmissions,
  transactionAttachments,
} from "@/db/schema";
import { createCollectionAssignment } from "@/features/collections/actions";
import {
  correctManualTransaction,
  correctSettlementTransaction,
  createManualTransaction,
  settleSubmission,
  updateTransactionPublication,
  uploadTransactionProof,
  voidCashTransaction,
} from "@/features/finance/actions";
import { MAX_ATTACHMENT_BYTES } from "@/features/finance/logic";

const ACTOR = "11111111-1111-4111-8111-111111111111";
const PERIOD = "33333333-3333-4333-8333-333333333333";
const SUBMISSION = "88888888-8888-4888-8888-888888888888";
const SETTLEMENT = "99999999-9999-4999-8999-999999999999";
const TX = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TX2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ATTACHMENT = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const COLLECTOR = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

interface RecordedOperation {
  type: "insert" | "update" | "delete";
  table: unknown;
  values?: Record<string, unknown>;
}

function rejectOrResolve<T>(value: T | Error): Promise<T> {
  if (value instanceof Error) return Promise.reject(value);
  return Promise.resolve(value);
}

function thenable<T>(promise: Promise<T>) {
  return {
    then: promise.then.bind(promise),
    catch: promise.catch.bind(promise),
    finally: promise.finally.bind(promise),
  };
}

function createFakeDb() {
  const selectQueue: unknown[] = [];
  const insertQueue: unknown[] = [];
  const updateQueue: unknown[] = [];
  const operations: RecordedOperation[] = [];

  function pop(queue: unknown[]): unknown {
    return queue.shift() ?? [];
  }

  const client = {
    select() {
      const promise = rejectOrResolve<unknown[]>(pop(selectQueue) as never);
      const chain = {
        from() {
          return chain;
        },
        innerJoin() {
          return chain;
        },
        leftJoin() {
          return chain;
        },
        where() {
          return chain;
        },
        orderBy() {
          return chain;
        },
        groupBy() {
          return chain;
        },
        for() {
          return chain;
        },
        limit() {
          return chain;
        },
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
            values: values as Record<string, unknown>,
          });
          const promise = rejectOrResolve<unknown[]>(pop(insertQueue) as never);
          return {
            returning() {
              return promise;
            },
            ...thenable(promise),
          };
        },
      };
    },
    update(table: unknown) {
      return {
        set(values: Record<string, unknown>) {
          operations.push({ type: "update", table, values });
          const promise = rejectOrResolve<unknown[]>(pop(updateQueue) as never);
          const whereResult = {
            returning() {
              return promise;
            },
            ...thenable(promise),
          };
          return {
            where() {
              return whereResult;
            },
          };
        },
      };
    },
    delete(table: unknown) {
      operations.push({ type: "delete", table });
      return Promise.reject(new Error("Penghapusan permanen tidak diizinkan."));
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
    queueSelects(...values: unknown[]) {
      selectQueue.push(...values);
    },
    queueInserts(...values: unknown[]) {
      insertQueue.push(...values);
    },
    queueUpdates(...values: unknown[]) {
      updateQueue.push(...values);
    },
  };
}

let db: ReturnType<typeof createFakeDb>;

function installDb() {
  db = createFakeDb();
  mocks.getDb.mockReturnValue(db.client);
  return db;
}

function redirectingRedirect(url: string): never {
  throw new Error(`NEXT_REDIRECT:${url}`);
}

async function captureRedirect(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("NEXT_REDIRECT:")) {
      return error.message.slice("NEXT_REDIRECT:".length);
    }
    throw error;
  }
  throw new Error("Aksi tidak melakukan redirect.");
}

function auditCalls() {
  return mocks.writeAuditLog.mock.calls.map((call) => call[1] as {
    action: string;
    entityType: string;
    reason?: string;
    metadata?: Record<string, unknown>;
  });
}

function settlementForm(options?: { isPublic?: boolean; keterangan?: string }) {
  const form = new FormData();
  form.set("tanggalTransaksi", "2026-12-18");
  form.set("keterangan", options?.keterangan ?? "");
  if (options?.isPublic) form.set("isPublic", "true");
  return form;
}

function manualForm(overrides?: Record<string, string>) {
  const values: Record<string, string> = {
    type: "expense",
    category: "pengeluaran_operasional",
    amount: "25000",
    transactionDate: "2026-12-18",
    description: "  Alat kebersihan  ",
    ...overrides,
  };
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
  installDb();
  mocks.redirect.mockImplementation(redirectingRedirect);
  mocks.requireServerPermission.mockResolvedValue({
    userId: ACTOR,
    roles: ["BENDAHARA"],
  });
  mocks.writeAuditLog.mockResolvedValue(undefined);
  mocks.uploadPrivateObject.mockResolvedValue(undefined);
  mocks.downloadPrivateObject.mockResolvedValue(null);
  mocks.deleteOrphanObject.mockResolvedValue(undefined);
  mocks.isObjectStorageConfigured.mockReturnValue(true);
});

describe("penyelesaian pengajuan — idempoten dan bruto dihitung server", () => {
  function queueApproved(options?: { gross?: string; existing?: unknown[] | null }) {
    db.queueSelects(
      [{ periodId: PERIOD }],
      [{ id: PERIOD, nama: "Iuran Kebersihan Januari" }],
      [{ id: SUBMISSION, status: "approved", periodId: PERIOD }],
      options?.existing ?? [],
      [{ total: options?.gross ?? "75000" }],
    );
  }

  it("mencatat settlement dan pemasukan bruto dalam satu transaksi dengan audit", async () => {
    queueApproved();
    db.queueInserts([{ id: SETTLEMENT }], [{ id: TX }]);
    db.queueUpdates([{ id: SUBMISSION }]);

    const url = await captureRedirect(() =>
      settleSubmission(SUBMISSION, settlementForm({ keterangan: "  Iuran Januari  " })),
    );

    expect(url).toContain(
      `/dashboard/pengajuan/${SUBMISSION}?sukses=pengajuan_diselesaikan`,
    );
    expect(mocks.requireServerPermission).toHaveBeenCalledWith("finance:settle");
    expect(db.operations.map((operation) => operation.type)).toEqual([
      "insert",
      "insert",
      "update",
    ]);
    expect(db.operations[0]).toMatchObject({
      type: "insert",
      table: collectionSettlements,
      values: {
        submissionId: SUBMISSION,
        collectionPeriodId: PERIOD,
        amount: 75_000,
        settledBy: ACTOR,
      },
    });
    expect(db.operations[1]).toMatchObject({
      type: "insert",
      table: cashTransactions,
      values: {
        type: "income",
        category: "pungutan_rt",
        amount: 75_000,
        transactionDate: "2026-12-18",
        description: "Iuran Januari",
        settlementId: SETTLEMENT,
        isPublic: false,
        createdBy: ACTOR,
      },
    });
    expect(db.operations[2]).toMatchObject({
      type: "update",
      table: collectionSubmissions,
      values: { status: "settled" },
    });
    expect(auditCalls().map((audit) => audit.action)).toEqual([
      "settlement.created",
      "transaction.created",
      "submission.settled",
    ]);
    expect(auditCalls()[0]?.metadata).toMatchObject({ amount: 75_000 });
  });

  it("menggunakan keterangan bawaan dari nama periode bila kosong", async () => {
    queueApproved();
    db.queueInserts([{ id: SETTLEMENT }], [{ id: TX }]);
    db.queueUpdates([{ id: SUBMISSION }]);

    await captureRedirect(() => settleSubmission(SUBMISSION, settlementForm()));

    expect(db.operations[1]?.values?.description).toBe(
      "Pungutan Iuran Kebersihan Januari",
    );
  });

  it("menolak penyelesaian ganda untuk pengajuan yang sudah settled tanpa menulis apa pun", async () => {
    db.queueSelects(
      [{ periodId: PERIOD }],
      [{ id: PERIOD, nama: "Iuran" }],
      [{ id: SUBMISSION, status: "settled", periodId: PERIOD }],
    );

    const url = await captureRedirect(() =>
      settleSubmission(SUBMISSION, settlementForm()),
    );

    expect(url).toContain("error=pengajuan_sudah_diselesaikan");
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("menolak bila settlement sudah ada meski status masih approved", async () => {
    queueApproved({ existing: [{ id: SETTLEMENT }] });

    const url = await captureRedirect(() =>
      settleSubmission(SUBMISSION, settlementForm()),
    );

    expect(url).toContain("error=pengajuan_sudah_diselesaikan");
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("hanya mengizinkan pengajuan berstatus approved", async () => {
    db.queueSelects(
      [{ periodId: PERIOD }],
      [{ id: PERIOD, nama: "Iuran" }],
      [{ id: SUBMISSION, status: "submitted", periodId: PERIOD }],
    );

    const url = await captureRedirect(() =>
      settleSubmission(SUBMISSION, settlementForm()),
    );

    expect(url).toContain("error=status_pengajuan_tidak_valid");
    expect(db.operations).toHaveLength(0);
  });

  it("menolak settlement bila tidak ada pembayaran sah", async () => {
    queueApproved({ gross: "0" });

    const url = await captureRedirect(() =>
      settleSubmission(SUBMISSION, settlementForm()),
    );

    expect(url).toContain("error=belum_ada_pembayaran_sah");
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("menangani balapan kunci unik tanpa membuat pemasukan ganda", async () => {
    queueApproved();
    db.queueInserts(
      Object.assign(new Error("duplicate key"), { code: "23505" }),
    );

    const url = await captureRedirect(() =>
      settleSubmission(SUBMISSION, settlementForm()),
    );

    expect(url).toContain("error=pengajuan_sudah_diselesaikan");
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("menolak pengguna tanpa izin finance:settle sebelum menyentuh database", async () => {
    mocks.requireServerPermission.mockRejectedValueOnce(new Error("Akses ditolak."));

    await expect(
      settleSubmission(SUBMISSION, settlementForm()),
    ).rejects.toThrow("Akses ditolak.");
    expect(mocks.requireServerPermission).toHaveBeenCalledWith("finance:settle");
    expect(db.operations).toHaveLength(0);
  });
});

describe("koreksi penyelesaian — void + pengganti atomik", () => {
  function settlementCorrectionForm() {
    const form = new FormData();
    form.set("tanggalTransaksi", "2026-12-20");
    form.set("description", "Pungutan koreksi");
    form.set("alasan", "  Nominal perlu dihitung ulang  ");
    return form;
  }

  function queueOld(options?: {
    voidedAt?: Date | null;
    settlementId?: string | null;
  }) {
    db.queueSelects(
      [{ settlementId: options?.settlementId === undefined ? SETTLEMENT : options.settlementId }],
      [{ submissionId: SUBMISSION, periodId: PERIOD }],
      [{ id: PERIOD }],
      [{ id: SUBMISSION }],
      [{ id: SETTLEMENT, amount: 75_000, submissionId: SUBMISSION }],
      [
        {
          id: TX,
          type: "income",
          category: "pungutan_rt",
          amount: 75_000,
          settlementId: SETTLEMENT,
          isPublic: true,
          voidedAt: options?.voidedAt ?? null,
        },
      ],
      [{ total: "80000" }],
    );
  }

  it("membatalkan transaksi lama dan membuat pengganti dengan nominal hasil hitung ulang server", async () => {
    queueOld();
    db.queueUpdates([{ id: TX }], []);
    db.queueInserts([{ id: TX2 }]);

    const url = await captureRedirect(() =>
      correctSettlementTransaction(TX, settlementCorrectionForm()),
    );

    expect(url).toContain(
      `/dashboard/buku-kas/transaksi/${TX2}?sukses=transaksi_dikoreksi`,
    );
    expect(mocks.requireServerPermission).toHaveBeenCalledWith("finance:settle");
    expect(db.operations.map((operation) => operation.type)).toEqual([
      "update",
      "insert",
      "update",
    ]);
    expect(db.operations[0]).toMatchObject({
      type: "update",
      table: cashTransactions,
      values: { voidedBy: ACTOR, voidReason: "Nominal perlu dihitung ulang" },
    });
    expect(db.operations[0]?.values?.voidedAt).toBeInstanceOf(Date);
    expect(db.operations[1]).toMatchObject({
      type: "insert",
      table: cashTransactions,
      values: {
        type: "income",
        category: "pungutan_rt",
        amount: 80_000,
        transactionDate: "2026-12-20",
        description: "Pungutan koreksi",
        settlementId: SETTLEMENT,
        replacesTransactionId: TX,
        isPublic: true,
        createdBy: ACTOR,
      },
    });
    expect(db.operations[2]).toMatchObject({
      type: "update",
      table: collectionSettlements,
      values: { amount: 80_000 },
    });
    expect(auditCalls().map((audit) => audit.action)).toEqual([
      "transaction.voided",
      "transaction.created",
      "settlement.corrected",
    ]);
    expect(auditCalls()[2]?.metadata).toMatchObject({
      submissionId: SUBMISSION,
      fromAmount: 75_000,
      toAmount: 80_000,
      voidedTransactionId: TX,
      replacementTransactionId: TX2,
    });
  });

  it("menolak koreksi transaksi yang sudah dibatalkan atau bukan transaksi pungutan", async () => {
    queueOld({ voidedAt: new Date() });
    const voidedUrl = await captureRedirect(() =>
      correctSettlementTransaction(TX, settlementCorrectionForm()),
    );
    expect(voidedUrl).toContain("error=transaksi_sudah_dibatalkan");
    expect(db.operations).toHaveLength(0);

    db = installDb();
    mocks.getDb.mockReturnValue(db.client);
    db.queueSelects([{ settlementId: null }]);
    const manualUrl = await captureRedirect(() =>
      correctSettlementTransaction(TX, settlementCorrectionForm()),
    );
    expect(manualUrl).toContain("error=bukan_transaksi_pungutan");
    expect(db.operations).toHaveLength(0);
  });
});

describe("transaksi manual — pencatatan, void, dan koreksi", () => {
  it("mencatat pengeluaran manual sebagai privat dan menulis audit", async () => {
    db.queueInserts([{ id: TX }]);

    const url = await captureRedirect(() =>
      createManualTransaction(manualForm()),
    );

    expect(url).toContain(
      "/dashboard/buku-kas/pengeluaran?sukses=transaksi_dicatat",
    );
    expect(mocks.requireServerPermission).toHaveBeenCalledWith("finance:manage");
    expect(db.operations[0]).toMatchObject({
      type: "insert",
      table: cashTransactions,
      values: {
        type: "expense",
        category: "pengeluaran_operasional",
        amount: 25_000,
        transactionDate: "2026-12-18",
        description: "Alat kebersihan",
        isPublic: false,
        createdBy: ACTOR,
      },
    });
    expect(auditCalls()[0]).toMatchObject({
      action: "transaction.created",
      entityType: "cash_transaction",
    });
  });

  it("menolak kategori pungutan RT atau nominal tidak valid pada transaksi manual", async () => {
    const systemUrl = await captureRedirect(() =>
      createManualTransaction(manualForm({ category: "pungutan_rt" })),
    );
    expect(systemUrl).toContain("error=validasi");
    expect(db.operations).toHaveLength(0);

    const zeroUrl = await captureRedirect(() =>
      createManualTransaction(manualForm({ amount: "0" })),
    );
    expect(zeroUrl).toContain("error=validasi");
    expect(db.operations).toHaveLength(0);
  });

  it("membatalkan transaksi manual aktif lewat update beralasan tanpa delete", async () => {
    db.queueSelects([
      {
        id: TX,
        type: "income",
        category: "pemasukan_lain",
        amount: 40_000,
        settlementId: null,
        voidedAt: null,
      },
    ]);
    db.queueUpdates([{ id: TX }]);
    const form = new FormData();
    form.set("alasan", "  Salah catat  ");

    const url = await captureRedirect(() => voidCashTransaction(TX, form));

    expect(url).toContain(
      `/dashboard/buku-kas/transaksi/${TX}?sukses=transaksi_dibatalkan`,
    );
    expect(db.operations).toHaveLength(1);
    expect(db.operations[0]).toMatchObject({
      type: "update",
      table: cashTransactions,
      values: { voidedBy: ACTOR, voidReason: "Salah catat" },
    });
    expect(auditCalls()[0]).toMatchObject({
      action: "transaction.voided",
      reason: "Salah catat",
    });
  });

  it("menolak void langsung untuk transaksi pungutan dan void berulang", async () => {
    db.queueSelects([
      {
        id: TX,
        type: "income",
        category: "pungutan_rt",
        amount: 75_000,
        settlementId: SETTLEMENT,
        voidedAt: null,
      },
    ]);
    const form = new FormData();
    form.set("alasan", "Coba batalkan");
    const settlementUrl = await captureRedirect(() =>
      voidCashTransaction(TX, form),
    );
    expect(settlementUrl).toContain(
      "error=transaksi_pungutan_tidak_dapat_dibatalkan",
    );
    expect(db.operations).toHaveLength(0);

    db = installDb();
    mocks.getDb.mockReturnValue(db.client);
    db.queueSelects([
      {
        id: TX,
        type: "expense",
        category: "pengeluaran_operasional",
        amount: 10_000,
        settlementId: null,
        voidedAt: new Date(),
      },
    ]);
    const repeatUrl = await captureRedirect(() =>
      voidCashTransaction(TX, form),
    );
    expect(repeatUrl).toContain("error=transaksi_sudah_dibatalkan");
    expect(db.operations).toHaveLength(0);
  });

  it("mengoreksi transaksi manual secara atomik dan pengganti dimulai privat", async () => {
    db.queueSelects([
      {
        id: TX,
        type: "expense",
        category: "pengeluaran_operasional",
        amount: 10_000,
        settlementId: null,
        voidedAt: null,
      },
    ]);
    db.queueUpdates([{ id: TX }]);
    db.queueInserts([{ id: TX2 }]);
    const form = manualForm({
      category: "pengeluaran_kegiatan_rt",
      amount: "15000",
      transactionDate: "2026-12-19",
      description: "Konsumsi rapat",
      alasan: "Salah kategori dan nominal",
    });

    const url = await captureRedirect(() =>
      correctManualTransaction(TX, form),
    );

    expect(url).toContain(
      `/dashboard/buku-kas/transaksi/${TX2}?sukses=transaksi_dikoreksi`,
    );
    expect(db.operations.map((operation) => operation.type)).toEqual([
      "update",
      "insert",
    ]);
    expect(db.operations[0]).toMatchObject({
      type: "update",
      table: cashTransactions,
      values: { voidReason: "Salah kategori dan nominal" },
    });
    expect(db.operations[1]).toMatchObject({
      type: "insert",
      table: cashTransactions,
      values: {
        type: "expense",
        category: "pengeluaran_kegiatan_rt",
        amount: 15_000,
        replacesTransactionId: TX,
        isPublic: false,
        createdBy: ACTOR,
      },
    });
    expect(auditCalls().map((audit) => audit.action)).toEqual([
      "transaction.voided",
      "transaction.created",
      "transaction.corrected",
    ]);
  });

  it("menolak kategori yang tidak sesuai jenis atau koreksi manual untuk transaksi pungutan", async () => {
    db.queueSelects([
      {
        id: TX,
        type: "income",
        category: "pemasukan_lain",
        amount: 10_000,
        settlementId: null,
        voidedAt: null,
      },
    ]);
    const wrongCategoryUrl = await captureRedirect(() =>
      correctManualTransaction(
        TX,
        manualForm({
          category: "pengeluaran_operasional",
          type: "income",
          alasan: "Perbaikan",
        }),
      ),
    );
    expect(wrongCategoryUrl).toContain("error=kategori_tidak_sesuai");
    expect(db.operations).toHaveLength(0);

    db = installDb();
    mocks.getDb.mockReturnValue(db.client);
    db.queueSelects([
      {
        id: TX,
        type: "income",
        category: "pungutan_rt",
        amount: 10_000,
        settlementId: SETTLEMENT,
        voidedAt: null,
      },
    ]);
    const settlementUrl = await captureRedirect(() =>
      correctManualTransaction(
        TX,
        manualForm({
          category: "pemasukan_lain",
          type: "income",
          alasan: "Perbaikan",
        }),
      ),
    );
    expect(settlementUrl).toContain("error=gunakan_koreksi_pungutan");
    expect(db.operations).toHaveLength(0);
  });
});

describe("publikasi transaksi — opt-in dan konfirmasi bukti", () => {
  function publicationForm(isPublic: boolean, confirmProof = false) {
    const form = new FormData();
    form.set("isPublic", isPublic ? "true" : "false");
    if (confirmProof) form.set("konfirmasiBukti", "ya");
    return form;
  }

  it("mewajibkan konfirmasi bila transaksi memiliki bukti", async () => {
    db.queueSelects(
      [{ id: TX, isPublic: false, voidedAt: null }],
      [{ id: ATTACHMENT }],
    );

    const url = await captureRedirect(() =>
      updateTransactionPublication(TX, publicationForm(true, false)),
    );

    expect(url).toContain("error=konfirmasi_bukti_diperlukan");
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("menandai publik setelah konfirmasi bukti dan menulis audit", async () => {
    db.queueSelects(
      [{ id: TX, isPublic: false, voidedAt: null }],
      [{ id: ATTACHMENT }],
    );
    db.queueUpdates([]);

    const url = await captureRedirect(() =>
      updateTransactionPublication(TX, publicationForm(true, true)),
    );

    expect(url).toContain(
      `/dashboard/buku-kas/transaksi/${TX}?sukses=status_publik_diperbarui`,
    );
    expect(db.operations[0]).toMatchObject({
      type: "update",
      table: cashTransactions,
      values: { isPublic: true },
    });
    expect(auditCalls()[0]).toMatchObject({
      action: "transaction.publication_changed",
      metadata: { fromPublic: false, toPublic: true, hasProof: true },
    });
  });

  it("mengizinkan publikasi tanpa bukti dan menolak transaksi yang dibatalkan", async () => {
    db.queueSelects(
      [{ id: TX, isPublic: false, voidedAt: null }],
      [],
    );
    db.queueUpdates([]);
    const url = await captureRedirect(() =>
      updateTransactionPublication(TX, publicationForm(true, false)),
    );
    expect(url).toContain("sukses=status_publik_diperbarui");
    expect(auditCalls()[0]?.metadata).toMatchObject({ hasProof: false });

    db = installDb();
    mocks.getDb.mockReturnValue(db.client);
    db.queueSelects([{ id: TX, isPublic: false, voidedAt: new Date() }]);
    const voidedUrl = await captureRedirect(() =>
      updateTransactionPublication(TX, publicationForm(true, false)),
    );
    expect(voidedUrl).toContain("error=transaksi_sudah_dibatalkan");
    expect(db.operations).toHaveLength(0);
  });
});

describe("unggah bukti transaksi — validasi dan penyimpanan privat", () => {
  const pngBytes = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3,
  ]);

  function proofForm(bytes: Uint8Array<ArrayBuffer>, name = "Bukti Transfer.png") {
    const form = new FormData();
    form.set("bukti", new File([bytes], name, { type: "image/png" }));
    return form;
  }

  it("mengunggah bukti valid ke bucket privat lalu mencatat metadata dan audit", async () => {
    db.queueSelects([{ id: TX, voidedAt: null }], [{ id: TX, voidedAt: null }]);
    db.queueInserts([{ id: ATTACHMENT }]);

    const url = await captureRedirect(() =>
      uploadTransactionProof(TX, proofForm(pngBytes)),
    );

    expect(url).toContain(
      `/dashboard/buku-kas/transaksi/${TX}?sukses=bukti_diunggah`,
    );
    expect(mocks.requireServerPermission).toHaveBeenCalledWith("finance:manage");
    expect(mocks.uploadPrivateObject).toHaveBeenCalledTimes(1);
    const uploadCall = mocks.uploadPrivateObject.mock.calls[0]?.[0] as {
      key: string;
      body: Uint8Array;
      contentType: string;
    };
    expect(uploadCall.contentType).toBe("image/png");
    expect(uploadCall.key).toMatch(new RegExp(`^bukti/${TX}/.+\\.png$`));
    expect(uploadCall.body).toEqual(pngBytes);
    expect(db.operations[0]).toMatchObject({
      type: "insert",
      table: transactionAttachments,
      values: {
        transactionId: TX,
        fileName: "Bukti Transfer.png",
        contentType: "image/png",
        sizeBytes: pngBytes.length,
        uploadedBy: ACTOR,
      },
    });
    expect(db.operations[0]?.values?.storageKey).toBe(uploadCall.key);
    expect(auditCalls()[0]).toMatchObject({ action: "attachment.uploaded" });
  });

  it("menolak tipe palsu dan berkas melebihi 5 MB sebelum menghubungi penyimpanan", async () => {
    const fakePng = proofForm(new Uint8Array([0x47, 0x49, 0x46, 0x38, 1, 2]));
    const typeUrl = await captureRedirect(() =>
      uploadTransactionProof(TX, fakePng),
    );
    expect(typeUrl).toContain("error=tipe_bukti_tidak_didukung");
    expect(mocks.uploadPrivateObject).not.toHaveBeenCalled();
    expect(db.operations).toHaveLength(0);

    const oversized = proofForm(new Uint8Array(MAX_ATTACHMENT_BYTES + 1));
    const sizeUrl = await captureRedirect(() =>
      uploadTransactionProof(TX, oversized),
    );
    expect(sizeUrl).toContain("error=ukuran_bukti_terlalu_besar");
    expect(mocks.uploadPrivateObject).not.toHaveBeenCalled();
    expect(db.operations).toHaveLength(0);
  });

  it("menolak unggah pada transaksi yang sudah dibatalkan", async () => {
    db.queueSelects([{ id: TX, voidedAt: new Date() }]);

    const url = await captureRedirect(() =>
      uploadTransactionProof(TX, proofForm(pngBytes)),
    );

    expect(url).toContain("error=transaksi_sudah_dibatalkan");
    expect(mocks.uploadPrivateObject).not.toHaveBeenCalled();
    expect(db.operations).toHaveLength(0);
  });

  it("membersihkan objek yatim bila metadata gagal disimpan", async () => {
    db.queueSelects([{ id: TX, voidedAt: null }], [{ id: TX, voidedAt: null }]);
    db.queueInserts(new Error("insert gagal"));

    const url = await captureRedirect(() =>
      uploadTransactionProof(TX, proofForm(pngBytes)),
    );

    expect(url).toContain("error=bukti_gagal_diunggah");
    expect(mocks.deleteOrphanObject).toHaveBeenCalledTimes(1);
    expect(db.operations).toHaveLength(0);
  });
});

describe("pengganti aturan petugas tunggal per periode", () => {
  it("menolak penugasan kedua saat periode sudah memiliki petugas aktif", async () => {
    mocks.requireServerPermission.mockResolvedValue({
      userId: ACTOR,
      roles: ["SUPER_ADMIN"],
    });
    db.queueSelects(
      [{ id: PERIOD, status: "active" }],
      [{ id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee" }],
    );
    const form = new FormData();
    form.set("collectionPeriodId", PERIOD);
    form.set("userId", COLLECTOR);

    const url = await captureRedirect(() => createCollectionAssignment(form));

    expect(url).toContain(
      `/dashboard/pungutan/periode/${PERIOD}?error=petugas_sudah_ada`,
    );
    expect(db.operations).toHaveLength(0);
    expect(db.operations.some((operation) => operation.table === collectionAssignments)).toBe(
      false,
    );
  });

  it("mengizinkan penugasan bila belum ada petugas aktif", async () => {
    mocks.requireServerPermission.mockResolvedValue({
      userId: ACTOR,
      roles: ["SUPER_ADMIN"],
    });
    db.queueSelects(
      [{ id: PERIOD, status: "active" }],
      [],
      [{ userId: COLLECTOR }],
    );
    db.queueInserts([]);
    const form = new FormData();
    form.set("collectionPeriodId", PERIOD);
    form.set("userId", COLLECTOR);

    const url = await captureRedirect(() => createCollectionAssignment(form));

    expect(url).toContain(
      `/dashboard/pungutan/periode/${PERIOD}?sukses=petugas_ditugaskan`,
    );
    expect(db.operations).toHaveLength(1);
    expect(db.operations[0]).toMatchObject({
      type: "insert",
      table: collectionAssignments,
      values: { collectionPeriodId: PERIOD, userId: COLLECTOR, assignedBy: ACTOR },
    });
  });
});
