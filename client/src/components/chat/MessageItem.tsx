import { useState } from "react";
import {
  AlertCircle,
  Check,
  Download,
  FileText,
  Loader2,
  RotateCcw,
} from "lucide-react";
import type { LocalMessage } from "../../types/message";
import { resolveAttachment } from "../../services";
import { avatarColor } from "../../utils/avatarColor";
import { formatFileSize } from "../../utils/format";
import { Lightbox } from "../common/Lightbox";
import { MessageContent } from "./MessageContent";

interface MessageItemProps {
  message: LocalMessage;
  isOwn: boolean;
  onRetry: (clientMessageId: string) => void;
}

function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(timestamp);
}

export function MessageItem({ message, isOwn, onRetry }: MessageItemProps) {
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const attachment = resolveAttachment(message);
  const failed = message.status === "failed";

  return (
    <article
      className={`animate-msg-enter group flex gap-3 rounded-xl px-5 py-2.5 transition-colors hover:bg-surface-hover/60 ${
        failed ? "bg-error-light/60 hover:bg-error-light/80" : ""
      }`}
    >
      <div
        aria-hidden="true"
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${avatarColor(message.displayName)}`}
      >
        {message.displayName.charAt(0).toUpperCase()}
      </div>

      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span
            className={`text-sm font-semibold ${isOwn ? "text-primary" : "text-ink"}`}
          >
            {message.displayName}
          </span>
          <span className="text-[11px] text-muted">
            {formatTime(message.createdAt)}
          </span>
          {isOwn && message.status === "sending" && (
            <span
              role="status"
              aria-label="Đang gửi"
              className="inline-flex items-center gap-1 text-[11px] text-muted"
            >
              <Loader2 size={11} className="animate-spin" /> Đang gửi…
            </span>
          )}
          {isOwn && message.status === "sent" && (
            <span
              aria-label="Đã gửi"
              className="inline-flex items-center gap-1 text-[11px] text-muted opacity-0 transition-opacity group-hover:opacity-100"
            >
              <Check size={11} className="text-success" /> Đã gửi
            </span>
          )}
        </p>

        <MessageContent content={message.content} />

        {attachment?.isImage && (
          <button
            onClick={() => setLightboxSrc(attachment.url)}
            aria-label="Xem ảnh đính kèm"
            className="mt-1.5 block overflow-hidden rounded-xl border border-border transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary"
          >
            <img
              src={attachment.url}
              alt={`Ảnh đính kèm của ${message.displayName}`}
              className="max-h-72 max-w-sm object-contain"
              loading="lazy"
            />
          </button>
        )}

        {attachment && !attachment.isImage && (
          <a
            href={attachment.url}
            download={attachment.name}
            className="mt-1.5 flex w-fit max-w-xs items-center gap-2.5 rounded-xl border border-border bg-surface px-3 py-2.5 transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-light text-primary">
              <FileText size={17} />
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-xs font-semibold text-ink">
                {attachment.name}
              </span>
              <span className="block text-[11px] text-muted">
                {formatFileSize(attachment.size)}
              </span>
            </span>
            <Download size={15} className="shrink-0 text-muted" aria-hidden="true" />
          </a>
        )}

        {failed && (
          <p
            role="alert"
            className="mt-1 flex items-center gap-1.5 text-xs font-medium text-error"
          >
            <AlertCircle size={13} />
            Gửi thất bại
            <button
              onClick={() => onRetry(message.clientMessageId)}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-primary transition-colors hover:bg-primary-light"
            >
              <RotateCcw size={12} /> Gửi lại
            </button>
          </p>
        )}
      </div>

      {lightboxSrc && (
        <Lightbox
          src={lightboxSrc}
          alt={`Ảnh đính kèm của ${message.displayName}`}
          onClose={() => setLightboxSrc(null)}
        />
      )}
    </article>
  );
}
