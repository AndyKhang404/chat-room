import { io, type Socket } from "socket.io-client";
import type { Message, SendMessageInput } from "../../types/message";
import type { ConnectionState, SocketClient } from "../socketClient";

interface AckResponse {
  ok: boolean;
  message?: Message;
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

    onMessage(listener) {
      messageListeners.add(listener);
      return () => {
        messageListeners.delete(listener);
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
