import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";

import {
  DataManagementClient,
  type ExportCardDefinition,
  type ImportCardDefinition,
} from "@/components/data-management/data-management-client";
import { authOptions } from "@/features/auth/options";
import {
  canAccessDataManagement,
  getAllowedExportDefinitions,
  getAllowedImportDefinitions,
} from "@/features/data-management/catalog";
import { todayJakarta } from "@/features/finance/logic";
import { connection } from "next/server";

export const instant = false;

export default async function DataManagementPage() {
  await connection();
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect("/login");
  }
  const roles = session.user.roles ?? [];
  if (!canAccessDataManagement(roles)) {
    redirect("/dashboard?error=akses");
  }

  const exportDefinitions: ExportCardDefinition[] = getAllowedExportDefinitions(
    roles,
  ).map((definition) => ({
    id: definition.id,
    label: definition.label,
    description: definition.description,
    filterMode: definition.filterMode,
    dateLabel: definition.dateLabel ?? null,
  }));

  const importDefinitions: ImportCardDefinition[] = getAllowedImportDefinitions(
    roles,
  ).map((definition) => ({
    id: definition.id,
    label: definition.label,
    description: definition.description,
    sheetName: definition.sheetName,
    headers: [...definition.headers],
    instructions: definition.instructions.map((instruction) => ({
      ...instruction,
    })),
    notes: [...definition.notes],
    templateFileName: definition.templateFileName,
    exampleSheetName: definition.exampleSheetName,
  }));

  const currentYear = Number(todayJakarta(new Date()).slice(0, 4));

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <header className="space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight">Manajemen Data</h1>
        <p className="text-muted-foreground">
          Ekspor data KasRT ke Excel dan impor data rumah tangga atau iuran
          bulanan melalui pratinjau yang aman.
        </p>
      </header>

      <DataManagementClient
        exportDefinitions={exportDefinitions}
        importDefinitions={importDefinitions}
        currentYear={currentYear}
      />
    </div>
  );
}
