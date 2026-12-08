import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const R2_CONFIG = {
  endpoint:
    process.env.R2_ENDPOINT ||
    "https://fa65a33e99b08d8202d3afa0b305a1c4.r2.cloudflarestorage.com",
  accessKeyId:
    process.env.R2_ACCESS_KEY_ID || "3e4da7eb0cfc3cbf06c5fe73f7f13786",
  secretAccessKey:
    process.env.R2_SECRET_ACCESS_KEY ||
    "a40e5c8c274e67bf19c3ec3b1a75927588322c29e298003b5abd7ddcdafc8be2",
  bucketName: process.env.R2_BUCKET_NAME || "custom-crm-pro",
};

export const r2Client = new S3Client({
  region: "auto",
  endpoint: R2_CONFIG.endpoint,
  credentials: {
    accessKeyId: R2_CONFIG.accessKeyId,
    secretAccessKey: R2_CONFIG.secretAccessKey,
  },
  forcePathStyle: true,
});

/**
 * Generates a presigned PUT URL for uploading a file directly to R2.
 */
export async function getR2SignedUploadUrl(
  key: string,
  contentType: string = "application/octet-stream",
  expiresIn: number = 3600
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: R2_CONFIG.bucketName,
    Key: key,
    ContentType: contentType,
  });

  return await getSignedUrl(r2Client, command, { expiresIn });
}

/**
 * Generates a presigned GET URL for downloading a file directly from R2.
 */
export async function getR2SignedDownloadUrl(
  key: string,
  expiresIn: number = 3600
): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: R2_CONFIG.bucketName,
    Key: key,
  });

  return await getSignedUrl(r2Client, command, { expiresIn });
}

const MAX_R2_DOWNLOAD_BYTES = 30 * 1024 * 1024;

/**
 * Downloads an object from R2 as a Buffer via signed URL. Returns null on test runs, 404, or size limit exceed.
 */
export async function downloadFromR2(key: string): Promise<Buffer | null> {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) {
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

  const body =
    typeof data === "string"
      ? Buffer.from(data)
      : data instanceof Buffer
      ? data
      : Buffer.from(data);

  const command = new PutObjectCommand({
    Bucket: R2_CONFIG.bucketName,
    Key: key,
    Body: body,
    ContentType: contentType,
  });

  try {
    await r2Client.send(command);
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

  try {
    const command = new DeleteObjectCommand({
      Bucket: R2_CONFIG.bucketName,
      Key: key,
    });

    await r2Client.send(command);
  } catch (err) {
    console.warn(`[R2Client] deleteFromR2 failed for key ${key}:`, err);
  }
}
