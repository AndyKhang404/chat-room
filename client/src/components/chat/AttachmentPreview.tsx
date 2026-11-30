import { FileText, Pencil, RefreshCw, X } from "lucide-react";
import type { UploadState } from "../../hooks/useUpload";
import { formatFileSize } from "../../utils/format";

interface AttachmentPreviewProps {
  state: Exclude<UploadState, { status: "idle" }>;
  onRemove: () => void;
  onRetry: () => void;
  /** Chỉ có khi file là ảnh — mở ImageEditorModal */
  onEditImage?: () => void;
}

function fileLabel(state: Exclude<UploadState, { status: "idle" }>): {
  name: string;
  size: number;
  isImage: boolean;
} {
  if (state.status === "ready") {
    return {
      name: state.file.name,
      size: state.file.size,
      isImage: state.file.mimeType.startsWith("image/"),
    };
  }
  return {
    name: state.file.name || "file-khong-ten",
    size: state.file.size,
    isImage: state.file.type.startsWith("image/"),
  };
}

/** Preview file đính kèm trong composer: thumbnail ảnh hoặc thẻ file. */
export function AttachmentPreview({ state, onRemove, onRetry, onEditImage }: AttachmentPreviewProps) {
  const uploading = state.status === "uploading";
  const failed = state.status === "error";
  const { name, size, isImage } = fileLabel(state);

  return (
    <div
      className={`relative w-fit max-w-full rounded-xl border p-1.5 transition-colors ${
        failed ? "animate-shake border-error bg-error-light" : "border-border bg-background"
      }`}
    >
      {isImage ? (
        <img
          src={state.previewUrl}
          alt={`Ảnh sẽ gửi kèm: ${name}`}
          className={`max-h-24 rounded-lg object-contain ${uploading ? "opacity-60" : ""}`}
        />
      ) : (
        <div
          className={`flex max-w-64 items-center gap-2.5 rounded-lg bg-surface px-3 py-2.5 ${
            uploading ? "opacity-60" : ""
          }`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-light text-primary">
            <FileText size={17} />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-xs font-semibold text-ink">{name}</span>
            <span className="block text-[11px] text-muted">{formatFileSize(size)}</span>
          </span>
        </div>
      )}

      {uploading && (
        <div className="absolute inset-x-3 bottom-3">
          <div className="h-1 overflow-hidden rounded-full bg-black/20">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-150"
              style={{ width: `${Math.min(100, Math.round(state.progress))}%` }}
            />
          </div>
          <p className="mt-0.5 text-center text-[10px] font-semibold text-ink">
            {Math.min(100, Math.round(state.progress))}%
          </p>
        </div>
      )}

      {failed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-lg bg-black/55 px-2 text-center">
          <p className="text-[10px] font-semibold text-white">{state.error}</p>
          <button
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded-md bg-white/20 px-2 py-0.5 text-[10px] font-semibold text-white transition-colors hover:bg-white/30"
          >
            <RefreshCw size={10} /> Thử lại
          </button>
        </div>
      )}

      <button
        onClick={onRemove}
        disabled={uploading}
        aria-label="Gỡ file đính kèm"
        className="absolute -right-2 -top-2 rounded-full border border-border bg-surface p-1 text-muted shadow-sm transition-colors hover:text-error disabled:opacity-50"
      >
        <X size={12} />
      </button>

      {isImage && !uploading && onEditImage && (
        <button
          onClick={onEditImage}
          aria-label="Chỉnh sửa ảnh (cắt, vẽ, thêm chữ)"
          title="Chỉnh sửa ảnh"
          className="absolute -left-2 -top-2 rounded-full border border-border bg-surface p-1 text-muted shadow-sm transition-colors hover:text-primary"
        >
          <Pencil size={12} />
        </button>
      )}
    </div>
  );
}
