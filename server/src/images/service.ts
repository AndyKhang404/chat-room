import { randomBytes } from "node:crypto";
import path from "node:path";
import type { DbContext } from "../db/mongo.js";
import type { StorageDriver } from "../storage/driver.js";
import type { FaultController } from "../dev/faults.js";
import { validateAndNormalizeImage } from "./validate.js";

export interface UploadedImageResult {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  width: number;
  height: number;
  url: string;
}

function sanitizeFilename(raw: string): string {
  const base = path.basename(raw || "image");
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001F\u007F/\\]/g, "_").trim();
  return (cleaned || "image").slice(0, 120);
}

/** Validates image bytes, writes to storage, and inserts unattached metadata in MongoDB. */
export async function uploadImage(
  file: { buffer: Buffer; originalname: string },
  db: DbContext,
  storage: StorageDriver,
  faults?: FaultController
): Promise<UploadedImageResult> {
  faults?.maybeFailUpload();

  const validated = await validateAndNormalizeImage(file.buffer);
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");

  const id = `img_${randomBytes(16).toString("base64url")}`;
  const storageKey = `images/${yyyy}/${mm}/${id}.${validated.ext}`;
  const originalName = sanitizeFilename(file.originalname);

  await storage.put(storageKey, validated.buffer, validated.mimeType);

  try {
    await db.images.insertOne({
      _id: id,
      storageKey,
      mimeType: validated.mimeType,
      size: validated.size,
      width: validated.width,
      height: validated.height,
      originalName,
      status: "unattached",
      createdAt: now,
    });
  } catch (err) {
    await storage.delete(storageKey).catch(() => undefined);
    throw err;
  }

  return {
    id,
    name: originalName,
    size: validated.size,
    mimeType: validated.mimeType,
    width: validated.width,
    height: validated.height,
    url: storage.publicUrl(storageKey),
  };
}
