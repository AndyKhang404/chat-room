import type { Message, SendMessageInput } from "../types/message";

export type ConnectionState =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected";

/**
 * Contract kênh realtime (giai đoạn 2 implement bằng WebSocket thật).
 * - sendMessage resolve với message đã được server lưu + cấp id/seq (ack).
 * - Retry PHẢI giữ nguyên clientMessageId; server chống trùng bằng trường này.
 */
export interface SocketClient {
  connect(): void;
  disconnect(): void;
  joinRoom(roomId: string): void;
  leaveRoom(roomId: string): void;
  sendMessage(input: SendMessageInput): Promise<Message>;
  onMessage(listener: (message: Message) => void): () => void;
  onConnectionState(listener: (state: ConnectionState) => void): () => void;
}
