import { useCallback, useEffect, useState } from "react";
import { CHAT_THEMES, DEFAULT_CHAT_THEME, type ChatTheme } from "../data/chatThemes";

/**
 * Theme cuộc trò chuyện theo room, giống Messenger: đổi là cả phòng cùng thấy.
 * Giai đoạn 1 (stub local): lưu localStorage + đồng bộ đa tab qua
 * BroadcastChannel "roomly-bus". Giai đoạn 2: server lưu theme trong Room
 * và phát qua WebSocket — chỉ thay phần đọc/ghi ở hook này.
 */

const KEY_PREFIX = "roomly:room-theme:";
const SAME_TAB_EVENT = "roomly:room-theme-changed";

function themeKey(roomId: string): string {
  return `${KEY_PREFIX}${roomId}`;
}

function readThemeId(roomId: string): string {
  try {
    return localStorage.getItem(themeKey(roomId)) ?? DEFAULT_CHAT_THEME.id;
  } catch {
    return DEFAULT_CHAT_THEME.id;
  }
}

export function useRoomTheme(roomId: string): {
  theme: ChatTheme;
  setTheme: (themeId: string) => void;
} {
  const [themeId, setThemeId] = useState(() => readThemeId(roomId));

  // Đổi room -> đọc lại theme của room đó (render-phase reset)
  const [prevRoomId, setPrevRoomId] = useState(roomId);
  if (prevRoomId !== roomId) {
    setPrevRoomId(roomId);
    setThemeId(readThemeId(roomId));
  }

  // Đồng bộ từ tab khác (BroadcastChannel) + cùng tab (CustomEvent)
  useEffect(() => {
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("roomly-bus")
        : null;
    const onChannel = (event: MessageEvent) => {
      const data = event.data as { type?: string; roomId?: string; themeId?: string };
      if (data?.type === "room:theme" && data.roomId === roomId && data.themeId) {
        setThemeId(data.themeId);
      }
    };
    const onSameTab = () => setThemeId(readThemeId(roomId));
    channel?.addEventListener("message", onChannel);
    window.addEventListener(SAME_TAB_EVENT, onSameTab);
    return () => {
      channel?.removeEventListener("message", onChannel);
      channel?.close();
      window.removeEventListener(SAME_TAB_EVENT, onSameTab);
    };
  }, [roomId]);

  const setTheme = useCallback(
    (nextThemeId: string) => {
      try {
        localStorage.setItem(themeKey(roomId), nextThemeId);
      } catch {
        // bộ nhớ đầy thì vẫn áp dụng trong phiên
      }
      setThemeId(nextThemeId);
      window.dispatchEvent(new CustomEvent(SAME_TAB_EVENT));
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("roomly-bus");
        channel.postMessage({ type: "room:theme", roomId, themeId: nextThemeId });
        channel.close();
      }
    },
    [roomId]
  );

  const theme =
    CHAT_THEMES.find((t) => t.id === themeId) ?? DEFAULT_CHAT_THEME;

  return { theme, setTheme };
}
