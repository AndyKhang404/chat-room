import type { Server as HttpServer } from "node:http";
import type { Logger } from "pino";
import { Server as SocketIOServer } from "socket.io";
import { z } from "zod";
import type { DbContext } from "../db/mongo.js";
import type { FaultController } from "../dev/faults.js";
import { AppError, toErrorPayload } from "../errors.js";
import { editMessage, recallMessage, sendMessage } from "../messages/service.js";
import { setRoomTheme } from "../rooms/service.js";
import type { StorageDriver } from "../storage/driver.js";

const joinSchema = z.object({
  roomId: z.string().trim().min(1).max(64),
});

export interface AttachSocketDeps {
  httpServer: HttpServer;
  db: DbContext;
  storage: StorageDriver;
  faults?: FaultController;
  logger?: Logger;
}

function ackError(
  err: unknown,
  event: string,
  ack: ((res: unknown) => void) | undefined,
  logger?: Logger
) {
  const { status, body } = toErrorPayload(err);
  if (status >= 500) {
    logger?.error({ err, event }, "Socket handler failed");
  }
  ack?.({ ok: false, error: body.error });
}

/** Attaches Socket.IO server with room membership enforcement and transactional save-then-broadcast. */
export function attachSocketServer({
  httpServer,
  db,
  storage,
  faults,
  logger,
}: AttachSocketDeps): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    maxHttpBufferSize: 64 * 1024,
  });

  io.on("connection", (socket) => {
    const hasJoinedRoom = (roomId: string) => socket.rooms.has(roomId);

    socket.on("room:join", async (raw, ack?: (res: unknown) => void) => {
      try {
        const parsed = joinSchema.safeParse(raw);
        if (!parsed.success) {
          throw new AppError("VALIDATION", "roomId không hợp lệ");
        }
        const { roomId } = parsed.data;
        const room = await db.rooms.findOne({ _id: roomId });
        if (!room) {
          throw new AppError("NOT_FOUND", "Phòng chat không tồn tại");
        }

        // Enforce single-room membership per connection
        for (const joined of socket.rooms) {
          if (joined !== socket.id && joined !== roomId) {
            await socket.leave(joined);
          }
        }
        await socket.join(roomId);
        ack?.({ ok: true, ...(room.themeId ? { themeId: room.themeId } : {}) });
      } catch (err) {
        ackError(err, "room:join", ack, logger);
      }
    });

    socket.on("room:leave", async (raw) => {
      const parsed = joinSchema.safeParse(raw);
      if (parsed.success) {
        await socket.leave(parsed.data.roomId);
      }
    });

    socket.on("message:send", async (raw, ack?: (res: unknown) => void) => {
      try {
        const roomId =
          raw && typeof raw === "object"
            ? (raw as Record<string, unknown>).roomId
            : undefined;
        if (typeof roomId !== "string" || !hasJoinedRoom(roomId)) {
          throw new AppError("VALIDATION", "Kết nối chưa tham gia phòng này");
        }

        const { message, isDuplicate } = await sendMessage(
          raw,
          db,
          storage,
          faults
        );

        if (!isDuplicate) {
          socket.to(message.roomId).emit("message:new", message);
        }

        // Simulate lost ack for retry/idempotency testing when DEV_FAULTS=1
        if (faults?.shouldDropAck()) {
          return;
        }

        ack?.({ ok: true, message });
      } catch (err) {
        ackError(err, "message:send", ack, logger);
      }
    });

    socket.on("message:edit", async (raw, ack?: (res: unknown) => void) => {
      try {
        const message = await editMessage(
          raw,
          db,
          storage,
          faults,
          hasJoinedRoom
        );
        socket.to(message.roomId).emit("message:updated", message);
        ack?.({ ok: true, message });
      } catch (err) {
        ackError(err, "message:edit", ack, logger);
      }
    });

    socket.on("message:recall", async (raw, ack?: (res: unknown) => void) => {
      try {
        const message = await recallMessage(
          raw,
          db,
          storage,
          faults,
          hasJoinedRoom
        );
        socket.to(message.roomId).emit("message:updated", message);
        ack?.({ ok: true, message });
      } catch (err) {
        ackError(err, "message:recall", ack, logger);
      }
    });

    socket.on("room:theme", async (raw, ack?: (res: unknown) => void) => {
      try {
        const result = await setRoomTheme(raw, db, hasJoinedRoom);
        socket.to(result.roomId).emit("room:theme", result);
        ack?.({ ok: true, ...result });
      } catch (err) {
        ackError(err, "room:theme", ack, logger);
      }
    });
  });

  return io;
}

