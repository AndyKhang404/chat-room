import type { Room } from "../types/room";
import type { Message } from "../types/message";

/**
 * Contract HTTP API cho dữ liệu lâu dài (giai đoạn 2 implement bằng server thật).
 */
export interface ChatApi {
  getRooms(): Promise<Room[]>;
  /** Lịch sử room: mặc định trang mới nhất; `before` = seq để tải trang cũ hơn */
  getHistory(roomId: string, before?: number): Promise<Message[]>;
  /** Phần bỏ lỡ sau reconnect: mọi message có seq > afterSeq */
  getHistoryAfter(roomId: string, afterSeq: number): Promise<Message[]>;
}
