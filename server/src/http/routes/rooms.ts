import { Router } from "express";
import { z } from "zod";
import type { DbContext } from "../../db/mongo.js";
import { AppError } from "../../errors.js";
import { getHistoryAfter, getHistoryPage } from "../../messages/service.js";
import type { StorageDriver } from "../../storage/driver.js";

const querySchema = z.object({
  before: z.coerce.number().int().positive().optional(),
  after: z.coerce.number().int().nonnegative().optional(),
  limit: z.coerce.number().int().positive().optional(),
});

export function createRoomsRouter(
  db: DbContext,
  storage: StorageDriver
): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const docs = await db.rooms.find({}).sort({ createdAt: 1 }).toArray();
    const rooms = docs.map((r) => ({
      id: r._id,
      name: r.name,
      description: r.description,
      icon: r.icon,
      ...(r.themeId ? { themeId: r.themeId } : {}),
    }));
    res.json(rooms);
  });

  router.get("/:roomId/messages", async (req, res) => {
    const roomId = req.params.roomId;
    if (!roomId || roomId.length > 64) {
      throw new AppError("VALIDATION", "roomId không hợp lệ");
    }

    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError("VALIDATION", "Tham số truy vấn không hợp lệ");
    }

    const { before, after, limit } = parsed.data;
    if (before !== undefined && after !== undefined) {
      throw new AppError("VALIDATION", "Không thể dùng đồng thời before và after");
    }

    if (after !== undefined) {
      const result = await getHistoryAfter(
        roomId,
        after,
        limit ?? 200,
        db,
        storage
      );
      res.json(result);
      return;
    }

    const messages = await getHistoryPage(
      roomId,
      before,
      limit ?? 50,
      db,
      storage
    );
    res.json({ messages });
  });

  return router;
}
