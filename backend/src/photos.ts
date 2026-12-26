import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { prisma } from "./db.js";
import { deleteObject, objectUrl, saveObject } from "./storage.js";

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
  await saveObject(filename, jpeg);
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
  await deleteObject(filename);
}

export const photoUrl = (filename: string) => objectUrl(filename);
