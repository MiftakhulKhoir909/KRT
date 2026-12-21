import "server-only";

import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";

import { getDb, type Database } from "@/db";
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
import { writeAuditLog } from "@/features/audit/service";
import { hasPermission, type RoleCode } from "@/features/auth/roles";
import { monthlyPeriodDates } from "@/features/collections/monthly";
import { autoEnrollActiveHousehold } from "@/features/households/enrollment";

import {
  getImportDefinition,
  MAX_TOTAL_PERIODS_PER_IMPORT,
  type ImportDefinition,
  type ImportType,
} from "./catalog";
import {
  ImportFileError,
  parseImportWorkbook,
  sanitizeImportFileName,
  validateImportFileMeta,
  validateXlsxBytes,
} from "./import-parser";
import {
  inclusiveMonthCount,
  isHouseholdImportData,
  isMonthlyImportData,
  normalizeImportKey,
  summarizeImportRows,
  validateHouseholdRows,
  validateMonthlyRows,
  type CollectorOption,
  type HouseholdImportData,
  type ImportRowResult,
  type ImportRowStatus,
  type MonthlyImportData,
} from "./import-validators";
import {
  createPreviewToken,
  hashImportFile,
  verifyPreviewToken,
} from "./preview-token";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type ContextDb = Pick<Database, "select">;

export type DataImportErrorCode =
  | "JENIS_TIDAK_DIKENAL"
  | "AKSES_DITOLAK"
  | "TOKEN_KEDALUWARSA"
  | "TOKEN_TIDAK_VALID"
  | "BARIS_BERMASALAH"
  | "TIDAK_ADA_BARIS_VALID"
  | "KONFLIK_DATA";

export class DataImportError extends Error {
  readonly code: DataImportErrorCode;

  constructor(code: DataImportErrorCode, message: string) {
    super(message);
    this.name = "DataImportError";
    this.code = code;
  }
}

export interface DataImportActor {
  userId: string;
  roles: readonly RoleCode[];
}

export interface ImportPreviewRow {
  rowNumber: number;
  status: ImportRowStatus;
  label: string;
  messages: string[];
}

export interface ImportPreviewResult {
  jenis: ImportType;
  label: string;
  fileName: string;
  token: string;
  summary: {
    totalRows: number;
    validRows: number;
    invalidRows: number;
    duplicateRows: number;
  };
  rows: ImportPreviewRow[];
  requiresPartialConfirmation: boolean;
  canImport: boolean;
}

export type ImportCommitOutcome = "imported" | "skipped_duplicate" | "skipped_invalid";

export interface ImportCommitRow {
  rowNumber: number;
  label: string;
  outcome: ImportCommitOutcome;
  message: string;
}

export interface ImportCommitResult {
  jenis: ImportType;
  label: string;
  fileName: string;
  summary: {
    totalRows: number;
    importedRows: number;
    skippedDuplicateRows: number;
    skippedInvalidRows: number;
  };
  rows: ImportCommitRow[];
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "23505"
  );
}

export function currentJakartaMonth(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  })
    .format(now)
    .slice(0, 7);
}

async function loadExistingHouseholdCodes(db: ContextDb): Promise<Set<string>> {
  const rows = await db.select({ kode: households.kode }).from(households);
  return new Set(rows.map((row) => normalizeImportKey(row.kode)));
}

async function loadExistingCollectionTypeNames(
  db: ContextDb,
): Promise<Set<string>> {
  const rows = await db
    .select({ nama: collectionTypes.nama })
    .from(collectionTypes);
  return new Set(rows.map((row) => normalizeImportKey(row.nama)));
}

async function loadActiveCollectors(db: ContextDb): Promise<CollectorOption[]> {
  const rows = await db
    .select({
      id: users.id,
      nama: users.nama,
      email: users.email,
    })
    .from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id))
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(and(eq(users.isActive, true), eq(roles.kode, "PETUGAS_PUNGUTAN")))
    .orderBy(asc(users.nama));
  return rows;
}

