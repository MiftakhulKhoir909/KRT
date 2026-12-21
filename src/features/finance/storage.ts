import "server-only";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const DEFAULT_BUCKET = "kasrt-bukti";

interface StorageConfig {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

let cachedClient: S3Client | undefined;
let cachedConfig: StorageConfig | undefined;

function resolveStorageConfig(): StorageConfig {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  const region = process.env.AWS_REGION;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
  const bucket = process.env.OBJECT_STORAGE_BUCKET ?? DEFAULT_BUCKET;

  if (!endpoint || !region || !accessKeyId || !secretAccessKey) {
    throw new Error("Konfigurasi Neon Object Storage belum lengkap.");
  }

  return { endpoint, region, accessKeyId, secretAccessKey, bucket };
}

function getStorage(): { client: S3Client; config: StorageConfig } {
  if (!cachedClient || !cachedConfig) {
    const config = resolveStorageConfig();
    cachedClient = new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: true,
    });
    cachedConfig = config;
  }
  return { client: cachedClient, config: cachedConfig };
}

/** Memastikan konfigurasi penyimpanan tersedia tanpa membocorkan nilainya. */
export function isObjectStorageConfigured(): boolean {
  try {
    resolveStorageConfig();
    return true;
  } catch {
    return false;
  }
}

export async function uploadPrivateObject(input: {
  key: string;
  body: Uint8Array;
  contentType: string;
}): Promise<void> {
  const { client, config } = getStorage();
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: input.key,
      Body: input.body,
      ContentType: input.contentType,
      CacheControl: "private, no-store",
    }),
  );
}

export async function downloadPrivateObject(key: string): Promise<{
  body: Uint8Array;
  contentType: string | undefined;
  contentLength: number | undefined;
} | null> {
  const { client, config } = getStorage();
  try {
    const result = await client.send(
      new GetObjectCommand({ Bucket: config.bucket, Key: key }),
    );
    if (!result.Body) return null;
    const bytes = await result.Body.transformToByteArray();
    return {
      body: bytes,
      contentType: result.ContentType,
      contentLength: result.ContentLength,
    };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "name" in error &&
      (error.name === "NoSuchKey" || error.name === "NotFound")
    ) {
      return null;
    }
    if (
      typeof error === "object" &&
      error !== null &&
      "$metadata" in error &&
      typeof error.$metadata === "object" &&
      error.$metadata !== null &&
      "httpStatusCode" in error.$metadata &&
      error.$metadata.httpStatusCode === 404
    ) {
      return null;
    }
    throw error;
  }
}

/** Hanya dipakai untuk membersihkan objek yatim saat metadata gagal disimpan. */
export async function deleteOrphanObject(key: string): Promise<void> {
  try {
    const { client, config } = getStorage();
    await client.send(
      new DeleteObjectCommand({ Bucket: config.bucket, Key: key }),
    );
  } catch {
    // Pembersihan best-effort; jangan menimpa kesalahan utama.
  }
}
