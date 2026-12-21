import { createHash } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  requireServerPermission: vi.fn(),
  writeAuditLog: vi.fn(),
  canProcessCollectionPeriod: vi.fn(),
  calculatePeriodPaymentSummary: vi.fn(),
  redirect: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ getDb: mocks.getDb }));
vi.mock("@/features/audit/service", () => ({
  writeAuditLog: mocks.writeAuditLog,
}));
vi.mock("@/server/authorization", () => ({
  requireServerPermission: mocks.requireServerPermission,
}));
vi.mock("@/features/collections/access", () => ({
  canProcessCollectionPeriod: mocks.canProcessCollectionPeriod,
}));
vi.mock("@/features/payments/summary", () => ({
  calculatePeriodPaymentSummary: mocks.calculatePeriodPaymentSummary,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import {
  collectionPaymentBatches,
  collectionPayments,
  collectionPeriods,
  collectionSubmissions,
  householdObligations,
  userRoles,
  users,
} from "@/db/schema";
import { closeCollectionPeriod } from "@/features/collections/actions";
import { buildPaymentPayloadHash } from "@/features/payments/payload";
import {
  saveCollectionMatrix,
  savePaymentBatch,
  submitCollectionResult,
  voidPayment,
} from "@/features/payments/actions";
import {
  approveSubmission,
  rejectSubmission,
} from "@/features/submissions/actions";
import {
  createUserAccount,
  resetUserPassword,
  setUserActive,
  updateUserRoles,
} from "@/features/users/actions";

const ACTOR = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const PERIOD = "33333333-3333-4333-8333-333333333333";
const OBLIGATION = "44444444-4444-4444-8444-444444444444";
const HOUSEHOLD = "55555555-5555-4555-8555-555555555555";
const BATCH = "66666666-6666-4666-8666-666666666666";
const PAYMENT = "77777777-7777-4777-8777-777777777777";
const SUBMISSION = "88888888-8888-4888-8888-888888888888";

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
  const deleteQueue: unknown[] = [];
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
          operations.push({ type: "insert", table, values: values as Record<string, unknown> });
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
      return {
        where() {
          operations.push({ type: "delete", table });
          return thenable(rejectOrResolve<unknown[]>(pop(deleteQueue) as never));
        },
      };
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
    queueDeletes(...values: unknown[]) {
      deleteQueue.push(...values);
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

beforeEach(() => {
  vi.clearAllMocks();
  installDb();
  mocks.redirect.mockImplementation(redirectingRedirect);
  mocks.requireServerPermission.mockResolvedValue({
    userId: ACTOR,
    roles: ["PETUGAS_PUNGUTAN"],
  });
  mocks.canProcessCollectionPeriod.mockResolvedValue(true);
  mocks.writeAuditLog.mockResolvedValue(undefined);
  mocks.calculatePeriodPaymentSummary.mockResolvedValue({
    totalHouseholds: 1,
    counts: { belum_bayar: 1, lunas: 0, dikecualikan: 0 },
    totalKewajiban: 50_000,
    totalDibayar: 20_000,
    totalSisa: 30_000,
  });
});

describe("Simpan Semua — atomik, validasi server, idempotensi, dan cakupan petugas", () => {
  const batchInput = {
    periodId: PERIOD,
    idempotencyKey: "kunci-idempotensi-1",
    rows: [{ obligationId: OBLIGATION }],
  };

  function queueNormalBatchSelects(overrides?: {
    submission?: unknown[];
    paidTotal?: string;
  }) {
    db.queueSelects(
      [{ id: PERIOD, status: "active" }],
      [],
      overrides?.submission ?? [],
      [
        {
          id: OBLIGATION,
          householdId: HOUSEHOLD,
          status: "included",
          nominalKewajiban: 50_000,
          kodeRumah: "01",
        },
      ],
      [{ obligationId: OBLIGATION, total: overrides?.paidTotal ?? "0" }],
    );
  }

  it("menolak pengguna tanpa izin sebelum membaca atau menulis database", async () => {
    mocks.requireServerPermission.mockRejectedValueOnce(new Error("Akses ditolak."));

    await expect(savePaymentBatch(batchInput)).rejects.toThrow("Akses ditolak.");
    expect(mocks.requireServerPermission).toHaveBeenCalledWith("payments:record");
    expect(db.operations).toHaveLength(0);
  });

  it("menolak kewajiban yang sudah memiliki pembayaran tanpa menulis batch, pembayaran, atau audit", async () => {
    queueNormalBatchSelects({ paidTotal: "40000" });

    const result = await savePaymentBatch(batchInput);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors?.[OBLIGATION]).toContain("sudah lunas");
    }
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("menyimpan batch, draft pengajuan, pembayaran, dan audit dalam satu transaksi", async () => {
    queueNormalBatchSelects();
    db.queueInserts(
      [{ id: BATCH }],
      [{ id: SUBMISSION }],
      [{ id: PAYMENT, obligationId: OBLIGATION, nominal: 50_000 }],
    );

    const result = await savePaymentBatch(batchInput);

    expect(result).toMatchObject({ ok: true, savedCount: 1, idempotent: false });
    expect(db.operations.map((operation) => operation.type)).toEqual([
      "insert",
      "insert",
      "insert",
    ]);
    expect(db.operations[0]?.table).toBe(collectionPaymentBatches);
    expect(db.operations[0]?.values?.idempotencyKey).toBe("kunci-idempotensi-1");
    expect(db.operations[0]?.values?.payloadHash).toBe(
      buildPaymentPayloadHash(PERIOD, batchInput.rows),
    );
    expect(db.operations[1]?.values).toMatchObject({
      collectionPeriodId: PERIOD,
      status: "draft",
      createdBy: ACTOR,
    });
    expect(db.operations[2]?.values).toEqual([
      {
        obligationId: OBLIGATION,
        batchId: BATCH,
        recordedBy: ACTOR,
        nominal: 50_000,
      },
    ]);

    const audits = auditCalls();
    expect(audits.map((audit) => audit.action)).toEqual([
      "submission.draft_created",
      "payment.created",
    ]);
    expect(audits[1]?.metadata).toMatchObject({
      collectionPeriodId: PERIOD,
      obligationId: OBLIGATION,
      nominal: 50_000,
      batchId: BATCH,
    });
  });

  it("mengembalikan sukses idempoten untuk kunci dan payload yang sama tanpa menulis ulang", async () => {
    const expectedHash = buildPaymentPayloadHash(PERIOD, batchInput.rows);
    db.queueSelects(
      [{ id: PERIOD, status: "active" }],
      [{ payloadHash: expectedHash }],
    );

    const result = await savePaymentBatch(batchInput);

    expect(result).toMatchObject({ ok: true, idempotent: true, savedCount: 0 });
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("menolak penggunaan ulang kunci idempotensi dengan payload berbeda", async () => {
    db.queueSelects(
      [{ id: PERIOD, status: "active" }],
      [{ payloadHash: "0".repeat(64) }],
    );

    const result = await savePaymentBatch(batchInput);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("Kunci idempotensi");
    expect(db.operations).toHaveLength(0);
  });

  it("menangani balapan kunci unik dengan membaca ulang batch yang sudah tersimpan", async () => {
    const expectedHash = buildPaymentPayloadHash(PERIOD, batchInput.rows);
    const conflict = Object.assign(new Error("duplicate key"), { code: "23505" });
    queueNormalBatchSelects();
    db.queueInserts(conflict);
    db.queueSelects([{ payloadHash: expectedHash }]);

    const result = await savePaymentBatch(batchInput);

    expect(result).toMatchObject({ ok: true, idempotent: true, savedCount: 0 });
    expect(db.operations).toHaveLength(0);
  });

  it("menolak petugas yang tidak ditugaskan pada periode", async () => {
    mocks.canProcessCollectionPeriod.mockResolvedValueOnce(false);
    db.queueSelects([{ id: PERIOD, status: "active" }]);

    const result = await savePaymentBatch(batchInput);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("tidak ditugaskan");
    expect(db.operations).toHaveLength(0);
  });

  it("mengunci pembayaran saat pengajuan submitted atau approved", async () => {
    for (const status of ["submitted", "approved"]) {
      db = installDb();
      db.queueSelects(
        [{ id: PERIOD, status: "active" }],
        [],
        [{ id: SUBMISSION, status }],
      );

      const result = await savePaymentBatch(batchInput);

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.message).toContain("terkunci");
      expect(db.operations).toHaveLength(0);
    }
  });
});

describe("pembatalan pembayaran — retensi catatan dan audit", () => {
  function voidForm(reason = "  Salah input nominal  ") {
    const form = new FormData();
    form.set("paymentId", PAYMENT);
    form.set("alasan", reason);
    return form;
  }

  function queueVoidSelects(options?: { voidedAt?: Date | null; submissionStatus?: string }) {
    db.queueSelects(
      [{ periodId: PERIOD }],
      [{ id: PERIOD, status: "active" }],
      options?.submissionStatus
        ? [{ id: SUBMISSION, status: options.submissionStatus }]
        : [],
      [
        {
          id: PAYMENT,
          obligationId: OBLIGATION,
          batchId: BATCH,
          nominal: 30_000,
          voidedAt: options?.voidedAt ?? null,
        },
      ],
      [{ periodId: PERIOD }],
    );
  }

  it("membatalkan via update beralasan, bukan delete, serta menulis audit", async () => {
    queueVoidSelects();
    db.queueUpdates([{ id: PAYMENT }]);

    const url = await captureRedirect(() => voidPayment(voidForm()));

    expect(url).toContain(`/dashboard/pemungutan/${PERIOD}?sukses=pembayaran_dibatalkan`);
    expect(db.operations).toHaveLength(1);
    expect(db.operations[0]).toMatchObject({
      type: "update",
      table: collectionPayments,
    });
    expect(db.operations[0]?.values?.voidedBy).toBe(ACTOR);
    expect(db.operations[0]?.values?.alasanPembatalan).toBe("Salah input nominal");
    expect(db.operations[0]?.values?.voidedAt).toBeInstanceOf(Date);

    const audits = auditCalls();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      action: "payment.voided",
      entityType: "collection_payment",
      reason: "Salah input nominal",
    });
  });

  it("menolak pembatalan berulang tanpa menimpa pembatalan pertama", async () => {
    queueVoidSelects({ voidedAt: new Date() });

    const url = await captureRedirect(() => voidPayment(voidForm()));

    expect(url).toContain("error=pembayaran_sudah_dibatalkan");
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("menolak pembatalan saat pengajuan terkunci atau petugas tidak ditugaskan", async () => {
    queueVoidSelects({ submissionStatus: "submitted" });
    const locked = await captureRedirect(() => voidPayment(voidForm()));
    expect(locked).toContain("error=pengajuan_terkunci");
    expect(db.operations).toHaveLength(0);

    db = installDb();
    db.queueSelects([{ periodId: PERIOD }], [{ id: PERIOD, status: "active" }]);
    mocks.canProcessCollectionPeriod.mockResolvedValueOnce(false);
    const unassigned = await captureRedirect(() => voidPayment(voidForm()));
    expect(unassigned).toContain("error=bukan_petugas_periode");
    expect(db.operations).toHaveLength(0);
  });

  it("mewajibkan alasan pembatalan sebelum menyentuh database", async () => {
    const url = await captureRedirect(() => voidPayment(voidForm("   ")));

    expect(url).toContain("error=alasan_wajib");
    expect(db.operations).toHaveLength(0);
  });
});

describe("pengajuan hasil pungutan dan pemeriksaan", () => {
  it("mengajukan ulang setelah rejected dengan jejak audit resubmission", async () => {
    db.queueSelects(
      [{ id: PERIOD, status: "active" }],
      [{ id: SUBMISSION, status: "rejected", submittedBy: OTHER }],
    );

    const url = await captureRedirect(() => submitCollectionResult(PERIOD));

    expect(url).toContain(`/dashboard/pemungutan/${PERIOD}?sukses=pengajuan_dikirim`);
    expect(db.operations).toHaveLength(1);
    expect(db.operations[0]).toMatchObject({
      type: "update",
      table: collectionSubmissions,
    });
    expect(db.operations[0]?.values).toMatchObject({
      status: "submitted",
      submittedBy: ACTOR,
      reviewedBy: null,
      reviewedAt: null,
      rejectionReason: null,
    });
    expect(auditCalls()[0]).toMatchObject({
      action: "submission.resubmitted",
      metadata: expect.objectContaining({
        fromStatus: "rejected",
        toStatus: "submitted",
      }),
    });
  });

  it("menolak pengajuan periode tanpa kewajiban rumah di server", async () => {
    totalHouseholdsZero();
    db.queueSelects([{ id: PERIOD, status: "active" }], []);

    const url = await captureRedirect(() => submitCollectionResult(PERIOD));

    expect(url).toContain("error=belum_ada_kewajiban");
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("idempoten saat pengaju yang sama mengirim ulang pengajuan submitted", async () => {
    db.queueSelects(
      [{ id: PERIOD, status: "active" }],
      [{ id: SUBMISSION, status: "submitted", submittedBy: ACTOR }],
    );

    const url = await captureRedirect(() => submitCollectionResult(PERIOD));

    expect(url).toContain("sukses=pengajuan_dikirim");
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("menolak pengajuan petugas lain saat pengajuan sudah submitted", async () => {
    db.queueSelects(
      [{ id: PERIOD, status: "active" }],
      [{ id: SUBMISSION, status: "submitted", submittedBy: OTHER }],
    );

    const url = await captureRedirect(() => submitCollectionResult(PERIOD));

    expect(url).toContain("error=pengajuan_sudah_berjalan");
    expect(db.operations).toHaveLength(0);
  });

  it("menyetujui pengajuan, menulis audit, dan tidak membuat transaksi kas", async () => {
    mocks.requireServerPermission.mockResolvedValue({
      userId: ACTOR,
      roles: ["KETUA_RT"],
    });
    db.queueSelects(
      [{ periodId: PERIOD }],
      [],
      [{ id: SUBMISSION, periodId: PERIOD, status: "submitted", submittedBy: OTHER }],
    );

    const url = await captureRedirect(() => approveSubmission(SUBMISSION));

    expect(url).toContain(`/dashboard/pengajuan/${SUBMISSION}?sukses=pengajuan_disetujui`);
    expect(mocks.requireServerPermission).toHaveBeenCalledWith("submissions:review");
    expect(db.operations).toHaveLength(1);
    expect(db.operations[0]).toMatchObject({
      type: "update",
      table: collectionSubmissions,
    });
    expect(db.operations[0]?.values).toMatchObject({
      status: "approved",
      reviewedBy: ACTOR,
      rejectionReason: null,
    });
    expect(db.operations.some((operation) => operation.type === "insert")).toBe(false);
    expect(auditCalls()[0]).toMatchObject({
      action: "submission.approved",
      metadata: expect.objectContaining({
        fromStatus: "submitted",
        toStatus: "approved",
      }),
    });
  });

  it("melarang pengaju menyetujui atau menolak pengajuannya sendiri", async () => {
    db.queueSelects(
      [{ periodId: PERIOD }],
      [],
      [{ id: SUBMISSION, periodId: PERIOD, status: "submitted", submittedBy: ACTOR }],
    );
    const approveUrl = await captureRedirect(() => approveSubmission(SUBMISSION));
    expect(approveUrl).toContain("error=pengajuan_sendiri");
    expect(db.operations).toHaveLength(0);
    expect(mocks.calculatePeriodPaymentSummary).not.toHaveBeenCalled();

    db = installDb();
    db.queueSelects(
      [{ periodId: PERIOD }],
      [],
      [{ id: SUBMISSION, periodId: PERIOD, status: "submitted", submittedBy: ACTOR }],
    );
    const rejectForm = new FormData();
    rejectForm.set("alasan", "Perlu diperbaiki");
    const rejectUrl = await captureRedirect(() =>
      rejectSubmission(SUBMISSION, rejectForm),
    );
    expect(rejectUrl).toContain("error=pengajuan_sendiri");
    expect(db.operations).toHaveLength(0);
  });

  it("mewajibkan alasan penolakan sebelum memeriksa database", async () => {
    mocks.requireServerPermission.mockResolvedValue({
      userId: ACTOR,
      roles: ["BENDAHARA"],
    });
    const form = new FormData();
    form.set("alasan", "   ");

    const url = await captureRedirect(() => rejectSubmission(SUBMISSION, form));

    expect(url).toContain(`/dashboard/pengajuan/${SUBMISSION}?error=alasan_wajib`);
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("menolak pengajuan dengan alasan tersimpan dan audit", async () => {
    mocks.requireServerPermission.mockResolvedValue({
      userId: ACTOR,
      roles: ["BENDAHARA"],
    });
    db.queueSelects(
      [{ periodId: PERIOD }],
      [],
      [{ id: SUBMISSION, periodId: PERIOD, status: "submitted", submittedBy: OTHER }],
    );
    const form = new FormData();
    form.set("alasan", "  Nominal perlu diperbaiki  ");

    const url = await captureRedirect(() => rejectSubmission(SUBMISSION, form));

    expect(url).toContain(`?sukses=pengajuan_ditolak`);
    expect(db.operations[0]?.values).toMatchObject({
      status: "rejected",
      reviewedBy: ACTOR,
      rejectionReason: "Nominal perlu diperbaiki",
    });
    expect(auditCalls()[0]).toMatchObject({
      action: "submission.rejected",
      reason: "Nominal perlu diperbaiki",
    });
  });
});

function totalHouseholdsZero() {
  mocks.calculatePeriodPaymentSummary.mockResolvedValueOnce({
    totalHouseholds: 0,
    counts: { belum_bayar: 0, lunas: 0, dikecualikan: 0 },
    totalKewajiban: 0,
    totalDibayar: 0,
    totalSisa: 0,
  });
}

describe("penutupan periode", () => {
  it("menolak penutupan saat masih ada pembayaran sah belum disetujui", async () => {
    mocks.requireServerPermission.mockResolvedValue({
      userId: ACTOR,
      roles: ["BENDAHARA"],
    });
    db.queueSelects(
      [{ id: PERIOD, status: "active" }],
      [],
      [{ total: 1 }],
    );

    const url = await captureRedirect(() => closeCollectionPeriod(PERIOD));

    expect(url).toContain(`/dashboard/pungutan/periode/${PERIOD}?error=periode_belum_selesai`);
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("menutup periode active yang sudah disetujui dan menulis audit", async () => {
    mocks.requireServerPermission.mockResolvedValue({
      userId: ACTOR,
      roles: ["BENDAHARA"],
    });
    db.queueSelects(
      [{ id: PERIOD, status: "active" }],
      [{ status: "approved" }],
      [{ total: 2 }],
    );

    const url = await captureRedirect(() => closeCollectionPeriod(PERIOD));

    expect(url).toContain(`?sukses=periode_ditutup`);
    expect(db.operations).toHaveLength(1);
    expect(db.operations[0]).toMatchObject({
      type: "update",
      table: collectionPeriods,
      values: expect.objectContaining({ status: "closed" }),
    });
    expect(auditCalls()[0]?.action).toBe("collection_period.closed");
  });
});

describe("manajemen pengguna — guard, audit, dan hash sandi", () => {
  it("membuat akun aktif dengan hash sandi dan audit user.created", async () => {
    mocks.requireServerPermission.mockResolvedValue({
      userId: ACTOR,
      roles: ["SUPER_ADMIN"],
    });
    const form = new FormData();
    form.set("nama", "Petugas Baru");
    form.set("email", "Petugas.Baru@KasRT.Test");
    form.set("password", "kata-sandi-minimal12");
    form.set("passwordConfirm", "kata-sandi-minimal12");
    form.append("roles", "PETUGAS_PUNGUTAN");

    db.queueSelects([], [{ id: "role-petugas", kode: "PETUGAS_PUNGUTAN" }]);
    db.queueInserts([{ id: OTHER }], []);

    const url = await captureRedirect(() => createUserAccount(form));

    expect(url).toBe("/dashboard/pengguna?sukses=pengguna_dibuat");
    expect(mocks.requireServerPermission).toHaveBeenCalledWith("users:manage");
    const userInsert = db.operations.find((operation) => operation.table === users);
    expect(userInsert?.values?.email).toBe("petugas.baru@kasrt.test");
    expect(userInsert?.values?.passwordHash).not.toBe("kata-sandi-minimal12");
    expect(String(userInsert?.values?.passwordHash)).toMatch(/^\$2[aby]\$/);
    expect(db.operations.some((operation) => operation.table === userRoles)).toBe(true);
    expect(auditCalls()[0]).toMatchObject({
      action: "user.created",
      entityType: "user",
      metadata: { roles: ["PETUGAS_PUNGUTAN"] },
    });
  });

  it("menolak email duplikat tanpa membuat akun atau audit", async () => {
    mocks.requireServerPermission.mockResolvedValue({
      userId: ACTOR,
      roles: ["SUPER_ADMIN"],
    });
    const form = new FormData();
    form.set("nama", "Petugas Baru");
    form.set("email", "duplikat@kasrt.test");
    form.set("password", "kata-sandi-minimal12");
    form.set("passwordConfirm", "kata-sandi-minimal12");
    form.set("roles", "PETUGAS_PUNGUTAN");
    db.queueSelects([{ id: OTHER }]);

    const url = await captureRedirect(() => createUserAccount(form));

    expect(url).toBe("/dashboard/pengguna/tambah?error=email_duplikat");
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("menonaktifkan akun lalu menulis audit user.deactivated", async () => {
    mocks.requireServerPermission.mockResolvedValue({
      userId: ACTOR,
      roles: ["SUPER_ADMIN"],
    });
    const form = new FormData();
    form.set("isActive", "false");
    db.queueSelects([{ id: OTHER, isActive: true }], [{ total: 1 }], [{ total: 1 }]);

    const url = await captureRedirect(() => setUserActive(OTHER, form));

    expect(url).toBe(`/dashboard/pengguna/${OTHER}?sukses=pengguna_dinonaktifkan`);
    expect(db.operations[0]).toMatchObject({
      type: "update",
      table: users,
      values: expect.objectContaining({ isActive: false }),
    });
    expect(auditCalls()[0]).toMatchObject({
      action: "user.deactivated",
      entityType: "user",
      metadata: { isActive: false },
    });
  });

  it("melarang aktor menonaktifkan akunnya sendiri", async () => {
    mocks.requireServerPermission.mockResolvedValue({
      userId: ACTOR,
      roles: ["SUPER_ADMIN"],
    });
    const form = new FormData();
    form.set("isActive", "false");
    db.queueSelects([{ id: ACTOR, isActive: true }], [{ total: 1 }], [{ total: 1 }]);

    const url = await captureRedirect(() => setUserActive(ACTOR, form));

    expect(url).toContain("error=nonaktifkan_sendiri");
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("mengganti peran secara transaksional dengan audit dari/menjadi", async () => {
    mocks.requireServerPermission.mockResolvedValue({
      userId: ACTOR,
      roles: ["SUPER_ADMIN"],
    });
    const form = new FormData();
    form.append("roles", "KETUA_RT");
    const rolesList = [
      { id: "role-admin", kode: "SUPER_ADMIN" },
      { id: "role-ketua", kode: "KETUA_RT" },
      { id: "role-bendahara", kode: "BENDAHARA" },
      { id: "role-petugas", kode: "PETUGAS_PUNGUTAN" },
    ];
    db.queueSelects([{ id: OTHER, isActive: true }], [{ kode: "PETUGAS_PUNGUTAN" }], rolesList);

    const url = await captureRedirect(() => updateUserRoles(OTHER, form));

    expect(url).toBe(`/dashboard/pengguna/${OTHER}?sukses=role_diperbarui`);
    expect(db.operations.filter((operation) => operation.type === "delete")).toHaveLength(1);
    expect(db.operations.some((operation) => operation.type === "insert")).toBe(true);
    expect(auditCalls()[0]).toMatchObject({
      action: "user.roles_changed",
      metadata: {
        dari: ["PETUGAS_PUNGUTAN"],
        menjadi: ["KETUA_RT"],
      },
    });
  });

  it("melarang aktor mengubah perannya sendiri", async () => {
    mocks.requireServerPermission.mockResolvedValue({
      userId: ACTOR,
      roles: ["SUPER_ADMIN"],
    });
    const form = new FormData();
    form.append("roles", "KETUA_RT");
    db.queueSelects(
      [{ id: ACTOR, isActive: true }],
      [{ kode: "SUPER_ADMIN" }],
      [{ total: 2 }],
    );

    const url = await captureRedirect(() => updateUserRoles(ACTOR, form));

    expect(url).toContain("error=role_sendiri");
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("mereset sandi dengan hash bcrypt dan audit tanpa menyimpan sandi asli", async () => {
    mocks.requireServerPermission.mockResolvedValue({
      userId: ACTOR,
      roles: ["SUPER_ADMIN"],
    });
    const form = new FormData();
    form.set("password", "kata-sandi-baru-123");
    form.set("passwordConfirm", "kata-sandi-baru-123");
    db.queueSelects([{ id: OTHER }]);

    const url = await captureRedirect(() => resetUserPassword(OTHER, form));

    expect(url).toBe(`/dashboard/pengguna/${OTHER}?sukses=sandi_direset`);
    expect(db.operations[0]).toMatchObject({ type: "update", table: users });
    const hash = String(db.operations[0]?.values?.passwordHash);
    expect(hash).not.toBe("kata-sandi-baru-123");
    expect(hash).toMatch(/^\$2[aby]\$/);
    expect(auditCalls()[0]?.action).toBe("user.password_reset");
    expect(JSON.stringify(auditCalls()[0])).not.toContain("kata-sandi-baru-123");
  });
});

describe("Simpan Semua matrix multi-periode — kunci batch per periode dan idempotensi", () => {
  const TYPE = "99999999-9999-4999-8999-999999999999";
  const PERIOD_B = "33333333-3333-4333-8333-333333333334";
  const OBLIGATION_B = "44444444-4444-4444-8444-444444444445";
  const BATCH_B = "66666666-6666-4666-8666-666666666667";
  const PAYMENT_B = "77777777-7777-4777-8777-777777777778";
  const SUBMISSION_B = "88888888-8888-4888-8888-888888888889";

  function matrixBatchKey(idempotencyKey: string, periodId: string) {
    const digest = createHash("sha256")
      .update(`${idempotencyKey}\u0000${periodId}`)
      .digest("hex");
    return `matrix:${digest.slice(0, 57)}`;
  }

  const matrixInput = {
    typeId: TYPE,
    idempotencyKey: "kunci-matrix-1",
    obligationIds: [OBLIGATION, OBLIGATION_B],
  };
  const matrixObligationRows = [
    {
      id: OBLIGATION,
      householdId: HOUSEHOLD,
      collectionPeriodId: PERIOD,
      status: "included",
      nominalKewajiban: 50_000,
    },
    {
      id: OBLIGATION_B,
      householdId: HOUSEHOLD,
      collectionPeriodId: PERIOD_B,
      status: "included",
      nominalKewajiban: 50_000,
    },
  ];
  const matrixExpectedHash = buildPaymentPayloadHash(
    TYPE,
    matrixInput.obligationIds.map((obligationId) => ({ obligationId })),
  );

  function queueMatrixValidationSelects(existingBatches: unknown[]) {
    db.queueSelects(
      matrixObligationRows,
      [
        { id: PERIOD, status: "active" },
        { id: PERIOD_B, status: "active" },
      ],
      existingBatches,
      [],
      [{ id: "assignment-1" }],
      [],
      [],
      [{ id: "assignment-2" }],
      [],
    );
  }

  function queueSinglePeriodSelects(existingBatches: unknown[]) {
    db.queueSelects(
      [matrixObligationRows[0]],
      [{ id: PERIOD, status: "active" }],
      existingBatches,
      [],
      [{ id: "assignment-1" }],
      [],
    );
  }

  it("menyimpan pembayaran dua periode dengan kunci batch berbeda per periode", async () => {
    queueMatrixValidationSelects([]);
    db.queueSelects([], []);
    db.queueInserts(
      [{ id: BATCH }],
      [{ id: SUBMISSION }],
      [{ id: PAYMENT, obligationId: OBLIGATION, nominal: 50_000 }],
      [{ id: BATCH_B }],
      [{ id: SUBMISSION_B }],
      [{ id: PAYMENT_B, obligationId: OBLIGATION_B, nominal: 50_000 }],
    );

    const result = await saveCollectionMatrix(matrixInput);

    expect(result).toMatchObject({ ok: true, savedCount: 2, idempotent: false });
    const batchInserts = db.operations.filter(
      (operation) =>
        operation.type === "insert" &&
        operation.table === collectionPaymentBatches,
    );
    expect(batchInserts).toHaveLength(2);
    const keys = batchInserts.map((operation) =>
      String(operation.values?.idempotencyKey),
    );
    expect(keys).toEqual([
      matrixBatchKey(matrixInput.idempotencyKey, PERIOD),
      matrixBatchKey(matrixInput.idempotencyKey, PERIOD_B),
    ]);
    expect(new Set(keys).size).toBe(2);
    expect(keys.every((key) => key.length <= 100)).toBe(true);
    expect(keys).not.toContain(matrixInput.idempotencyKey);
    expect(batchInserts.map((operation) => operation.values?.collectionPeriodId)).toEqual([
      PERIOD,
      PERIOD_B,
    ]);
    expect(
      batchInserts.every(
        (operation) => operation.values?.payloadHash === matrixExpectedHash,
      ),
    ).toBe(true);
    expect(auditCalls().map((audit) => audit.action)).toEqual([
      "payment.created_full",
      "payment.created_full",
    ]);
  });

  it("mengembalikan sukses idempoten saat seluruh batch periode sudah tersimpan", async () => {
    queueMatrixValidationSelects([
      {
        idempotencyKey: matrixBatchKey(matrixInput.idempotencyKey, PERIOD),
        payloadHash: matrixExpectedHash,
      },
      {
        idempotencyKey: matrixBatchKey(matrixInput.idempotencyKey, PERIOD_B),
        payloadHash: matrixExpectedHash,
      },
    ]);

    const result = await saveCollectionMatrix(matrixInput);

    expect(result).toMatchObject({ ok: true, savedCount: 0, idempotent: true });
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("menolak penggunaan ulang kunci idempotensi dengan payload berbeda", async () => {
    queueMatrixValidationSelects([
      {
        idempotencyKey: matrixBatchKey(matrixInput.idempotencyKey, PERIOD),
        payloadHash: "0".repeat(64),
      },
    ]);

    const result = await saveCollectionMatrix(matrixInput);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("Kunci idempotensi");
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it("mengembalikan idempoten saat balapan kunci batch dimenangkan transaksi lain dengan payload sama", async () => {
    const input = {
      typeId: TYPE,
      idempotencyKey: "kunci-matrix-race",
      obligationIds: [OBLIGATION],
    };
    const expectedHash = buildPaymentPayloadHash(TYPE, [
      { obligationId: OBLIGATION },
    ]);
    const conflict = Object.assign(new Error("duplicate key"), { code: "23505" });
    queueSinglePeriodSelects([]);
    db.queueSelects([
      {
        idempotencyKey: matrixBatchKey(input.idempotencyKey, PERIOD),
        payloadHash: expectedHash,
      },
    ]);
    db.queueInserts(conflict);

    const result = await saveCollectionMatrix(input);

    expect(result).toMatchObject({ ok: true, idempotent: true, savedCount: 0 });
    expect(db.operations).toHaveLength(0);
  });

  it("menolak bentrok kunci batch dengan payload berbeda sebagai error, bukan sukses", async () => {
    const input = {
      typeId: TYPE,
      idempotencyKey: "kunci-matrix-konflik",
      obligationIds: [OBLIGATION],
    };
    const conflict = Object.assign(new Error("duplicate key"), { code: "23505" });
    queueSinglePeriodSelects([]);
    db.queueSelects([
      {
        idempotencyKey: matrixBatchKey(input.idempotencyKey, PERIOD),
        payloadHash: "0".repeat(64),
      },
    ]);
    db.queueInserts(conflict);

    const result = await saveCollectionMatrix(input);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("Kunci idempotensi");
    expect(db.operations).toHaveLength(0);
  });

  it("tidak mengklaim sukses saat bentrok pembayaran aktif tanpa batch tersimpan", async () => {
    const input = {
      typeId: TYPE,
      idempotencyKey: "kunci-matrix-aktif",
      obligationIds: [OBLIGATION],
    };
    const conflict = Object.assign(new Error("duplicate key"), { code: "23505" });
    queueSinglePeriodSelects([]);
    db.queueSelects([]);
    db.queueInserts(conflict);

    const result = await saveCollectionMatrix(input);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("bentrok dengan data lain");
    expect(db.operations).toHaveLength(0);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });
});

// Referensi tabel dipakai untuk memastikan tidak ada operasi pada tabel kas.
void householdObligations;