function applyMonthlyPeriodBudget(
  rows: readonly ImportRowResult[],
): ImportRowResult[] {
  let totalMonths = 0;
  return rows.map((row) => {
    if (
      row.status !== "valid" ||
      !row.data ||
      !isMonthlyImportData(row.data)
    ) {
      return row;
    }
    const months = inclusiveMonthCount(
      row.data.bulanMulai,
      row.data.bulanSelesai,
    );
    if (totalMonths + months > MAX_TOTAL_PERIODS_PER_IMPORT) {
      return {
        rowNumber: row.rowNumber,
        status: "invalid" as const,
        label: row.label,
        messages: [
          `Total periode bulanan dalam satu kali impor melebihi batas ${MAX_TOTAL_PERIODS_PER_IMPORT} bulan.`,
        ],
      };
    }
    totalMonths += months;
    return row;
  });
}

async function validateRowsAgainstDb(
  db: ContextDb,
  jenis: ImportType,
  rawRows: Awaited<ReturnType<typeof parseImportWorkbook>>["rows"],
  now: Date,
): Promise<ImportRowResult[]> {
  if (jenis === "rumah_tangga") {
    const existingCodes = await loadExistingHouseholdCodes(db);
    return validateHouseholdRows(rawRows, { existingCodes });
  }

  const [existingNames, collectors] = await Promise.all([
    loadExistingCollectionTypeNames(db),
    loadActiveCollectors(db),
  ]);
  const results: ImportRowResult[] = validateMonthlyRows(rawRows, {
    existingNames,
    collectors,
    currentMonth: currentJakartaMonth(now),
  });
  return applyMonthlyPeriodBudget(results);
}

function toPreviewRows(rows: readonly ImportRowResult[]): ImportPreviewRow[] {
  return rows.map((row) => ({
    rowNumber: row.rowNumber,
    status: row.status,
    label: row.label,
    messages: [...row.messages],
  }));
}

function authorizeImport(
  roles: readonly RoleCode[],
  jenis: string,
): ImportDefinition {
  const definition = getImportDefinition(jenis);
  if (!definition) {
    throw new DataImportError(
      "JENIS_TIDAK_DIKENAL",
      "Jenis data impor tidak dikenal. Hanya data rumah tangga dan iuran bulanan yang dapat diimpor.",
    );
  }
  if (!hasPermission(roles, definition.permission)) {
    throw new DataImportError(
      "AKSES_DITOLAK",
      "Anda tidak memiliki akses untuk mengimpor jenis data ini.",
    );
  }
  return definition;
}

function prepareParsedWorkbook(input: {
  fileName: string;
  bytes: Uint8Array;
  definition: ImportDefinition;
}) {
  const fileName = sanitizeImportFileName(input.fileName);
  const metaIssue = validateImportFileMeta(fileName, input.bytes.length);
  if (metaIssue) throw new ImportFileError(metaIssue);
  const signatureIssue = validateXlsxBytes(input.bytes);
  if (signatureIssue) throw new ImportFileError(signatureIssue);
  return parseImportWorkbook(input.bytes, input.definition.id).then((parsed) => ({
    fileName,
    parsed,
  }));
}

/**
 * Tahap pratinjau: membaca dan memvalidasi berkas tanpa menulis apa pun ke
 * database. Token mengikat konfirmasi ke aktor, jenis data, dan isi berkas.
 */
export async function previewImportForActor(input: {
  actor: DataImportActor;
  jenis: string;
  fileName: string;
  bytes: Uint8Array;
  now?: Date;
}): Promise<ImportPreviewResult> {
  const definition = authorizeImport(input.actor.roles, input.jenis);
  const now = input.now ?? new Date();
  const { fileName, parsed } = await prepareParsedWorkbook({
    fileName: input.fileName,
    bytes: input.bytes,
    definition,
  });

  const results = await validateRowsAgainstDb(
    getDb(),
    definition.id,
    parsed.rows,
    now,
  );
  const summary = summarizeImportRows(results);
  const fileHash = hashImportFile(input.bytes);
  const token = createPreviewToken(
    {
      actorId: input.actor.userId,
      jenis: definition.id,
      fileHash,
    },
    now.getTime(),
  );

  return {
    jenis: definition.id,
    label: definition.label,
    fileName,
    token,
    summary,
    rows: toPreviewRows(results),
    requiresPartialConfirmation: summary.invalidRows > 0,
    canImport: summary.validRows > 0,
  };
}

