import { useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  AlertCircle,
  Check,
  Download,
  FileText,
  Loader2,
  Pencil,
  RotateCcw,
  Undo2,
} from "lucide-react";
import type { LocalMessage } from "../../types/message";
import { CONTENT_FORMAT, CONTENT_VERSION } from "../../types/content";
import type { ProseMirrorDoc, RichContent } from "../../types/content";
import { resolveAttachment } from "../../services";
import { avatarColor } from "../../utils/avatarColor";
import { formatFileSize } from "../../utils/format";
import { MessageContent } from "./MessageContent";

interface MessageItemProps {
  message: LocalMessage;
  isOwn: boolean;
  onRetry: (clientMessageId: string) => void;
  onEdit: (messageId: string, content: RichContent) => Promise<void>;
  onRecall: (messageId: string) => Promise<void>;
  onImageClick: (messageId: string) => void;
  onError: (text: string) => void;
}

function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(timestamp);
}

/** Message chỉ có file đính kèm (doc rỗng) thì không render bubble chữ */
function hasVisibleText(doc: ProseMirrorDoc): boolean {
  const walk = (nodes?: ProseMirrorDoc["content"]): boolean =>
    !!nodes?.some(
      (n) => (n.type === "text" && !!n.text?.trim()) || walk(n.content)
    );
  return walk(doc.content);
}

/** Editor mini cho chế độ sửa inline (Enter = lưu, Escape = huỷ). */
function InlineMessageEditor({
  initial,
  onSave,
  onCancel,
}: {
  initial: ProseMirrorDoc;
  onSave: (content: RichContent) => void;
  onCancel: () => void;
}) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        codeBlock: false,
        code: false,
        blockquote: false,
        horizontalRule: false,
        strike: false,
        link: { openOnClick: false, autolink: true },
      }),
    ],
    content: initial,
    autofocus: "end",
    editorProps: {
      attributes: {
        class:
          "tiptap slim-scroll max-h-32 min-h-[38px] overflow-y-auto rounded-lg border border-primary bg-background px-2.5 py-1.5 text-[15px] leading-relaxed text-ink",
        "aria-label": "Chỉnh sửa tin nhắn",
      },
      handleKeyDown: (_view, event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          if (editor && !editor.isEmpty) {
            onSave({
              format: CONTENT_FORMAT,
              version: CONTENT_VERSION,
              doc: editor.getJSON() as ProseMirrorDoc,
            });
          }
          return true;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          onCancel();
          return true;
        }
        return false;
      },
    },
  });

  return (
    <div className="mt-1">
      <EditorContent editor={editor} />
      <p className="mt-1 text-[11px] text-muted">
        Enter để lưu · Escape để huỷ ·{" "}
        <button
          onClick={() => {
            if (editor && !editor.isEmpty) {
              onSave({
                format: CONTENT_FORMAT,
                version: CONTENT_VERSION,
                doc: editor.getJSON() as ProseMirrorDoc,
              });
            }
          }}
          className="font-semibold text-primary hover:underline"
        >
          Lưu thay đổi
        </button>
      </p>
    </div>
  );
}

export function MessageItem({
  message,
  isOwn,
  onRetry,
  onEdit,
  onRecall,
  onImageClick,
  onError,
}: MessageItemProps) {
  const [editing, setEditing] = useState(false);
  const [confirmRecall, setConfirmRecall] = useState(false);
  const attachment = message.recalledAt ? undefined : resolveAttachment(message);
  const failed = message.status === "failed";
  const recalled = !!message.recalledAt;

  const saveEdit = async (content: RichContent) => {
    setEditing(false);
    try {
      await onEdit(message.id, content);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Chỉnh sửa tin nhắn thất bại");
    }
  };

  const confirmRecallNow = async () => {
    setConfirmRecall(false);
    try {
      await onRecall(message.id);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Thu hồi tin nhắn thất bại");
    }
  };

  return (
    <article
      className={`animate-msg-enter group relative flex gap-3 rounded-xl px-5 py-2.5 transition-colors hover:bg-surface-hover/60 ${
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
            className={`text-sm font-semibold ${isOwn ? "text-accent" : "text-ink"}`}
          >
            {message.displayName}
          </span>
          <span className="text-[11px] text-muted">
            {formatTime(message.createdAt)}
          </span>
          {message.editedAt && !recalled && (
            <span className="text-[11px] italic text-muted">(đã chỉnh sửa)</span>
          )}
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

        {recalled ? (
          <p className="flex items-center gap-1.5 text-sm italic text-muted">
            <Undo2 size={13} aria-hidden="true" />
            {isOwn
              ? "Bạn đã thu hồi một tin nhắn"
              : `${message.displayName} đã thu hồi một tin nhắn`}
          </p>
        ) : editing ? (
          <InlineMessageEditor
            initial={message.content.doc}
            onSave={saveEdit}
            onCancel={() => setEditing(false)}
          />
        ) : isOwn && hasVisibleText(message.content.doc) ? (
          /* Bubble gradient theo chủ đề cuộc trò chuyện (giống Messenger) */
          <div className="own-bubble mt-1 w-fit max-w-[85%] rounded-2xl px-3.5 py-2 shadow-sm">
            <MessageContent content={message.content} />
          </div>
        ) : (
          <MessageContent content={message.content} />
        )}

        {!recalled && attachment?.isImage && (
          <button
            onClick={() => onImageClick(message.id)}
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

        {!recalled && attachment && !attachment.isImage && (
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

      {/* Action bar nổi — chỉ tin của mình, chưa thu hồi, đã gửi thành công */}
      {isOwn && !recalled && message.status === "sent" && !editing && (
        <div className="absolute -top-3 right-4 flex items-center gap-0.5 rounded-xl border border-border bg-surface px-1 py-0.5 opacity-0 shadow-md transition-opacity focus-within:opacity-100 group-hover:opacity-100">
          <button
            onClick={() => setEditing(true)}
            aria-label="Chỉnh sửa tin nhắn"
            title="Chỉnh sửa"
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <Pencil size={14} />
          </button>
          <div className="relative">
            <button
              onClick={() => setConfirmRecall((v) => !v)}
              aria-label="Thu hồi tin nhắn"
              aria-expanded={confirmRecall}
              title="Thu hồi"
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-error-light hover:text-error"
            >
              <Undo2 size={14} />
            </button>
            {confirmRecall && (
              <div className="animate-toast-in absolute right-0 top-full z-20 mt-1 w-52 rounded-xl border border-border bg-surface p-2.5 shadow-lg">
                <p className="text-xs font-medium text-ink">
                  Thu hồi tin nhắn này với mọi người?
                </p>
                <div className="mt-2 flex justify-end gap-1.5">
                  <button
                    onClick={() => setConfirmRecall(false)}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:bg-surface-hover"
                  >
                    Huỷ
                  </button>
                  <button
                    onClick={confirmRecallNow}
                    className="rounded-lg bg-error px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:opacity-90"
                  >
                    Thu hồi
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
