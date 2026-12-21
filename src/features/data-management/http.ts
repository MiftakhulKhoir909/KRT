import { EXCEL_MIME_TYPE } from "./catalog";

export function excelResponse(buffer: Buffer, fileName: string): Response {
  const asciiName =
    fileName
      .replace(/[^\x20-\x7e]/g, "_")
      .replace(/["\\]/g, "_")
      .slice(0, 180) || "KasRT.xlsx";
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": EXCEL_MIME_TYPE,
      "Content-Length": String(buffer.length),
      "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function jsonError(
  status: number,
  message: string,
  code?: string,
): Response {
  return Response.json(
    { ok: false, ...(code ? { code } : {}), message },
    {
      status,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}

export function jsonOk(payload: Record<string, unknown>): Response {
  return Response.json(payload, {
    status: 200,
    headers: { "Cache-Control": "private, no-store" },
  });
}
