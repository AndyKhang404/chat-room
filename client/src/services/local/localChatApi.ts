import type { ChatApi } from "../chatApi";
import type { Message } from "../../types/message";
import type { Room } from "../../types/room";
import { delay, load } from "./store";

const ROOMS: Room[] = [
  {
    id: "chung",
    name: "Chung",
    description: "Kênh chung cho mọi thành viên",
    icon: "hash",
  },
  {
    id: "web",
    name: "Web",
    description: "Thảo luận môn Phát triển Web",
    icon: "code",
  },
];

const PAGE_SIZE = 50;

export function loadMessages(): Message[] {
  return load<Message[]>("messages", []);
}

export const localChatApi: ChatApi = {
  async getRooms() {
    await delay(150);
    return ROOMS.map((r) => {
      try {
        const themeId = localStorage.getItem(`roomly:room-theme:${r.id}`);
        return themeId ? { ...r, themeId } : r;
      } catch {
        return r;
      }
    });
  },

  async getHistory(roomId, before) {
    await delay(250);
    const inRoom = loadMessages()
      .filter((m) => m.roomId === roomId)
      .sort((a, b) => a.seq - b.seq);
    const eligible =
      before === undefined ? inRoom : inRoom.filter((m) => m.seq < before);
    return eligible.slice(-PAGE_SIZE);
  },

  async getHistoryAfter(roomId, afterSeq) {
    await delay(200);
    return loadMessages()
      .filter((m) => m.roomId === roomId && m.seq > afterSeq)
      .sort((a, b) => a.seq - b.seq);
  },
};
