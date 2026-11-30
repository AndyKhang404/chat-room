import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import { Paperclip, FileUp, SendHorizontal, Smile } from "lucide-react";
import { CONTENT_FORMAT, CONTENT_VERSION } from "../../types/content";
import type { ProseMirrorDoc, RichContent } from "../../types/content";
import type { AttachmentRef } from "../../types/message";
import type { UseUploadResult } from "../../hooks/useUpload";
import { AttachmentPreview } from "./AttachmentPreview";
import { EmojiPicker } from "./EmojiPicker";
import { ImageEditorModal } from "./ImageEditorModal";
import { RichTextToolbar } from "./RichTextToolbar";

interface MessageComposerProps {
  roomName: string;
  upload: UseUploadResult;
  onSend: (content: RichContent, attachment?: AttachmentRef) => void;
}

function pickFile(files: Iterable<File> | FileList | null): File | null {
  if (!files) return null;
  return Array.from(files)[0] ?? null;
}

export function MessageComposer({ roomName, upload, onSend }: MessageComposerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

  // Refs ổn định cho editorProps (được tạo 1 lần, tránh closure cũ)
  const sendRef = useRef<() => void>(() => undefined);
  const uploadRef = useRef(upload);
  useEffect(() => {
    uploadRef.current = upload;
  }, [upload]);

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
      Placeholder.configure({ placeholder: `Nhắn tới #${roomName}` }),
    ],
    editorProps: {
      attributes: {
        class:
          "tiptap slim-scroll max-h-40 min-h-[46px] overflow-y-auto px-3.5 py-2.5 text-[15px] leading-relaxed text-ink",
        "aria-label": `Soạn tin nhắn tới ${roomName}`,
      },
      // Enter = gửi, Shift+Enter = xuống dòng
      handleKeyDown: (_view, event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          sendRef.current();
          return true;
        }
        return false;
      },
      // Dán file từ clipboard -> đính kèm
      handlePaste: (_view, event) => {
        const file = pickFile(event.clipboardData?.files ?? null);
        if (!file) return false;
        uploadRef.current.selectFile(file);
        return true;
      },
    },
  });

  const editorState = useEditorState({
    editor,
    selector: (ctx) => ({ empty: ctx.editor ? ctx.editor.isEmpty : true }),
  });

  const uploading = upload.state.status === "uploading";
  const fileReady = upload.state.status === "ready";
  const canSend = !uploading && (!(editorState?.empty ?? true) || fileReady);

  const send = useCallback(() => {
    if (!editor || !canSend) return;
    const content: RichContent = {
      format: CONTENT_FORMAT,
      version: CONTENT_VERSION,
      doc: editor.getJSON() as ProseMirrorDoc,
    };
    onSend(
      content,
      upload.state.status === "ready" ? upload.state.file : undefined
    );
    editor.commands.clearContent(true);
    upload.remove();
  }, [editor, canSend, onSend, upload]);

  // editorProps tạo 1 lần -> gọi qua ref để không bị closure cũ
  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  const handleDropZoneEvent = {
    onDragEnter: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setDragging(true);
    },
    onDragOver: (e: React.DragEvent) => {
      if (e.dataTransfer.types.includes("Files")) e.preventDefault();
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setDragging(false);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      dragDepthRef.current = 0;
      setDragging(false);
      const file = pickFile(e.dataTransfer.files);
      if (file) uploadRef.current.selectFile(file);
    },
  };

  if (!editor) return null;

  return (
    <div className="shrink-0 px-5 pb-4 pt-1">
      <div
        {...handleDropZoneEvent}
        className={`relative overflow-hidden rounded-2xl border bg-surface shadow-sm transition-all focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20 ${
          dragging ? "border-accent ring-2 ring-accent/30" : "border-border"
        }`}
      >
        {dragging && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-2 bg-primary-light/90 text-sm font-semibold text-primary">
            <FileUp size={18} />
            Thả ảnh để đính kèm (tối đa 1 ảnh)
          </div>
        )}

        <RichTextToolbar editor={editor} />

        {upload.state.status !== "idle" && (
          <div className="px-3.5 pt-2.5">
            <AttachmentPreview
              state={upload.state}
              onRemove={upload.remove}
              onRetry={upload.retry}
              onEditImage={
                upload.state.status === "ready" || upload.state.status === "error"
                  ? () => setEditorOpen(true)
                  : undefined
              }
            />
          </div>
        )}

        <EditorContent editor={editor} />

        <div className="flex items-center gap-2 px-2.5 pb-2 pt-1">
          <div className="relative">
            {emojiOpen && (
              <EmojiPicker
                onSelect={(emoji) => {
                  editor.chain().focus().insertContent(emoji).run();
                }}
                onClose={() => setEmojiOpen(false)}
              />
            )}
            <button
              type="button"
              onClick={() => setEmojiOpen((o) => !o)}
              aria-label="Chèn emoji"
              aria-expanded={emojiOpen}
              title="Chèn emoji"
              className={`rounded-lg p-2 transition-colors ${
                emojiOpen
                  ? "bg-primary-light text-primary"
                  : "text-muted hover:bg-surface-hover hover:text-ink"
              }`}
            >
              <Smile size={17} />
            </button>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            aria-label="Đính kèm ảnh"
            title="Đính kèm ảnh JPEG/PNG/WebP/GIF (hoặc kéo-thả / dán)"
            className="rounded-lg p-2 text-muted transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-40"
          >
            <Paperclip size={17} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            aria-hidden="true"
            tabIndex={-1}
            onChange={(e) => {
              const file = pickFile(e.target.files);
              if (file) upload.selectFile(file);
              e.target.value = "";
            }}
          />
          <span className="flex-1 text-right text-[11px] text-muted">
            Enter để gửi · Shift+Enter xuống dòng
          </span>
          <button
            type="button"
            onClick={send}
            disabled={!canSend}
            aria-label="Gửi tin nhắn"
            className="flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <SendHorizontal size={15} />
            Gửi
          </button>
        </div>
      </div>

      {editorOpen &&
        (() => {
          const s = upload.state;
          const source =
            s.status === "ready" ? s.sourceFile : s.status === "error" ? s.file : null;
          if (!source) return null;
          return (
            <ImageEditorModal
              file={source}
              onApply={(edited) => {
                upload.selectFile(edited);
                setEditorOpen(false);
              }}
              onClose={() => setEditorOpen(false)}
            />
          );
        })()}
    </div>
  );
}
