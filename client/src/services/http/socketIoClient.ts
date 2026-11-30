import { io, type Socket } from "socket.io-client";
import type { RichContent } from "../../types/content";
import type { Message, SendMessageInput } from "../../types/message";
import type {
  ConnectionState,
  RoomThemePayload,
  SocketClient,
} from "../socketClient";

interface AckResponse {
  ok: boolean;
  message?: Message;
  roomId?: string;
  themeId?: string;
  error?: { code?: string; message?: string };
}

/** Socket.IO implementation of SocketClient with room rejoin before reporting connected. */
export function createSocketIoClient(): SocketClient {
  const socket: Socket = io({
    autoConnect: false,
    reconnection: true,
    reconnectionDelay: 800,
    reconnectionDelayMax: 5000,
  });

  let state: ConnectionState = "disconnected";
  let currentRoom: string | null = null;
  const messageListeners = new Set<(message: Message) => void>();
  const updateListeners = new Set<(message: Message) => void>();
  const roomThemeListeners = new Set<(payload: RoomThemePayload) => void>();
  const stateListeners = new Set<(state: ConnectionState) => void>();

  const setState = (next: ConnectionState) => {
    if (state === next) return;
    state = next;
    stateListeners.forEach((fn) => fn(state));
  };

  const joinOnServer = async (roomId: string): Promise<boolean> => {
    try {
      const ack = (await socket
        .timeout(5000)
        .emitWithAck("room:join", { roomId })) as AckResponse;
      if (ack?.ok && ack.themeId) {
        roomThemeListeners.forEach((fn) =>
          fn({ roomId, themeId: ack.themeId! })
        );
      }
      return Boolean(ack?.ok);
    } catch {
      return false;
    }
  };

  socket.on("connect", () => {
    const room = currentRoom;
    if (!room) {
      setState("connected");
      return;
    }
    // Wait for room:join ack before emitting "connected" so catch-up fetch runs after join
    void joinOnServer(room).then(() => {
      if (socket.connected) {
        setState("connected");
      }
    });
  });

  socket.io.on("reconnect_attempt", () => {
    setState("reconnecting");
  });

  socket.on("disconnect", () => {
    setState(socket.active ? "reconnecting" : "disconnected");
  });

  socket.on("connect_error", () => {
    setState(socket.active ? "reconnecting" : "disconnected");
  });

  socket.on("message:new", (message: Message) => {
    messageListeners.forEach((fn) => fn(message));
  });

  socket.on("message:updated", (message: Message) => {
    updateListeners.forEach((fn) => fn(message));
  });

  socket.on("room:theme", (payload: RoomThemePayload) => {
    roomThemeListeners.forEach((fn) => fn(payload));
  });

  return {
    connect() {
      if (socket.connected) {
        setState("connected");
        return;
      }
      setState("connecting");
      socket.connect();
    },

    disconnect() {
      socket.disconnect();
      setState("disconnected");
    },

    joinRoom(roomId) {
      currentRoom = roomId;
      if (socket.connected) {
        void joinOnServer(roomId);
      }
    },

    leaveRoom(roomId) {
      if (currentRoom === roomId) {
        currentRoom = null;
      }
      if (socket.connected) {
        socket.emit("room:leave", { roomId });
      }
    },

    async sendMessage(input: SendMessageInput): Promise<Message> {
      if (!socket.connected) {
        throw new Error("Mất kết nối tới máy chủ");
      }
      const res = (await socket
        .timeout(8000)
        .emitWithAck("message:send", {
          roomId: input.roomId,
          clientMessageId: input.clientMessageId,
          displayName: input.displayName,
          content: input.content,
          attachment: input.attachment ? { id: input.attachment.id } : undefined,
        })) as AckResponse;

      if (!res?.ok || !res.message) {
        throw new Error(res?.error?.message ?? "Gửi tin nhắn thất bại");
      }
      return res.message;
    },

    async editMessage(
      messageId: string,
      displayName: string,
      content: RichContent
    ): Promise<Message> {
      if (!socket.connected) {
        throw new Error("Mất kết nối tới máy chủ");
      }
      const res = (await socket
        .timeout(8000)
        .emitWithAck("message:edit", {
          messageId,
          displayName,
          content,
        })) as AckResponse;

      if (!res?.ok || !res.message) {
        throw new Error(res?.error?.message ?? "Chỉnh sửa tin nhắn thất bại");
      }
      return res.message;
    },

    async recallMessage(
      messageId: string,
      displayName: string
    ): Promise<Message> {
      if (!socket.connected) {
        throw new Error("Mất kết nối tới máy chủ");
      }
      const res = (await socket
        .timeout(8000)
        .emitWithAck("message:recall", {
          messageId,
          displayName,
        })) as AckResponse;

      if (!res?.ok || !res.message) {
        throw new Error(res?.error?.message ?? "Thu hồi tin nhắn thất bại");
      }
      return res.message;
    },

    async setRoomTheme(
      roomId: string,
      themeId: string
    ): Promise<RoomThemePayload> {
      if (!socket.connected) {
        throw new Error("Mất kết nối tới máy chủ");
      }
      const res = (await socket
        .timeout(5000)
        .emitWithAck("room:theme", { roomId, themeId })) as AckResponse;

      if (!res?.ok || !res.roomId || !res.themeId) {
        throw new Error(res?.error?.message ?? "Đổi chủ đề phòng thất bại");
      }
      return { roomId: res.roomId, themeId: res.themeId };
    },

    onMessage(listener) {
      messageListeners.add(listener);
      return () => {
        messageListeners.delete(listener);
      };
    },

    onMessageUpdate(listener) {
      updateListeners.add(listener);
      return () => {
        updateListeners.delete(listener);
      };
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
