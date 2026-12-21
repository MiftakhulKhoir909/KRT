import "server-only";

import { eq, sql } from "drizzle-orm";

import type { Database } from "@/db";
import { householdObligations } from "@/db/schema";

import { deriveHouseholdSummary } from "./logic";

type DbExecutor = Pick<Database, "select">;

export interface PeriodPaymentSummary {
  totalHouseholds: number;
  counts: {
    belum_bayar: number;

    lunas: number;
    dikecualikan: number;
  };
  totalKewajiban: number;
  totalDibayar: number;
  totalSisa: number;
}

export async function calculatePeriodPaymentSummary(
  db: DbExecutor,
  periodId: string,
): Promise<PeriodPaymentSummary> {
  const rows = await db
    .select({
      status: householdObligations.status,
      nominalKewajiban: householdObligations.nominalKewajiban,
      totalDibayar:
        sql<string>`coalesce((select sum(p.nominal) from collection_payments p where p.obligation_id = ${householdObligations.id} and p.voided_at is null), 0)`,
    })
    .from(householdObligations)
    .where(eq(householdObligations.collectionPeriodId, periodId));

  return deriveHouseholdSummary(
    rows.map((row) => ({
      status: row.status,
      nominalKewajiban: row.nominalKewajiban,
      totalDibayar: Number(row.totalDibayar),
    })),
  );
}
