import type { Logger } from "pino";
import type { DbContext } from "../db/mongo.js";
import type { StorageDriver } from "../storage/driver.js";

/**
 * Atomically deletes unattached image records older than ttlHours,
 * then removes their binary files from storage.
 */
export async function cleanupExpiredImages(
  db: DbContext,
  storage: StorageDriver,
  ttlHours: number,
  logger?: Logger
): Promise<number> {
  const cutoff = new Date(Date.now() - ttlHours * 60 * 60 * 1000);
  let deleted = 0;

  while (true) {
    const expired = await db.images.findOneAndDelete({
      status: "unattached",
      createdAt: { $lt: cutoff },
    });
    if (!expired) break;
    await storage.delete(expired.storageKey).catch((err) => {
      logger?.warn({ err, storageKey: expired.storageKey }, "Failed to delete expired image file");
    });
    deleted += 1;
  }

  return deleted;
}

/** Schedules the unattached-image cleanup job to run hourly. */
export function startCleanupJob(
  db: DbContext,
  storage: StorageDriver,
  ttlHours: number,
  logger: Logger
): NodeJS.Timeout {
  const intervalMs = 60 * 60 * 1000;
  const timer = setInterval(() => {
    cleanupExpiredImages(db, storage, ttlHours, logger)
      .then((count) => {
        if (count > 0) {
          logger.info({ count }, "Cleaned up expired unattached images");
        }
      })
      .catch((err) => {
        logger.error({ err }, "Image cleanup job failed");
      });
  }, intervalMs);
  timer.unref();
  return timer;
}
