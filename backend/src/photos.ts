import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { config } from "./config.js";
import { prisma } from "./db.js";

export class ImageError extends Error {}

/** Decode, auto-rotate, strip metadata, cap size, and re-encode as JPEG. Rejects non-images. */
export async function normalizeImage(input: Buffer): Promise<Buffer> {
  try {
    return await sharp(input, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();
  } catch {
    throw new ImageError("File is not a valid image");
  }
}

export async function storePhoto(opts: {
  userId: string;
  recipeId?: string | null;
  data: Buffer;
  source: "upload" | "url" | "ai";
  sourceUrl?: string;
}) {
  const jpeg = await normalizeImage(opts.data);
  const filename = `${randomUUID()}.jpg`;
  await fs.mkdir(config.uploadDir, { recursive: true });
  await fs.writeFile(path.join(config.uploadDir, filename), jpeg);
  return prisma.photo.create({
    data: {
      userId: opts.userId,
      recipeId: opts.recipeId ?? null,
      filename,
      source: opts.source,
      sourceUrl: opts.sourceUrl,
    },
  });
}

export async function deletePhotoFile(filename: string) {
  await fs.rm(path.join(config.uploadDir, path.basename(filename)), { force: true });
}

export const photoUrl = (filename: string) => `/photos/${filename}`;
