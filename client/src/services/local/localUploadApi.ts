import type { UploadApi } from "../uploadApi";
import { load, save } from "./store";
import { getDevFlags } from "./devFlags";
import type { LegacyStoredImage, StoredFile } from "./imageStore";

const MAX_SIZE_BYTES = 2 * 1024 * 1024; // giới hạn của stub local (data URL trong localStorage)

function loadFiles(): Record<string, StoredFile> {
  return load<Record<string, StoredFile>>("files", {});
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Không đọc được tệp"));
    reader.readAsDataURL(file);
  });
}

export const localUploadApi: UploadApi = {
  uploadFile(file, onProgress) {
    if (file.size > MAX_SIZE_BYTES) {
      return Promise.reject(new Error("File vượt quá 2 MB"));
    }

    return new Promise((resolve, reject) => {
      let progress = 0;
      onProgress?.(0);
      const timer = setInterval(async () => {
        progress += 8 + Math.random() * 14;
        if (getDevFlags().failUpload && progress > 40) {
          clearInterval(timer);
          reject(new Error("Tải file lên thất bại, thử lại nhé"));
          return;
        }
        if (progress < 90) {
          onProgress?.(Math.floor(progress));
          return;
        }
        clearInterval(timer);
        try {
          const dataUrl = await readAsDataUrl(file);
          const fileId = `file_${crypto.randomUUID()}`;
          const files = loadFiles();
          files[fileId] = {
            dataUrl,
            mimeType: file.type || "application/octet-stream",
            name: file.name || "file-khong-ten",
            size: file.size,
            createdAt: Date.now(),
          };
          if (!save("files", files)) {
            reject(
              new Error("Bộ nhớ local đã đầy (giới hạn của bản demo local)")
            );
            return;
          }
          onProgress?.(100);
          resolve({
            id: fileId,
            url: dataUrl,
            name: files[fileId].name,
            size: file.size,
            mimeType: files[fileId].mimeType,
          });
        } catch (e) {
          reject(e instanceof Error ? e : new Error("Tải file lên thất bại"));
        }
      }, 120);
    });
  },

  getFileUrl(fileId) {
    const stored = loadFiles()[fileId];
    if (stored) return stored.dataUrl;
    // Tương thích ngược: message cũ tham chiếu kho "images"
    return load<Record<string, LegacyStoredImage>>("images", {})[fileId]?.dataUrl;
  },
};
