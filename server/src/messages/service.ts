import { MongoServerError, ObjectId } from "mongodb";
import { z } from "zod";
import { sanitizeContent } from "../content/sanitize.js";
import type { DbContext } from "../db/mongo.js";
import type { ImageDoc, MessageDoc } from "../db/types.js";
import type { FaultController } from "../dev/faults.js";
import { AppError } from "../errors.js";
import type { StorageDriver } from "../storage/driver.js";
import { toMessageDto, type MessageDto } from "./dto.js";

const sendInputSchema = z.object({
  roomId: z.string().trim().min(1).max(64),
  clientMessageId: z.string().trim().min(1).max(128),
  displayName: z.string().trim().min(1, "Tên hiển thị không được trống").max(40),
  content: z.unknown(),
  attachment: z
    .object({
      id: z.string().trim().min(1).max(128),
    })
    .optional(),
});

const editInputSchema = z.object({
  messageId: z.string().trim().min(1).max(64),
  displayName: z.string().trim().min(1, "Tên hiển thị không được trống").max(40),
  content: z.unknown(),
});

const recallInputSchema = z.object({
  messageId: z.string().trim().min(1).max(64),
  displayName: z.string().trim().min(1, "Tên hiển thị không được trống").max(40),
});

export interface SendMessageResult {
  message: MessageDto;
  isDuplicate: boolean;
}

async function hydrateMessages(
  docs: MessageDoc[],
  db: DbContext,
  storage: StorageDriver
): Promise<MessageDto[]> {
  const imageIds = [
    ...new Set(
      docs
        .filter((d) => !d.recalledAt)
        .map((d) => d.imageId)
        .filter((id): id is string => Boolean(id))
    ),
  ];
  const imageMap = new Map<string, ImageDoc>();
  if (imageIds.length > 0) {
    const imgs = await db.images.find({ _id: { $in: imageIds } }).toArray();
    for (const img of imgs) {
      imageMap.set(img._id, img);
    }
  }
  return docs.map((d) =>
    toMessageDto(
      d,
      !d.recalledAt && d.imageId ? imageMap.get(d.imageId) : undefined,
      storage
    )
  );
}

/**
 * Validates, sanitizes, and persists a message in a MongoDB transaction.
 * Enforces idempotency via unique clientMessageId: retries return the existing message.
 */
export async function sendMessage(
  rawInput: unknown,
  db: DbContext,
  storage: StorageDriver,
  faults?: FaultController
): Promise<SendMessageResult> {
  const parsed = sendInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError("VALIDATION", "Dữ liệu tin nhắn không hợp lệ");
  }

  const { roomId, clientMessageId, displayName, attachment } = parsed.data;
  const imageId = attachment?.id;
  const { content } = sanitizeContent(parsed.data.content, Boolean(imageId));

  // Fast-path idempotency check
  const existing = await db.messages.findOne({ clientMessageId });
  if (existing) {
    const img = existing.imageId
      ? (await db.images.findOne({ _id: existing.imageId })) ?? undefined
      : undefined;
    return {
      message: toMessageDto(existing, img, storage),
      isDuplicate: true,
    };
  }

  const session = db.client.startSession();
  let createdDoc: MessageDoc | undefined;
  let attachedImage: ImageDoc | undefined;

  try {
    await session.withTransaction(async () => {
      faults?.maybeFailWrite();

      const room = await db.rooms.findOneAndUpdate(
        { _id: roomId },
        { $inc: { lastSeq: 1 } },
        { session, returnDocument: "after" }
      );
      if (!room) {
        throw new AppError("NOT_FOUND", "Phòng chat không tồn tại");
      }

      const _id = new ObjectId();
      const now = new Date();

      if (imageId) {
        const img = await db.images.findOneAndUpdate(
          { _id: imageId, status: "unattached" },
          {
            $set: {
              status: "attached",
              messageId: _id,
              attachedAt: now,
            },
          },
          { session, returnDocument: "after" }
        );
        if (!img) {
          throw new AppError(
            "IMAGE_INVALID",
            "Ảnh không hợp lệ hoặc đã được sử dụng"
          );
        }
        attachedImage = img;
      }

      const doc: MessageDoc = {
        _id,
        roomId,
        seq: room.lastSeq,
        clientMessageId,
        displayName,
        content,
        ...(imageId ? { imageId } : {}),
        createdAt: now,
      };
      await db.messages.insertOne(doc, { session });
      createdDoc = doc;
    });
  } catch (err) {
    // Handle concurrent duplicate-key race on clientMessageId
    if (err instanceof MongoServerError && err.code === 11000) {
      const winner = await db.messages.findOne({ clientMessageId });
      if (winner) {
        const img = winner.imageId
          ? (await db.images.findOne({ _id: winner.imageId })) ?? undefined
          : undefined;
        return {
          message: toMessageDto(winner, img, storage),
          isDuplicate: true,
        };
      }
    }
    throw err;
  } finally {
    await session.endSession();
  }

  if (!createdDoc) {
    throw new AppError("INTERNAL", "Không thể lưu tin nhắn");
  }

  return {
    message: toMessageDto(createdDoc, attachedImage, storage),
    isDuplicate: false,
  };
}

