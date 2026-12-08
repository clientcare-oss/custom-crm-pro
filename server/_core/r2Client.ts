import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

function readRuntimeEnv(key: string): string {
  const fromProcess = process.env[key];
  if (fromProcess && fromProcess.trim()) return fromProcess.trim();
  const fromCf = (globalThis as Record<string, any>).__CF_ENV__?.[key];
  if (typeof fromCf === "string" && fromCf.trim()) return fromCf.trim();
  return "";
}

export function getR2Config(): {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  configured: boolean;
} {
  const endpoint =
    readRuntimeEnv("R2_ENDPOINT") ||
    "https://fa65a33e99b08d8202d3afa0b305a1c4.r2.cloudflarestorage.com";
  const accessKeyId = readRuntimeEnv("R2_ACCESS_KEY_ID");
  const secretAccessKey = readRuntimeEnv("R2_SECRET_ACCESS_KEY");
  const bucketName = readRuntimeEnv("R2_BUCKET_NAME") || "custom-crm-pro";
  return {
    endpoint,
    accessKeyId,
    secretAccessKey,
    bucketName,
    configured: Boolean(accessKeyId && secretAccessKey),
  };
}

let cachedClientKey = "";
let cachedR2Client: S3Client | null = null;

/**
 * Lazily instantiates the S3-compatible R2 client from runtime secrets.
 * Fails closed when R2_ACCESS_KEY_ID or R2_SECRET_ACCESS_KEY are missing.
 */
export function getR2Client(): S3Client {
  const cfg = getR2Config();
  if (!cfg.configured) {
    throw new Error(
      "R2 storage credentials (R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY) are not configured in environment secrets."
    );
  }
  const cacheSig = `${cfg.endpoint}|${cfg.accessKeyId}|${cfg.bucketName}`;
  if (!cachedR2Client || cachedClientKey !== cacheSig) {
    cachedClientKey = cacheSig;
    cachedR2Client = new S3Client({
      region: "auto",
      endpoint: cfg.endpoint,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
      forcePathStyle: true,
    });
  }
  return cachedR2Client;
}

/**
 * Generates a presigned PUT URL for uploading a file directly to R2.
 * Fails closed if R2 secrets are not configured in runtime environment.
 */
export async function getR2SignedUploadUrl(
  key: string,
  contentType: string = "application/octet-stream",
  expiresIn: number = 3600
): Promise<string> {
  const cfg = getR2Config();
  const client = getR2Client();
  const command = new PutObjectCommand({
    Bucket: cfg.bucketName,
    Key: key,
    ContentType: contentType,
  });

  return await getSignedUrl(client, command, { expiresIn });
}

/**
 * Generates a presigned GET URL for downloading a file directly from R2.
 * Fails closed if R2 secrets are not configured in runtime environment.
 */
export async function getR2SignedDownloadUrl(
  key: string,
  expiresIn: number = 3600
): Promise<string> {
  const cfg = getR2Config();
  const client = getR2Client();
  const command = new GetObjectCommand({
    Bucket: cfg.bucketName,
    Key: key,
  });

  return await getSignedUrl(client, command, { expiresIn });
}

const MAX_R2_DOWNLOAD_BYTES = 30 * 1024 * 1024;

/**
 * Downloads an object from R2 as a Buffer via signed URL. Returns null on test runs, missing credentials, 404, or size limit exceed.
 */
export async function downloadFromR2(key: string): Promise<Buffer | null> {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) {
    return null;
  }

  const cfg = getR2Config();
  if (!cfg.configured) {
    console.warn("[R2Client] downloadFromR2 skipped: R2 credentials not configured.");
    return null;
  }

  const normalizedKey = String(key || "").trim().replace(/^\/+/, "");
  if (!normalizedKey) return null;

  try {
    const signedUrl = await getR2SignedDownloadUrl(normalizedKey, 300);
    const res = await fetch(signedUrl);
    if (!res.ok) {
      if (res.status !== 404) {
        console.warn(`[R2Client] downloadFromR2 HTTP ${res.status} for key ${normalizedKey}`);
      }
      return null;
    }
    const contentLength = Number(res.headers.get("content-length") || 0);
    if (contentLength > MAX_R2_DOWNLOAD_BYTES) {
      console.warn(`[R2Client] downloadFromR2 skipped key ${normalizedKey}: exceeds ${MAX_R2_DOWNLOAD_BYTES} bytes`);
      return null;
    }
    const arrayBuf = await res.arrayBuffer();
    if (!arrayBuf || arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_R2_DOWNLOAD_BYTES) {
      return null;
    }
    return Buffer.from(arrayBuf);
  } catch (err) {
    console.warn(`[R2Client] downloadFromR2 failed for key ${normalizedKey}:`, err);
    return null;
  }
}

export async function uploadToR2(
  key: string,
  data: Buffer | Uint8Array | string,
  contentType: string = "application/octet-stream"
): Promise<void> {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) {
    return;
  }

  const cfg = getR2Config();
  if (!cfg.configured) {
    console.warn(`[R2Client] uploadToR2 skipped for key ${key}: R2 credentials not configured.`);
    return;
  }

  const body =
    typeof data === "string"
      ? Buffer.from(data)
      : data instanceof Buffer
      ? data
      : Buffer.from(data);

  const command = new PutObjectCommand({
    Bucket: cfg.bucketName,
    Key: key,
    Body: body,
    ContentType: contentType,
  });

  try {
    await getR2Client().send(command);
  } catch (err) {
    console.warn(`[R2Client] uploadToR2 failed for key ${key}:`, err);
  }
}

/**
 * Deletes an object from R2.
 */
export async function deleteFromR2(key: string): Promise<void> {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) {
    return;
  }

  const cfg = getR2Config();
  if (!cfg.configured) {
    console.warn(`[R2Client] deleteFromR2 skipped for key ${key}: R2 credentials not configured.`);
    return;
  }

  try {
    const command = new DeleteObjectCommand({
      Bucket: cfg.bucketName,
      Key: key,
    });

    await getR2Client().send(command);
  } catch (err) {
    console.warn(`[R2Client] deleteFromR2 failed for key ${key}:`, err);
  }
}
