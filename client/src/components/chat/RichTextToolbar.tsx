import { useState } from "react";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import {
  Bold,
  Italic,
  Link2,
  List,
  ListOrdered,
  Trash2,
} from "lucide-react";

interface RichTextToolbarProps {
  editor: Editor;
}

interface ToolButtonProps {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolButton({ label, active, disabled, onClick, children }: ToolButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={`rounded-lg p-1.5 transition-colors disabled:opacity-40 ${
        active
          ? "bg-primary-light text-primary"
          : "text-muted hover:bg-surface-hover hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function normalizeUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (/^(https?:|mailto:)/i.test(value)) return value;
  return `https://${value}`;
}

export function RichTextToolbar({ editor }: RichTextToolbarProps) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");

  const state = useEditorState({
    editor,
    selector: (ctx) => ({
      bold: ctx.editor.isActive("bold"),
      italic: ctx.editor.isActive("italic"),
      bulletList: ctx.editor.isActive("bulletList"),
      orderedList: ctx.editor.isActive("orderedList"),
      link: ctx.editor.isActive("link"),
    }),
  });

  const openLinkInput = () => {
    const existing = editor.getAttributes("link").href as string | undefined;
    setLinkUrl(existing ?? "");
    setLinkOpen(true);
  };

  const applyLink = () => {
    const url = normalizeUrl(linkUrl);
    setLinkOpen(false);
    if (!url) return;
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  };

  return (
    <div className="relative flex items-center gap-0.5 border-b border-border px-2 py-1.5">
      <ToolButton
        label="In đậm (Ctrl+B)"
        active={state.bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold size={15} />
      </ToolButton>
      <ToolButton
        label="In nghiêng (Ctrl+I)"
        active={state.italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic size={15} />
      </ToolButton>
      <ToolButton
        label="Danh sách gạch đầu dòng"
        active={state.bulletList}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List size={15} />
      </ToolButton>
      <ToolButton
        label="Danh sách đánh số"
        active={state.orderedList}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered size={15} />
      </ToolButton>
      <ToolButton label="Chèn liên kết" active={state.link} onClick={openLinkInput}>
        <Link2 size={15} />
      </ToolButton>
      {state.link && (
        <ToolButton
          label="Gỡ liên kết"
          onClick={() => editor.chain().focus().unsetLink().run()}
        >
          <Trash2 size={15} />
        </ToolButton>
      )}

      {linkOpen && (
        <form
          className="animate-toast-in absolute left-2 top-full z-20 mt-1 flex items-center gap-1.5 rounded-xl border border-border bg-surface p-2 shadow-lg"
          onSubmit={(e) => {
            e.preventDefault();
            applyLink();
          }}
        >
          <input
            autoFocus
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://…"
            aria-label="Địa chỉ liên kết"
            className="w-52 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-ink outline-none focus:border-primary"
          />
          <button
            type="submit"
            className="rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary-hover"
          >
            Áp dụng
          </button>
          <button
            type="button"
            onClick={() => setLinkOpen(false)}
            className="rounded-lg px-2 py-1.5 text-xs font-medium text-muted hover:bg-surface-hover"
          >
            Huỷ
          </button>
        </form>
      )}
    </div>
  );
}
