import type { Collection } from "mongodb";
import type { RoomDoc } from "./types.js";

const DEFAULT_ROOMS: Omit<RoomDoc, "lastSeq" | "createdAt">[] = [
  {
    _id: "chung",
    name: "Chung",
    description: "Kênh chung cho mọi thành viên",
    icon: "hash",
  },
  {
    _id: "web",
    name: "Web",
    description: "Thảo luận môn Phát triển Web",
    icon: "code",
  },
];

/** Idempotently seeds the default chat rooms on startup. */
export async function seedRooms(rooms: Collection<RoomDoc>): Promise<void> {
  const now = new Date();
  for (const room of DEFAULT_ROOMS) {
    await rooms.updateOne(
      { _id: room._id },
      {
        $setOnInsert: {
          name: room.name,
          description: room.description,
          icon: room.icon,
          lastSeq: 0,
          createdAt: now,
        },
      },
      { upsert: true }
    );
  }
}
