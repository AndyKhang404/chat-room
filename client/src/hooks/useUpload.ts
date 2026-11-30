import { useCallback, useEffect, useRef, useState } from "react";
import { uploadApi } from "../services";
import type { AttachmentRef } from "../types/message";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type UploadState =
  | { status: "idle" }
  | { status: "uploading"; progress: number; file: File; previewUrl: string }
  /** file = metadata server trả về; sourceFile = File gốc để mở lại editor ảnh */
  | { status: "ready"; file: AttachmentRef; sourceFile: File; previewUrl: string }
  | { status: "error"; file: File; previewUrl: string; error: string };

export interface UseUploadResult {
  state: UploadState;
  selectFile: (file: File) => void;
  retry: () => void;
  remove: () => void;
}

export function useUpload(onError?: (message: string) => void): UseUploadResult {
  const [state, setState] = useState<UploadState>({ status: "idle" });
  const stateRef = useRef<UploadState>(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const revoke = useCallback((s: UploadState) => {
    if (s.status !== "idle") URL.revokeObjectURL(s.previewUrl);
  }, []);

  const start = useCallback(
    (file: File) => {
      const previewUrl = URL.createObjectURL(file);
      setState({ status: "uploading", progress: 0, file, previewUrl });
      uploadApi
        .uploadFile(file, (progress) => {
          setState((s) =>
            s.status === "uploading" ? { ...s, progress } : s
          );
        })
        .then((uploaded) => {
          setState((s) =>
            s.status === "uploading"
              ? {
                  status: "ready",
                  file: {
                    id: uploaded.id,
                    name: uploaded.name,
                    size: uploaded.size,
                    mimeType: uploaded.mimeType,
                  },
                  sourceFile: s.file,
                  previewUrl: s.previewUrl,
                }
              : s
          );
        })
        .catch((e: unknown) => {
          const message =
            e instanceof Error ? e.message : "Tải file lên thất bại";
          // Upload lỗi: giữ nguyên file + preview để retry, draft text không động vào
          setState((s) =>
            s.status === "uploading"
              ? { status: "error", file: s.file, previewUrl: s.previewUrl, error: message }
              : s
          );
          onError?.(message);
        });
    },
    [onError]
  );

  const selectFile = useCallback(
    (file: File) => {
      if (file.type && !ALLOWED_IMAGE_TYPES.has(file.type)) {
        onError?.("Chỉ hỗ trợ đính kèm ảnh JPEG, PNG, WebP hoặc GIF");
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        onError?.("Ảnh vượt quá giới hạn 5 MB");
        return;
      }
      revoke(stateRef.current);
      start(file);
    },
    [onError, revoke, start]
  );

  const retry = useCallback(() => {
    const s = stateRef.current;
    if (s.status === "error") {
      revoke(s);
      start(s.file);
    }
  }, [revoke, start]);

  const remove = useCallback(() => {
    revoke(stateRef.current);
    setState({ status: "idle" });
  }, [revoke]);

  useEffect(() => {
    return () => {
      const s = stateRef.current;
      if (s.status !== "idle") URL.revokeObjectURL(s.previewUrl);
    };
  }, []);

  return { state, selectFile, retry, remove };
}
