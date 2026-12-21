import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { collectionPeriods } from "@/db/schema";
import { connection } from "next/server";

import { requireServerPermission } from "@/server/authorization";

export const instant = false;

export default async function LegacyCollectionPeriodDetailRedirect({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  await requireServerPermission("collections:configure");
  const { id } = await params;
  const [period] = await getDb().select({ collectionTypeId: collectionPeriods.collectionTypeId }).from(collectionPeriods).where(eq(collectionPeriods.id, id)).limit(1);
  if (!period) redirect("/dashboard/pungutan");
  redirect(`/dashboard/pungutan/${period.collectionTypeId}`);
}