/** Fetches a page of messages in ascending seq order (newest page if `before` is omitted). */
export async function getHistoryPage(
  roomId: string,
  before: number | undefined,
  limit: number,
  db: DbContext,
  storage: StorageDriver
): Promise<MessageDto[]> {
  const room = await db.rooms.findOne({ _id: roomId });
  if (!room) {
    throw new AppError("NOT_FOUND", "Phòng chat không tồn tại");
  }

  const clamped = Math.min(Math.max(1, limit), 100);
  const filter =
    before !== undefined ? { roomId, seq: { $lt: before } } : { roomId };
  const docs = await db.messages
    .find(filter)
    .sort({ seq: -1 })
    .limit(clamped)
    .toArray();

  docs.reverse();
  return hydrateMessages(docs, db, storage);
}

/** Fetches missed messages with seq > afterSeq in ascending order. */
export async function getHistoryAfter(
  roomId: string,
  afterSeq: number,
  limit: number,
  db: DbContext,
  storage: StorageDriver
): Promise<{ messages: MessageDto[]; hasMore: boolean }> {
  const room = await db.rooms.findOne({ _id: roomId });
  if (!room) {
    throw new AppError("NOT_FOUND", "Phòng chat không tồn tại");
  }

  const clamped = Math.min(Math.max(1, limit), 200);
  const docs = await db.messages
    .find({ roomId, seq: { $gt: afterSeq } })
    .sort({ seq: 1 })
    .limit(clamped + 1)
    .toArray();

  const hasMore = docs.length > clamped;
  const page = hasMore ? docs.slice(0, clamped) : docs;
  return {
    messages: await hydrateMessages(page, db, storage),
    hasMore,
  };
}

/**
 * Edits the rich-text content of an existing non-recalled message owned by displayName.
 */
export async function editMessage(
  rawInput: unknown,
  db: DbContext,
  storage: StorageDriver,
  faults?: FaultController,
  checkRoomAccess?: (roomId: string) => boolean
): Promise<MessageDto> {
  const parsed = editInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError("VALIDATION", "Dữ liệu chỉnh sửa không hợp lệ");
  }

  const { messageId, displayName } = parsed.data;
  if (!ObjectId.isValid(messageId)) {
    throw new AppError("NOT_FOUND", "Tin nhắn không tồn tại");
  }
  const _id = new ObjectId(messageId);

  const existing = await db.messages.findOne({ _id });
  if (!existing) {
    throw new AppError("NOT_FOUND", "Tin nhắn không tồn tại");
  }
  if (checkRoomAccess && !checkRoomAccess(existing.roomId)) {
    throw new AppError("VALIDATION", "Kết nối chưa tham gia phòng này");
  }
  if (existing.displayName !== displayName) {
    throw new AppError("VALIDATION", "Chỉ được sửa tin nhắn của chính mình");
  }
  if (existing.recalledAt) {
    throw new AppError("VALIDATION", "Tin nhắn đã được thu hồi");
  }

  const { content } = sanitizeContent(parsed.data.content, false);
  faults?.maybeFailWrite();

  const updated = await db.messages.findOneAndUpdate(
    { _id, displayName, recalledAt: { $exists: false } },
    { $set: { content, editedAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!updated) {
    throw new AppError("VALIDATION", "Tin nhắn đã được thu hồi");
  }

  const img = updated.imageId
    ? (await db.images.findOne({ _id: updated.imageId })) ?? undefined
    : undefined;
  return toMessageDto(updated, img, storage);
}

/**
 * Recalls a message owned by displayName, redacting its content and removing any attached image.
 */
export async function recallMessage(
  rawInput: unknown,
  db: DbContext,
  storage: StorageDriver,
  faults?: FaultController,
  checkRoomAccess?: (roomId: string) => boolean
): Promise<MessageDto> {
  const parsed = recallInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError("VALIDATION", "Dữ liệu thu hồi không hợp lệ");
  }

  const { messageId, displayName } = parsed.data;
  if (!ObjectId.isValid(messageId)) {
    throw new AppError("NOT_FOUND", "Tin nhắn không tồn tại");
  }
  const _id = new ObjectId(messageId);

  const existing = await db.messages.findOne({ _id });
  if (!existing) {
    throw new AppError("NOT_FOUND", "Tin nhắn không tồn tại");
  }
  if (checkRoomAccess && !checkRoomAccess(existing.roomId)) {
    throw new AppError("VALIDATION", "Kết nối chưa tham gia phòng này");
  }
  if (existing.displayName !== displayName) {
    throw new AppError("VALIDATION", "Chỉ được thu hồi tin nhắn của chính mình");
  }
  if (existing.recalledAt) {
    return toMessageDto(existing, undefined, storage);
  }

  faults?.maybeFailWrite();

  const now = new Date();
  const updated = await db.messages.findOneAndUpdate(
    { _id, displayName, recalledAt: { $exists: false } },
    {
      $set: {
        recalledAt: now,
        content: {
          format: "tiptap-json",
          version: 1,
          doc: { type: "doc", content: [] },
        },
      },
      $unset: { imageId: "" },
    },
    { returnDocument: "after" }
  );

  if (existing.imageId) {
    const removedImg = await db.images.findOneAndDelete({
      _id: existing.imageId,
    });
    if (removedImg) {
      await storage.delete(removedImg.storageKey).catch(() => undefined);
    }
  }

  return toMessageDto(
    updated ?? { ...existing, recalledAt: now },
    undefined,
    storage
  );
}

