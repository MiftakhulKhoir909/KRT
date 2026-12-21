import { getExportDefinition } from "@/features/data-management/catalog";
import {
  buildExportForActor,
  DataExportError,
} from "@/features/data-management/export-service";
import { excelResponse, jsonError } from "@/features/data-management/http";
import { authorizeServerRequest } from "@/server/authorization";

const FILTER_KEYS = ["tahun", "bulan", "dari", "sampai"] as const;

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const jenis = url.searchParams.get("jenis") ?? "";
  const definition = getExportDefinition(jenis);
  if (!definition) {
    return jsonError(400, "Jenis data ekspor tidak dikenal.");
  }

  const auth = await authorizeServerRequest(definition.permission);
  if (!auth.ok) {
    return jsonError(
      auth.status,
      auth.status === 401
        ? "Silakan masuk terlebih dahulu."
        : "Anda tidak memiliki akses untuk mengekspor data ini.",
      auth.status === 401 ? "BELUM_MASUK" : "AKSES_DITOLAK",
    );
  }

  const rawFilters: Record<string, string> = {};
  for (const key of FILTER_KEYS) {
    const value = url.searchParams.get(key);
    if (value !== null && value.trim() !== "") rawFilters[key] = value.trim();
  }

  try {
    const result = await buildExportForActor({
      actor: auth.actor,
      jenis: definition.id,
      rawFilters,
    });
    return excelResponse(result.buffer, result.fileName);
  } catch (error) {
    if (error instanceof DataExportError) {
      const status =
        error.code === "AKSES_DITOLAK"
          ? 403
          : error.code === "FILTER_TIDAK_VALID" ||
              error.code === "JENIS_TIDAK_DIKENAL"
            ? 400
            : 500;
      return jsonError(status, error.message, error.code);
    }
    console.error(
      "Ekspor data gagal:",
      error instanceof Error ? error.message : "kesalahan tidak diketahui",
    );
    return jsonError(
      500,
      "Terjadi kesalahan saat menyiapkan berkas ekspor. Silakan coba lagi.",
      "KESALAHAN_SERVER",
    );
  }
}
