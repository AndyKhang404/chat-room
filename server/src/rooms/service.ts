import { z } from "zod";
import type { DbContext } from "../db/mongo.js";
import { AppError } from "../errors.js";

export const VALID_THEME_IDS = [
  "indigo",
  "violet",
  "pink",
  "ocean",
  "sunset",
  "lavender",
  "mint",
  "dark",
] as const;

const roomThemeSchema = z.object({
  roomId: z.string().trim().min(1).max(64),
  themeId: z.enum(VALID_THEME_IDS),
});

export interface RoomThemeResult {
  roomId: string;
  themeId: string;
}

/**
 * Validates and persists a room's chat theme in MongoDB.
 */
export async function setRoomTheme(
  rawInput: unknown,
  db: DbContext,
  checkRoomAccess?: (roomId: string) => boolean
): Promise<RoomThemeResult> {
  const parsed = roomThemeSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError("VALIDATION", "Chủ đề phòng chat không hợp lệ");
  }

  const { roomId, themeId } = parsed.data;
  if (checkRoomAccess && !checkRoomAccess(roomId)) {
    throw new AppError("VALIDATION", "Kết nối chưa tham gia phòng này");
  }

  const updated = await db.rooms.findOneAndUpdate(
    { _id: roomId },
    { $set: { themeId } },
    { returnDocument: "after" }
  );
  if (!updated) {
    throw new AppError("NOT_FOUND", "Phòng chat không tồn tại");
  }

  return { roomId: updated._id, themeId: updated.themeId ?? themeId };
}
