import type { Message, SendMessageInput } from "../types/message";
import type { RichContent } from "../types/content";

export type ConnectionState =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected";

/**
 * Contract kênh realtime (giai đoạn 2 implement bằng WebSocket thật).
 * - sendMessage resolve với message đã được server lưu + cấp id/seq (ack).
 * - Retry PHẢI giữ nguyên clientMessageId; server chống trùng bằng trường này.
 * - editMessage/recallMessage: server kiểm tra quyền sở hữu (displayName khớp),
 *   giữ nguyên id/seq, chỉ đổi content/editedAt hoặc recalledAt.
 */
export interface SocketClient {
  connect(): void;
  disconnect(): void;
  joinRoom(roomId: string): void;
  leaveRoom(roomId: string): void;
  sendMessage(input: SendMessageInput): Promise<Message>;
  editMessage(
    messageId: string,
    displayName: string,
    content: RichContent
  ): Promise<Message>;
  recallMessage(messageId: string, displayName: string): Promise<Message>;
  onMessage(listener: (message: Message) => void): () => void;
  /** Message bị sửa/thu hồi (payload là bản mới nhất, giữ nguyên id/seq) */
  onMessageUpdate(listener: (message: Message) => void): () => void;
  onConnectionState(listener: (state: ConnectionState) => void): () => void;
}