async function insertHouseholdRows(
  tx: Transaction,
  actorId: string,
  validRows: readonly ImportRowResult<HouseholdImportData>[],
): Promise<void> {
  if (validRows.length === 0) return;
  const created = await tx
    .insert(households)
    .values(
      validRows.map((row) => ({
        kode: row.data!.kode,
        namaKepalaKeluarga: row.data!.namaKepalaKeluarga,
        isActive: row.data!.isActive,
        catatan: row.data!.catatan,
      })),
    )
    .returning({ id: households.id, isActive: households.isActive });

  for (const household of created) {
    if (household.isActive) {
      await autoEnrollActiveHousehold(tx, actorId, household.id);
    }
  }
}

async function insertMonthlyRows(
  tx: Transaction,
  actorId: string,
  validRows: readonly ImportRowResult<MonthlyImportData>[],
): Promise<void> {
  if (validRows.length === 0) return;
  const activeHouseholds = await tx
    .select({ id: households.id })
    .from(households)
    .where(eq(households.isActive, true));

  for (const row of validRows) {
    const data = row.data!;
    const periods = monthlyPeriodDates(data.bulanMulai, data.bulanSelesai);
    if (periods.length === 0) {
      throw new Error("Rentang periode iuran tidak valid.");
    }

    const [createdType] = await tx
      .insert(collectionTypes)
      .values({
        nama: data.nama,
        nominalStandar: data.nominalPerBulan,
        monthlyMode: true,
        monthlyNominal: data.nominalPerBulan,
        startMonth: data.bulanMulai.slice(0, 7),
        endMonth: data.bulanSelesai.slice(0, 7),
        defaultCollectorId: data.collectorId,
        isActive: true,
      })
      .returning({ id: collectionTypes.id });
    if (!createdType) throw new Error("Iuran gagal dibuat.");

    for (const period of periods) {
      const [createdPeriod] = await tx
        .insert(collectionPeriods)
        .values({
          collectionTypeId: createdType.id,
          nama: period.name,
          tanggalMulai: period.start,
          tanggalSelesai: period.end,
          nominalKewajiban: data.nominalPerBulan,
          status: "active",
        })
        .returning({ id: collectionPeriods.id });
      if (!createdPeriod) throw new Error("Periode iuran gagal dibuat.");

      await tx.insert(collectionAssignments).values({
        collectionPeriodId: createdPeriod.id,
        userId: data.collectorId,
        assignedBy: actorId,
      });

      if (activeHouseholds.length > 0) {
        await tx.insert(householdObligations).values(
          activeHouseholds.map((household) => ({
            householdId: household.id,
            collectionPeriodId: createdPeriod.id,
            nominalKewajiban: data.nominalPerBulan,
            status: "included" as const,
            dibuatOleh: actorId,
          })),
        );
      }
    }

    await writeAuditLog(tx, {
      actorId,
      action: "monthly_collection.created",
      entityType: "collection_type",
      entityId: createdType.id,
      metadata: {
        name: data.nama,
        nominalPerBulan: data.nominalPerBulan,
        periodCount: periods.length,
        householdCount: activeHouseholds.length,
        collectorId: data.collectorId,
        source: "excel_import",
      },
    });
  }
}

/**
 * Tahap konfirmasi: seluruh validasi diulang dari awal di dalam transaksi.
 * Baris dari browser tidak pernah dipercaya; token hanya mengesahkan berkas
 * yang sama dengan yang telah dipratinjau oleh aktor yang sama.
 */
