import { MAX_IMPORT_BYTES } from "./catalog";

export type ParsedImportUpload =
  | {
      ok: true;
      jenis: string;
      fileName: string;
      bytes: Uint8Array;
      token: string | null;
      allowPartial: boolean | null;
    }
  | { ok: false; status: number; message: string };

const MULTIPART_OVERHEAD_BYTES = 512 * 1024;

/**
 * Membaca unggahan multipart untuk impor. Nama berkas tidak pernah dipakai
 * sebagai path penyimpanan; isi berkas hanya hidup di memori permintaan.
 */
export async function parseImportUploadRequest(
  request: Request,
): Promise<ParsedImportUpload> {
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const size = Number(contentLength);
    if (Number.isFinite(size) && size > MAX_IMPORT_BYTES + MULTIPART_OVERHEAD_BYTES) {
      return {
        ok: false,
        status: 413,
        message: "Ukuran berkas melebihi batas 2 MB.",
      };
    }
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    return {
      ok: false,
      status: 400,
      message: "Permintaan unggah harus menggunakan formulir multipart.",
    };
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return {
      ok: false,
      status: 400,
      message: "Berkas unggahan tidak dapat dibaca.",
    };
  }

  const jenisValue = form.get("jenis");
  if (typeof jenisValue !== "string" || jenisValue.trim() === "") {
    return { ok: false, status: 400, message: "Jenis data impor wajib dipilih." };
  }

  const file = form.get("file");
  if (
    file === null ||
    typeof file === "string" ||
    typeof (file as { arrayBuffer?: unknown }).arrayBuffer !== "function"
  ) {
    return {
      ok: false,
      status: 400,
      message: "Berkas Excel .xlsx wajib dipilih.",
    };
  }

  const uploaded = file as File;
  if (typeof uploaded.size === "number" && uploaded.size > MAX_IMPORT_BYTES) {
    return {
      ok: false,
      status: 413,
      message: "Ukuran berkas melebihi batas 2 MB.",
    };
  }

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await uploaded.arrayBuffer());
  } catch {
    return {
      ok: false,
      status: 400,
      message: "Berkas unggahan tidak dapat dibaca.",
    };
  }
  if (bytes.byteLength === 0) {
    return { ok: false, status: 400, message: "Berkas kosong atau tidak dapat dibaca." };
  }
  if (bytes.byteLength > MAX_IMPORT_BYTES) {
    return {
      ok: false,
      status: 413,
      message: "Ukuran berkas melebihi batas 2 MB.",
    };
  }

  const tokenValue = form.get("token");
  const allowPartialValue = form.get("allowPartial");
  return {
    ok: true,
    jenis: jenisValue.trim(),
    fileName: typeof uploaded.name === "string" ? uploaded.name : "",
    bytes,
    token: typeof tokenValue === "string" ? tokenValue : null,
    allowPartial:
      allowPartialValue === "true"
        ? true
        : allowPartialValue === "false"
          ? false
          : null,
  };
}
