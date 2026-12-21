import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { IMPORT_PREVIEW_TTL_MS, type ImportType } from "./catalog";

export interface ImportPreviewTokenPayload {
  v: 1;
  actorId: string;
  jenis: ImportType;
  fileHash: string;
  exp: number;
}

export interface PreviewTokenExpectation {
  actorId: string;
  jenis: ImportType;
  fileHash: string;
}

export type PreviewTokenVerification =
  | { ok: true; payload: ImportPreviewTokenPayload }
  | { ok: false; reason: "format" | "signature" | "expired" | "mismatch" };

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) {
    throw new Error("Konfigurasi keamanan sesi belum tersedia.");
  }
  return secret;
}

export function hashImportFile(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function sign(payload: string): string {
  return createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
}

/**
 * Token pratinjau mengikat konfirmasi ke aktor, jenis data, dan isi berkas
 * yang sudah dipratinjau. Token tidak menyimpan isi baris Excel.
 */
export function createPreviewToken(
  input: PreviewTokenExpectation,
  now: number = Date.now(),
  ttlMs: number = IMPORT_PREVIEW_TTL_MS,
): string {
  const payload: ImportPreviewTokenPayload = {
    v: 1,
    actorId: input.actorId,
    jenis: input.jenis,
    fileHash: input.fileHash,
    exp: now + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `${encoded}.${sign(encoded)}`;
}

export function verifyPreviewToken(
  token: string,
  expected: PreviewTokenExpectation,
  now: number = Date.now(),
): PreviewTokenVerification {
  if (typeof token !== "string" || token.length > 4096) {
    return { ok: false, reason: "format" };
  }
  const [encoded, signature, ...rest] = token.split(".");
  if (!encoded || !signature || rest.length > 0) {
    return { ok: false, reason: "format" };
  }

  const expectedSignature = sign(encoded);
  const providedBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expectedSignature, "utf8");
  if (
    providedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    return { ok: false, reason: "signature" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "format" };
  }
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    (parsed as { v?: unknown }).v !== 1
  ) {
    return { ok: false, reason: "format" };
  }
  const payload = parsed as Partial<ImportPreviewTokenPayload>;
  if (
    typeof payload.actorId !== "string" ||
    typeof payload.jenis !== "string" ||
    typeof payload.fileHash !== "string" ||
    typeof payload.exp !== "number"
  ) {
    return { ok: false, reason: "format" };
  }
  if (payload.exp <= now) {
    return { ok: false, reason: "expired" };
  }
  if (
    payload.actorId !== expected.actorId ||
    payload.jenis !== expected.jenis ||
    payload.fileHash !== expected.fileHash
  ) {
    return { ok: false, reason: "mismatch" };
  }

  return { ok: true, payload: payload as ImportPreviewTokenPayload };
}
