import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import type { Logger } from "pino";
import type { DbContext } from "../db/mongo.js";
import type { FaultController } from "../dev/faults.js";
import { toErrorPayload } from "../errors.js";
import type { StorageDriver } from "../storage/driver.js";
import { createDevRouter } from "./routes/dev.js";
import { createFilesRouter } from "./routes/files.js";
import { createImagesRouter } from "./routes/images.js";
import { createRoomsRouter } from "./routes/rooms.js";

export interface CreateAppDeps {
  db: DbContext;
  storage: StorageDriver;
  faults?: FaultController;
  logger?: Logger;
}

/** Builds the Express 5 application with security headers, API routes, and error handler. */
export function createApp({ db, storage, faults, logger }: CreateAppDeps) {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "same-site" },
    })
  );
  app.use(express.json({ limit: "64kb" }));

  app.get("/api/health", async (_req, res) => {
    await db.db.command({ ping: 1 });
    res.json({ ok: true, db: "up" });
  });

  app.use("/api/rooms", createRoomsRouter(db, storage));
  app.use("/api/images", createImagesRouter(db, storage, faults));
  app.use("/files", createFilesRouter(db, storage));

  if (faults?.isEnabled()) {
    app.use("/api/dev/faults", createDevRouter(faults));
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const { status, body } = toErrorPayload(err);
    if (status >= 500) {
      logger?.error({ err }, "Unhandled HTTP error");
    }
    res.status(status).json(body);
  });

  return app;
}
