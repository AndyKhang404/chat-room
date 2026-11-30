import { useEffect, useRef } from "react";
import Picker, { EmojiStyle, Theme } from "emoji-picker-react";
import { useTheme } from "../../hooks/useTheme";

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  onClose: () => void;
}

/** Popover chọn emoji đầy đủ (emoji-picker-react), đồng bộ light/dark mode. */
export function EmojiPicker({ onSelect, onClose }: EmojiPickerProps) {
  const { theme } = useTheme();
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

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label="Chọn emoji"
      className="animate-toast-in absolute bottom-full left-0 z-30 mb-2 overflow-hidden rounded-2xl border border-border shadow-xl"
    >
      <Picker
        theme={theme === "dark" ? Theme.DARK : Theme.LIGHT}
        emojiStyle={EmojiStyle.NATIVE}
        width={340}
        height={400}
        searchPlaceholder="Tìm emoji..."
        previewConfig={{ showPreview: false }}
        lazyLoadEmojis
        onEmojiClick={(emojiData) => onSelect(emojiData.emoji)}
      />
    </div>
  );
}
