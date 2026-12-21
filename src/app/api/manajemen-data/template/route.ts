import { getImportDefinition } from "@/features/data-management/catalog";
import { buildTemplateWorkbook } from "@/features/data-management/excel";
import { excelResponse, jsonError } from "@/features/data-management/http";
import { authorizeServerRequest } from "@/server/authorization";

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const jenis = url.searchParams.get("jenis") ?? "";
  const definition = getImportDefinition(jenis);
  if (!definition) {
    return jsonError(400, "Jenis template impor tidak dikenal.");
  }

  const auth = await authorizeServerRequest(definition.permission);
  if (!auth.ok) {
    return jsonError(
      auth.status,
      auth.status === 401
        ? "Silakan masuk terlebih dahulu."
        : "Anda tidak memiliki akses untuk mengunduh template ini.",
      auth.status === 401 ? "BELUM_MASUK" : "AKSES_DITOLAK",
    );
  }

  try {
    const buffer = await buildTemplateWorkbook(definition.id);
    return excelResponse(buffer, definition.templateFileName);
  } catch (error) {
    console.error(
      "Pembuatan template gagal:",
      error instanceof Error ? error.message : "kesalahan tidak diketahui",
    );
    return jsonError(
      500,
      "Terjadi kesalahan saat menyiapkan template. Silakan coba lagi.",
      "KESALAHAN_SERVER",
    );
  }
}
