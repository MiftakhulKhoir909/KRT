import { getImportDefinition } from "@/features/data-management/catalog";
import { jsonError, jsonOk } from "@/features/data-management/http";
import { importRouteErrorResponse } from "@/features/data-management/import-http";
import { commitImportForActor } from "@/features/data-management/import-service";
import { parseImportUploadRequest } from "@/features/data-management/upload-request";
import { hasPermission } from "@/features/auth/roles";
import { authorizeServerRequest } from "@/server/authorization";

export async function POST(request: Request): Promise<Response> {
  const baseAuth = await authorizeServerRequest("dashboard:view");
  if (!baseAuth.ok) {
    return jsonError(
      baseAuth.status,
      baseAuth.status === 401
        ? "Silakan masuk terlebih dahulu."
        : "Akses ditolak.",
      baseAuth.status === 401 ? "BELUM_MASUK" : "AKSES_DITOLAK",
    );
  }

  const upload = await parseImportUploadRequest(request);
  if (!upload.ok) {
    return jsonError(upload.status, upload.message);
  }

  const definition = getImportDefinition(upload.jenis);
  if (!definition) {
    return jsonError(
      400,
      "Jenis data impor tidak dikenal. Hanya data rumah tangga dan iuran bulanan yang dapat diimpor.",
      "JENIS_TIDAK_DIKENAL",
    );
  }
  if (!hasPermission(baseAuth.actor.roles, definition.permission)) {
    return jsonError(
      403,
      "Anda tidak memiliki akses untuk mengimpor jenis data ini.",
      "AKSES_DITOLAK",
    );
  }

  try {
    const result = await commitImportForActor({
      actor: {
        userId: baseAuth.actor.userId,
        roles: baseAuth.actor.roles,
      },
      jenis: definition.id,
      fileName: upload.fileName,
      bytes: upload.bytes,
      token: upload.token ?? "",
      allowPartial: upload.allowPartial === true,
    });
    return jsonOk({ ok: true, result });
  } catch (error) {
    return importRouteErrorResponse(error);
  }
}
