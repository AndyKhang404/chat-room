import fs from "node:fs/promises";
import { Router } from "express";
import type { DbContext } from "../../db/mongo.js";
import { AppError } from "../../errors.js";
import type { StorageDriver } from "../../storage/driver.js";

export function createFilesRouter(
  db: DbContext,
  storage: StorageDriver
): Router {
  const router = Router();

  router.get("/{*key}", async (req, res) => {
    const key = req.path.replace(/^\/+/, "");
    if (!key) {
      throw new AppError("NOT_FOUND", "Không tìm thấy tệp");
    }

    const img = await db.images.findOne({ storageKey: key });
    if (!img) {
      throw new AppError("NOT_FOUND", "Không tìm thấy tệp");
    }

    if (storage.resolvePath) {
      let filePath: string;
      try {
        filePath = storage.resolvePath(key);
        await fs.access(filePath);
      } catch {
        throw new AppError("NOT_FOUND", "Không tìm thấy tệp");
      }

      res.setHeader("Content-Type", img.mimeType);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.sendFile(filePath);
      return;
    }

    if (storage.get) {
      const data = await storage.get(key);
      if (!data) {
        throw new AppError("NOT_FOUND", "Không tìm thấy tệp");
      }
      res.setHeader("Content-Type", img.mimeType);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.send(data);
      return;
    }

    throw new AppError("NOT_FOUND", "Không tìm thấy tệp");
  });

  return router;
}
