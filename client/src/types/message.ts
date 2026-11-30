import type { RichContent } from "./content";

export type MessageStatus = "sending" | "sent" | "failed";

/** File đính kèm kèm metadata (ảnh là trường hợp riêng: mimeType image/*) */
export interface Attachment {
  /** id do server cấp sau upload (stub local cũng mô phỏng) */
  id: string;
  name: string;
  size: number;
  mimeType: string;
  width?: number;
  height?: number;
  /** URL do server tạo khi trả message (stub: resolve từ kho local) */
  url?: string;
}

/** Phần client được phép gửi lên kèm message (server validate lại id) */
export type AttachmentRef = Omit<Attachment, "url">;

export interface Message {
  /** id do server cấp (stub local cũng mô phỏng điều này) */
  id: string;
  /** thứ tự do server cấp — dùng để sắp xếp, không dùng giờ client */
  seq: number;
  roomId: string;
  /** client sinh, unique — chống trùng khi retry */
  clientMessageId: string;
  displayName: string;
  content: RichContent;
  /** tối đa 1 file đính kèm / message */
  attachment?: Attachment;
  /** @deprecated dữ liệu stub cũ — chỉ còn để đọc message đã lưu trước đây */
  imageId?: string;
  /** @deprecated như trên */
  imageUrl?: string;
  /** giờ server */
  createdAt: number;
  /** giờ server khi bị sửa gần nhất (chỉ sửa text) */
  editedAt?: number;
  /** giờ server khi bị thu hồi — UI hiển thị tombstone, ẩn content + attachment */
  recalledAt?: number;
}

export interface LocalMessage extends Message {
  status: MessageStatus;
}

/** Các trường client được phép gửi lên (server tự đặt phần còn lại) */
export interface SendMessageInput {
  roomId: string;
  clientMessageId: string;
  displayName: string;
  content: RichContent;
  attachment?: AttachmentRef;
}
