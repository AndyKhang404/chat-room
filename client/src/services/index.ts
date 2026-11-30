import type { ChatApi } from "./chatApi";
import type { SocketClient } from "./socketClient";
import type { UploadApi } from "./uploadApi";
import type { Attachment, Message } from "../types/message";
import { localChatApi } from "./local/localChatApi";
import { createLocalSocket } from "./local/localSocket";
import { localUploadApi } from "./local/localUploadApi";
import { httpChatApi } from "./http/httpChatApi";
import { createSocketIoClient } from "./http/socketIoClient";
import { httpUploadApi } from "./http/httpUploadApi";

export const IS_LOCAL_BACKEND = import.meta.env.VITE_BACKEND === "local";

/**
 * Điểm ghép duy nhất giữa UI và backend.
 * Mặc định dùng HTTP/Socket.IO server thật; đặt VITE_BACKEND=local để dùng stub local.
 */
export const chatApi: ChatApi = IS_LOCAL_BACKEND ? localChatApi : httpChatApi;
export const socketClient: SocketClient = IS_LOCAL_BACKEND
  ? createLocalSocket()
  : createSocketIoClient();
export const uploadApi: UploadApi = IS_LOCAL_BACKEND
  ? localUploadApi
  : httpUploadApi;

/** Thông tin đầy đủ để hiển thị file đính kèm của một message. */
export interface ResolvedAttachment extends Attachment {
  url: string;
  isImage: boolean;
}

/** Resolve URL hiển thị của attachment (server trả sẵn, hoặc tra kho local). */
export function resolveAttachment(
  message: Message
): ResolvedAttachment | undefined {
  if (message.attachment) {
    const url = message.attachment.url ?? uploadApi.getFileUrl(message.attachment.id);
    if (!url) return undefined;
    return {
      ...message.attachment,
      url,
      isImage: message.attachment.mimeType.startsWith("image/"),
    };
  }
  // Tương thích ngược với message stub cũ (chỉ có imageId/imageUrl)
  const legacyUrl = message.imageUrl ?? (message.imageId ? uploadApi.getFileUrl(message.imageId) : undefined);
  if (!legacyUrl) return undefined;
  return {
    id: message.imageId ?? "legacy",
    name: "anh-dinh-kem",
    size: 0,
    mimeType: "image/*",
    url: legacyUrl,
    isImage: true,
  };
}
