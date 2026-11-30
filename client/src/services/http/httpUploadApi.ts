import type { UploadApi, UploadedFile } from "../uploadApi";

interface ApiErrorBody {
  error?: { code?: string; message?: string };
}

export const httpUploadApi: UploadApi = {
  uploadFile(
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<UploadedFile> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/images");

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress?.(Math.min(99, Math.round((event.loaded / event.total) * 100)));
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const data = JSON.parse(xhr.responseText) as UploadedFile;
            onProgress?.(100);
            resolve(data);
          } catch {
            reject(new Error("Phản hồi tải ảnh không hợp lệ"));
          }
          return;
        }
        let message = "Tải ảnh lên thất bại, thử lại nhé";
        try {
          const body = JSON.parse(xhr.responseText) as ApiErrorBody;
          if (body.error?.message) message = body.error.message;
        } catch {
          // ignore
        }
        reject(new Error(message));
      };

      xhr.onerror = () => {
        reject(new Error("Không thể kết nối máy chủ để tải ảnh"));
      };

      const form = new FormData();
      form.append("file", file);
      onProgress?.(0);
      xhr.send(form);
    });
  },

  // Server always returns attachment.url in upload and message responses
  getFileUrl(): string | undefined {
    return undefined;
  },
};
