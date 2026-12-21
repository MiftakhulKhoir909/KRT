import { jsonError } from "./http";
import { ImportFileError } from "./import-parser";
import { DataImportError } from "./import-service";

/** Memetakan galat impor ke respons aman tanpa membocorkan detail internal. */
export function importRouteErrorResponse(error: unknown): Response {
  if (error instanceof ImportFileError) {
    return jsonError(400, error.message, error.code);
  }
  if (error instanceof DataImportError) {
    const status =
      error.code === "AKSES_DITOLAK"
        ? 403
        : error.code === "KONFLIK_DATA"
          ? 409
          : 400;
    return jsonError(status, error.message, error.code);
  }
  console.error(
    "Impor data gagal:",
    error instanceof Error ? error.message : "kesalahan tidak diketahui",
  );
  return jsonError(
    500,
    "Terjadi kesalahan saat memproses impor. Tidak ada data yang disimpan.",
    "KESALAHAN_SERVER",
  );
}
