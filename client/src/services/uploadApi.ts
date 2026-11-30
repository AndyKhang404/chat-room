import type { AttachmentRef } from "../types/message";

export interface UploadedFile extends AttachmentRef {
  url: string;
}

/**
 * Contract upload file qua HTTP (giai đoạn 2: POST multipart tới server).
 * Server kiểm tra nội dung file, sinh id khó đoán, trả URL từ storageKey.
 * Client KHÔNG tự tin URL/key do client khác cung cấp.
 */
export interface UploadApi {
  uploadFile(
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<UploadedFile>;
  /** URL tải/xem file đã upload (server: từ storageKey; stub local: data URL) */
  getFileUrl(fileId: string): string | undefined;
}
