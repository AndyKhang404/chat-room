import type { ChatApi } from "../chatApi";
import type { Message } from "../../types/message";
import type { Room } from "../../types/room";

interface ApiErrorBody {
  error?: { code?: string; message?: string };
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    let message = `Lỗi HTTP ${res.status}`;
    try {
      const body = (await res.json()) as ApiErrorBody;
      if (body.error?.message) message = body.error.message;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export const httpChatApi: ChatApi = {
  getRooms(): Promise<Room[]> {
    return fetchJson<Room[]>("/api/rooms");
  },

  async getHistory(roomId: string, before?: number): Promise<Message[]> {
    const params = new URLSearchParams({ limit: "50" });
    if (before !== undefined) params.set("before", String(before));
    const data = await fetchJson<{ messages: Message[] }>(
      `/api/rooms/${encodeURIComponent(roomId)}/messages?${params.toString()}`
    );
    return data.messages;
  },

  async getHistoryAfter(roomId: string, afterSeq: number): Promise<Message[]> {
    const all: Message[] = [];
    let cursor = afterSeq;
    let hasMore = true;

    while (hasMore) {
      const params = new URLSearchParams({
        after: String(cursor),
        limit: "200",
      });
      const data = await fetchJson<{ messages: Message[]; hasMore: boolean }>(
        `/api/rooms/${encodeURIComponent(roomId)}/messages?${params.toString()}`
      );
      all.push(...data.messages);
      hasMore = data.hasMore && data.messages.length > 0;
      if (data.messages.length > 0) {
        cursor = data.messages[data.messages.length - 1]!.seq;
      }
    }

    return all;
  },
};
