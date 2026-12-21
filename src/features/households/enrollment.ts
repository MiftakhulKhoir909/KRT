import { and, eq, sql } from "drizzle-orm";

import type { Database } from "@/db";
import {
  collectionPeriods,
  collectionSubmissions,
  collectionTypes,
  householdObligations,
} from "@/db/schema";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * Rumah aktif baru/aktif kembali mengikuti periode iuran bulanan aktif mulai
 * bulan berjalan dan periode berikutnya yang belum terkunci (B38).
 */
export async function autoEnrollActiveHousehold(
  tx: Transaction,
  actorId: string,
  householdId: string,
): Promise<number> {
  const nowMonth = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  })
    .format(new Date())
    .slice(0, 7);
  const periods = await tx
    .select({
      id: collectionPeriods.id,
      tanggalMulai: collectionPeriods.tanggalMulai,
      nominalKewajiban: collectionPeriods.nominalKewajiban,
      submissionStatus: collectionSubmissions.status,
    })
    .from(collectionPeriods)
    .innerJoin(collectionTypes, eq(collectionPeriods.collectionTypeId, collectionTypes.id))
    .leftJoin(collectionSubmissions, eq(collectionSubmissions.collectionPeriodId, collectionPeriods.id))
    .where(
      and(
        eq(collectionTypes.monthlyMode, true),
        eq(collectionTypes.isActive, true),
        eq(collectionPeriods.status, "active"),
        sql`${collectionPeriods.tanggalMulai}::text >= ${nowMonth + "-01"}`,
        sql`coalesce(${collectionSubmissions.status}, 'draft') not in ('submitted', 'approved', 'settled')`,
      ),
    )
    // Kunci hanya baris periode (sisi inner join). PostgreSQL menolak
    // FOR UPDATE pada sisi nullable LEFT JOIN (collection_submissions).
    .for("update", { of: collectionPeriods });

  let created = 0;
  for (const period of periods) {
    const inserted = await tx
      .insert(householdObligations)
      .values({
        householdId,
        collectionPeriodId: period.id,
        nominalKewajiban: period.nominalKewajiban,
        status: "included",
        dibuatOleh: actorId,
      })
      .onConflictDoNothing()
      .returning({ id: householdObligations.id });
    created += inserted.length;
  }
  return created;
}
