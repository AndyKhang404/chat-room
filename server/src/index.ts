import http from "node:http";
import pino from "pino";
import { loadConfig } from "./config.js";
import { connectDb } from "./db/mongo.js";
import { ensureSchema } from "./db/schema.js";
import { seedRooms } from "./db/seed.js";
import { FaultController } from "./dev/faults.js";
import { createApp } from "./http/app.js";
import { startCleanupJob } from "./jobs/cleanupImages.js";
import { attachSocketServer } from "./realtime/socket.js";
import type { StorageDriver } from "./storage/driver.js";
import { LocalStorageDriver } from "./storage/local.js";
import { S3StorageDriver } from "./storage/s3.js";

async function main() {
  const logger = pino({
    level: process.env.LOG_LEVEL ?? "info",
  });

  const config = loadConfig();
  const db = await connectDb(config.mongoUri, config.mongoDb);
  await ensureSchema(db.db);
  await seedRooms(db.rooms);

  const storage: StorageDriver =
    config.storageDriver === "s3" && config.s3
      ? new S3StorageDriver(config.s3)
      : new LocalStorageDriver(config.uploadDir);
  await storage.ensureBucket?.();
  const faults = new FaultController(config.devFaults);

  const app = createApp({ db, storage, faults, logger });
  const httpServer = http.createServer(app);
  const io = attachSocketServer({ httpServer, db, storage, faults, logger });

  const cleanupTimer = startCleanupJob(
    db,
    storage,
    config.imageTtlHours,
    logger
  );

  await new Promise<void>((resolve) => {
    httpServer.listen(config.port, () => resolve());
  });

  logger.info(
    { port: config.port, db: config.mongoDb, devFaults: config.devFaults },
    "Roomly server listening"
  );

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down");
    clearInterval(cleanupTimer);
    await io.close();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await db.client.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
