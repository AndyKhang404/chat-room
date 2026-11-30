import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import type { Room } from "../../types/room";
import { CHAT_THEMES, type ChatTheme } from "../../data/chatThemes";
import { RoomIcon } from "../common/RoomIcon";

interface ChatHeaderProps {
  room: Room;
  theme: ChatTheme;
  onThemeChange: (themeId: string) => void;
}

export function ChatHeader({ room, theme, onThemeChange }: ChatHeaderProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!pickerRef.current?.contains(e.target as Node)) setPickerOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPickerOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [pickerOpen]);

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-5 transition-colors">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-light text-accent">
        <RoomIcon icon={room.icon} size={16} />
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <h1 className="truncate text-sm font-semibold text-ink">{room.name}</h1>
        <p className="truncate text-xs text-muted">{room.description}</p>
      </div>

      {/* Chủ đề cuộc trò chuyện — áp dụng cho cả phòng (giống Messenger) */}
      <div ref={pickerRef} className="relative">
        <button
          onClick={() => setPickerOpen((o) => !o)}
          aria-label="Đổi chủ đề cuộc trò chuyện"
          aria-expanded={pickerOpen}
          title="Chủ đề cuộc trò chuyện"
          className={`rounded-lg p-2 transition-colors ${
            pickerOpen
              ? "bg-accent-light text-accent"
              : "text-muted hover:bg-surface-hover hover:text-ink"
          }`}
        >
          <Palette size={17} />
        </button>
        {pickerOpen && (
          <div className="animate-toast-in absolute right-0 top-full z-30 mt-2 w-72 rounded-xl border border-border bg-surface p-3 shadow-lg">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold text-ink">
                Chủ đề cuộc trò chuyện
              </p>
              <button
                onClick={() => {
                  onThemeChange(CHAT_THEMES[0].id);
                  setPickerOpen(false);
                }}
                disabled={theme.id === CHAT_THEMES[0].id}
                className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-40"
              >
                Đặt lại mặc định
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {CHAT_THEMES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    onThemeChange(t.id);
                    setPickerOpen(false);
                  }}
                  aria-label={`Chủ đề ${t.name}`}
                  aria-pressed={t.id === theme.id}
                  className={`group rounded-xl border p-1.5 text-left transition-all hover:shadow-md ${
                    t.id === theme.id
                      ? "border-accent ring-1 ring-accent"
                      : "border-border"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="flex h-9 items-center justify-end rounded-lg pr-1.5"
                    style={{
                      background: `linear-gradient(135deg, ${t.bubbleFrom}, ${t.bubbleTo})`,
                    }}
                  >
                    {t.id === theme.id && (
                      <Check size={14} className="text-white drop-shadow" />
                    )}
                  </span>
                  <span className="mt-1 block truncate px-0.5 text-[11px] font-medium text-ink">
                    {t.name}
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-snug text-muted">
              Mọi người trong phòng đều thấy chủ đề này.
            </p>
          </div>
        )}
      </div>
    </header>
  );
}
