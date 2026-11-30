import type { ConnectionState, RoomThemePayload, SocketClient } from "../socketClient";
import type { Message } from "../../types/message";
import { delay, load, save } from "./store";
import { getDevFlags, subscribeDevFlags } from "./devFlags";
import { localUploadApi } from "./localUploadApi";

/**
 * Stub mô phỏng WebSocket server ở local (chỉ cho giai đoạn 1):
 * - realtime giữa các tab qua BroadcastChannel
 * - lưu trữ bền qua localStorage
 * - ack trả message đã "server cấp id/seq", chống trùng bằng clientMessageId
 * Giai đoạn 2 sẽ thay bằng WebSocket client thật, giữ nguyên interface.
 */
export function createLocalSocket(): SocketClient {
  let state: ConnectionState = "disconnected";
  let currentRoom: string | null = null;
  let everConnected = false;

  const messageListeners = new Set<(m: Message) => void>();
  const updateListeners = new Set<(m: Message) => void>();
  const roomThemeListeners = new Set<(payload: RoomThemePayload) => void>();
  const stateListeners = new Set<(s: ConnectionState) => void>();

  const channel = new BroadcastChannel("roomly-bus");
  channel.onmessage = (event) => {
    const data = event.data as {
      type?: string;
      message?: Message;
      roomId?: string;
      themeId?: string;
    };
    if (getDevFlags().offline) return; // đang "mất mạng" thì không nhận
    if (data?.type === "room:theme" && data.roomId && data.themeId) {
      if (data.roomId !== currentRoom) return;
      roomThemeListeners.forEach((l) =>
        l({ roomId: data.roomId!, themeId: data.themeId! })
      );
      return;
    }
    if (!data?.message) return;
    if (data.message.roomId !== currentRoom) return; // chỉ nhận đúng room đã join
    if (data.type === "message:new") {
      messageListeners.forEach((l) => l(data.message as Message));
    } else if (data.type === "message:updated") {
      updateListeners.forEach((l) => l(data.message as Message));
    }
  };

  function setState(next: ConnectionState) {
    state = next;
    stateListeners.forEach((l) => l(next));
  }

  function latency(): number {
    return getDevFlags().slow ? 1200 + Math.random() * 800 : 250 + Math.random() * 350;
  }

  function reconnect() {
    setState("reconnecting");
    void delay(latency() + 400).then(() => {
      if (getDevFlags().offline) return;
      everConnected = true;
      setState("connected");
    });
  }

  subscribeDevFlags((flags) => {
    if (flags.offline && state !== "disconnected") {
      setState("disconnected");
    } else if (!flags.offline && state === "disconnected" && everConnected) {
      reconnect();
    }
  });

  return {
    connect() {
      if (state === "connected" || state === "connecting") return;
      setState("connecting");
      void delay(latency()).then(() => {
        if (getDevFlags().offline) {
          setState("disconnected");
          return;
        }
        everConnected = true;
        setState("connected");
      });
    },

    disconnect() {
      setState("disconnected");
    },

    joinRoom(roomId) {
      currentRoom = roomId;
    },

    leaveRoom() {
      currentRoom = null;
    },

    async sendMessage(input) {
      await delay(latency());
      const flags = getDevFlags();
      if (flags.offline || flags.failSend) {
        throw new Error("Gửi tin nhắn thất bại");
      }
      // "Server" chống trùng: retry cùng clientMessageId → trả lại bản ghi cũ
      const messages = load<Message[]>("messages", []);
      const existing = messages.find(
        (m) => m.clientMessageId === input.clientMessageId
      );
      if (existing) return existing;

      const seq = load<number>("seq", 0) + 1;
      const message: Message = {
        id: `m_${seq}_${Math.random().toString(36).slice(2, 8)}`,
        seq,
        roomId: input.roomId,
        clientMessageId: input.clientMessageId,
        displayName: input.displayName,
        content: input.content,
        attachment: input.attachment
          ? {
              ...input.attachment,
              url: localUploadApi.getFileUrl(input.attachment.id),
            }
          : undefined,
        createdAt: Date.now(),
      };
      messages.push(message);
      if (!save("messages", messages)) {
        throw new Error("Bộ nhớ local đã đầy (giới hạn của bản demo local)");
      }
      save("seq", seq);
      // Phát tới các tab khác đang ở cùng room
      channel.postMessage({ type: "message:new", message });
      return message;
    },

    onMessage(listener) {
      messageListeners.add(listener);
      return () => {
        messageListeners.delete(listener);
      };
    },

    async editMessage(messageId, displayName, content) {
      await delay(latency());
      const flags = getDevFlags();
      if (flags.offline || flags.failSend) {
        throw new Error("Chỉnh sửa tin nhắn thất bại");
      }
      const messages = load<Message[]>("messages", []);
      const index = messages.findIndex((m) => m.id === messageId);
      if (index === -1) throw new Error("Tin nhắn không tồn tại");
      if (messages[index].displayName !== displayName) {
        throw new Error("Chỉ được sửa tin nhắn của chính mình");
      }
      if (messages[index].recalledAt) {
        throw new Error("Tin nhắn đã được thu hồi");
      }
      messages[index] = { ...messages[index], content, editedAt: Date.now() };
      if (!save("messages", messages)) {
        throw new Error("Bộ nhớ local đã đầy (giới hạn của bản demo local)");
      }
      channel.postMessage({ type: "message:updated", message: messages[index] });
      updateListeners.forEach((l) => l(messages[index]));
      return messages[index];
    },

    async recallMessage(messageId, displayName) {
      await delay(latency());
      const flags = getDevFlags();
      if (flags.offline || flags.failSend) {
        throw new Error("Thu hồi tin nhắn thất bại");
      }
      const messages = load<Message[]>("messages", []);
      const index = messages.findIndex((m) => m.id === messageId);
      if (index === -1) throw new Error("Tin nhắn không tồn tại");
      if (messages[index].displayName !== displayName) {
        throw new Error("Chỉ được thu hồi tin nhắn của chính mình");
      }
      messages[index] = { ...messages[index], recalledAt: Date.now() };
      if (!save("messages", messages)) {
        throw new Error("Bộ nhớ local đã đầy (giới hạn của bản demo local)");
      }
      channel.postMessage({ type: "message:updated", message: messages[index] });
      updateListeners.forEach((l) => l(messages[index]));
      return messages[index];
    },

    onMessageUpdate(listener) {
      updateListeners.add(listener);
      return () => {
        updateListeners.delete(listener);
      };
    },

    async setRoomTheme(roomId, themeId) {
      await delay(latency());
      const flags = getDevFlags();
      if (flags.offline || flags.failSend) {
        throw new Error("Đổi chủ đề phòng thất bại");
      }
      try {
        localStorage.setItem(`roomly:room-theme:${roomId}`, themeId);
      } catch {
        // bộ nhớ đầy vẫn phát trong phiên
      }
      const payload = { roomId, themeId };
      channel.postMessage({ type: "room:theme", ...payload });
      roomThemeListeners.forEach((l) => l(payload));
      return payload;
    },

    onRoomTheme(listener) {
      roomThemeListeners.add(listener);
      return () => {
        roomThemeListeners.delete(listener);
      };
    },

    onConnectionState(listener) {
      stateListeners.add(listener);
      listener(state);
      return () => {
        stateListeners.delete(listener);
      };
    },
  };
}
