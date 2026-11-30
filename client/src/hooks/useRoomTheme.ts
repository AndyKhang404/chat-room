import { useCallback, useEffect, useState } from "react";
import { CHAT_THEMES, DEFAULT_CHAT_THEME, type ChatTheme } from "../data/chatThemes";
import { socketClient } from "../services";

/**
 * Theme cuộc trò chuyện theo room, giống Messenger: đổi là cả phòng cùng thấy.
 * Server lưu themeId trên Room và phát qua Socket.IO (`room:theme`);
 * ở chế độ `VITE_BACKEND=local`, `localSocket` giả lập qua localStorage + BroadcastChannel.
 */
export function useRoomTheme(
  roomId: string,
  initialThemeId?: string,
  onError?: (message: string) => void
): {
  theme: ChatTheme;
  setTheme: (themeId: string) => void;
} {
  const [themeId, setThemeId] = useState(
    () => initialThemeId ?? DEFAULT_CHAT_THEME.id
  );

  // Đổi room hoặc initialThemeId vừa load từ API -> đồng bộ lại
  const [prevRoomId, setPrevRoomId] = useState(roomId);
  const [prevInitial, setPrevInitial] = useState(initialThemeId);
  if (prevRoomId !== roomId || prevInitial !== initialThemeId) {
    setPrevRoomId(roomId);
    setPrevInitial(initialThemeId);
    setThemeId(initialThemeId ?? DEFAULT_CHAT_THEME.id);
  }

  // Nhận cập nhật realtime từ phòng (hoặc ack room:join khi reconnect)
  useEffect(() => {
    return socketClient.onRoomTheme((payload) => {
      if (payload.roomId === roomId) {
        setThemeId(payload.themeId);
      }
    });
  }, [roomId]);

  const setTheme = useCallback(
    (nextThemeId: string) => {
      const previous = themeId;
      setThemeId(nextThemeId);
      socketClient.setRoomTheme(roomId, nextThemeId).catch((err: unknown) => {
        setThemeId(previous);
        onError?.(
          err instanceof Error ? err.message : "Đổi chủ đề phòng thất bại"
        );
      });
    },
    [roomId, themeId, onError]
  );

  const theme =
    CHAT_THEMES.find((t) => t.id === themeId) ?? DEFAULT_CHAT_THEME;

  return { theme, setTheme };
}
