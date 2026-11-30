import { useEffect, useRef, useState } from "react";
import { EMOJI_GROUPS } from "../../data/emoji";

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  onClose: () => void;
}

/** Popover chọn emoji tự build: tab nhóm + grid, đóng khi click ra ngoài/Escape. */
export function EmojiPicker({ onSelect, onClose }: EmojiPickerProps) {
  const [groupId, setGroupId] = useState(EMOJI_GROUPS[0].id);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const group = EMOJI_GROUPS.find((g) => g.id === groupId) ?? EMOJI_GROUPS[0];

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label="Chọn emoji"
      className="animate-toast-in absolute bottom-full left-0 z-30 mb-2 w-80 rounded-2xl border border-border bg-surface shadow-xl"
    >
      <div
        role="tablist"
        aria-label="Nhóm emoji"
        className="flex gap-0.5 overflow-x-auto border-b border-border px-2 py-1.5"
      >
        {EMOJI_GROUPS.map((g) => (
          <button
            key={g.id}
            role="tab"
            aria-selected={g.id === groupId}
            onClick={() => setGroupId(g.id)}
            className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
              g.id === groupId
                ? "bg-primary-light text-primary"
                : "text-muted hover:bg-surface-hover hover:text-ink"
            }`}
          >
            {g.label}
          </button>
        ))}
      </div>
      <div className="slim-scroll grid max-h-56 grid-cols-8 gap-0.5 overflow-y-auto p-2">
        {group.emojis.map((emoji) => (
          <button
            key={emoji}
            onClick={() => onSelect(emoji)}
            aria-label={`Chèn emoji ${emoji}`}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition-colors hover:bg-surface-hover"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
