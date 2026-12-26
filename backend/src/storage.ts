// Photo storage backend. Uses local disk when S3_BUCKET is unset (local dev),
// or an S3-compatible bucket (e.g. Cloudflare R2) in production.
import fs from "node:fs/promises";
import path from "node:path";
import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { config } from "./config.js";

const useS3 = Boolean(config.s3Bucket);

const s3 = useS3
  ? new S3Client({
      region: config.s3Region,
      endpoint: config.s3Endpoint,
      credentials: { accessKeyId: config.s3AccessKeyId, secretAccessKey: config.s3SecretAccessKey },
    })
  : null;

/** Save a JPEG buffer under the given filename (e.g. "<uuid>.jpg"). */
export async function saveObject(filename: string, data: Buffer): Promise<void> {
  if (s3) {
    await s3.send(new PutObjectCommand({
      Bucket: config.s3Bucket,
      Key: filename,
      Body: data,
      ContentType: "image/jpeg",
      CacheControl: "public, max-age=2592000, immutable",
    }));
    return;
  }
  await fs.mkdir(config.uploadDir, { recursive: true });
  await fs.writeFile(path.join(config.uploadDir, filename), data);
}

/** Delete a stored object. Never throws if it's already missing. */
export async function deleteObject(filename: string): Promise<void> {
  if (s3) {
    await s3.send(new DeleteObjectCommand({ Bucket: config.s3Bucket, Key: filename })).catch(() => {});
    return;
  }
  await fs.rm(path.join(config.uploadDir, path.basename(filename)), { force: true });
}

/** Public URL the client can load the image from directly. */
export function objectUrl(filename: string): string {
  if (useS3) {
    return `${config.s3PublicUrl.replace(/\/$/, "")}/${filename}`;
  }
  return `/photos/${filename}`;
}

export const storageUsesS3 = useS3;