export async function commitImportForActor(input: {
  actor: DataImportActor;
  jenis: string;
  fileName: string;
  bytes: Uint8Array;
  token: string;
  allowPartial: boolean;
  now?: Date;
}): Promise<ImportCommitResult> {
  const definition = authorizeImport(input.actor.roles, input.jenis);
  const now = input.now ?? new Date();
  const { fileName, parsed } = await prepareParsedWorkbook({
    fileName: input.fileName,
    bytes: input.bytes,
    definition,
  });

  const fileHash = hashImportFile(input.bytes);
  const verification = verifyPreviewToken(
    input.token,
    {
      actorId: input.actor.userId,
      jenis: definition.id,
      fileHash,
    },
    now.getTime(),
  );
  if (!verification.ok) {
    if (verification.reason === "expired") {
      throw new DataImportError(
        "TOKEN_KEDALUWARSA",
        "Pratinjau impor sudah kedaluwarsa. Unggah ulang berkas untuk pratinjau baru.",
      );
    }
    throw new DataImportError(
      "TOKEN_TIDAK_VALID",
      "Konfirmasi impor tidak valid. Lakukan pratinjau ulang sebelum menyimpan.",
    );
  }

  try {
    return await getDb().transaction(async (tx) => {
      // Serialisasi impor bersamaan agar pemeriksaan duplikat tetap konsisten.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('kasrt:data-import'))`,
      );

      const results = await validateRowsAgainstDb(
        tx,
        definition.id,
        parsed.rows,
        now,
      );
      const summary = summarizeImportRows(results);

      if (summary.invalidRows > 0 && !input.allowPartial) {
        throw new DataImportError(
          "BARIS_BERMASALAH",
          `Masih ada ${summary.invalidRows} baris bermasalah. Perbaiki berkas atau pilih untuk mengimpor hanya baris valid.`,
        );
      }
      if (summary.validRows === 0) {
        throw new DataImportError(
          "TIDAK_ADA_BARIS_VALID",
          "Tidak ada baris valid yang dapat disimpan. Tidak ada data yang diubah.",
        );
      }

      if (definition.id === "rumah_tangga") {
        const validRows = results.filter(
          (row): row is ImportRowResult<HouseholdImportData> =>
            row.status === "valid" &&
            isHouseholdImportData(row.data) &&
            "kode" in row.data,
        );
        await insertHouseholdRows(tx, input.actor.userId, validRows);
      } else {
        const validRows = results.filter(
          (row): row is ImportRowResult<MonthlyImportData> =>
            row.status === "valid" &&
            isMonthlyImportData(row.data) &&
            "nominalPerBulan" in row.data,
        );
        await insertMonthlyRows(tx, input.actor.userId, validRows);
      }

      const outcomeRows: ImportCommitRow[] = results.map((row) => {
        if (row.status === "valid") {
          return {
            rowNumber: row.rowNumber,
            label: row.label,
            outcome: "imported",
            message: "Berhasil disimpan.",
          };
        }
        if (row.status === "duplicate") {
          return {
            rowNumber: row.rowNumber,
            label: row.label,
            outcome: "skipped_duplicate",
            message: `Dilewati: ${row.messages.join(" ")}`,
          };
        }
        return {
          rowNumber: row.rowNumber,
          label: row.label,
          outcome: "skipped_invalid",
          message: `Dilewati: ${row.messages.join(" ")}`,
        };
      });

      await writeAuditLog(tx, {
        actorId: input.actor.userId,
        action: "data_import.completed",
        entityType: "data_import",
        entityId: randomUUID(),
        metadata: {
          jenis: definition.id,
          fileName,
          fileHash,
          totalRows: summary.totalRows,
          importedRows: summary.validRows,
          skippedInvalidRows: summary.invalidRows,
          skippedDuplicateRows: summary.duplicateRows,
          allowPartial: input.allowPartial,
        },
      });

      return {
        jenis: definition.id,
        label: definition.label,
        fileName,
        summary: {
          totalRows: summary.totalRows,
          importedRows: summary.validRows,
          skippedDuplicateRows: summary.duplicateRows,
          skippedInvalidRows: summary.invalidRows,
        },
        rows: outcomeRows,
      };
    });
  } catch (error) {
    if (error instanceof DataImportError || error instanceof ImportFileError) {
      throw error;
    }
    if (isUniqueViolation(error)) {
      throw new DataImportError(
        "KONFLIK_DATA",
        "Data duplikat terdeteksi saat menyimpan. Tidak ada data yang disimpan; lakukan pratinjau ulang.",
      );
    }
    throw error;
  }
}
