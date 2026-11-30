import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import type { LocalMessage } from "../../types/message";
import { EmptyState } from "../common/EmptyState";
import { LoadingSkeleton } from "../common/LoadingSkeleton";
import { DateSeparator } from "./DateSeparator";
import { MessageItem } from "./MessageItem";
import { isSameDay } from "../../utils/date";

const NEAR_BOTTOM_PX = 80;

interface MessageListProps {
  messages: LocalMessage[];
  loading: boolean;
  currentDisplayName: string;
  roomName: string;
  onRetry: (clientMessageId: string) => void;
}

export function MessageList({
  messages,
  loading,
  currentDisplayName,
  roomName,
  onRetry,
}: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const lastIdRef = useRef<string | null>(null);
  const [newMessageCount, setNewMessageCount] = useState(0);

  const isNearBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  }, []);

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    nearBottomRef.current = true;
    setNewMessageCount(0);
  }, []);

  // Đánh dấu vị trí đọc trước khi messages đổi
  const handleScroll = useCallback(() => {
    nearBottomRef.current = isNearBottom();
    if (nearBottomRef.current) setNewMessageCount(0);
  }, [isNearBottom]);

  useEffect(() => {
    if (messages.length === 0) return;
    const last = messages[messages.length - 1];
    const prevLastId = lastIdRef.current;
    lastIdRef.current = last.id;
    if (prevLastId === null) {
      // Lần tải đầu / đổi room: xuống cuối ngay
      scrollToBottom();
      return;
    }
    if (prevLastId === last.id) return;
    if (nearBottomRef.current) {
      scrollToBottom(true);
    } else {
      setNewMessageCount((n) => n + 1);
    }
  }, [messages, scrollToBottom]);

  if (loading) {
    return (
      <div className="flex-1 overflow-y-auto">
        <LoadingSkeleton />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto py-3"
        aria-label="Lịch sử tin nhắn"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <EmptyState
            title={`Chưa có tin nhắn nào ở #${roomName}`}
            subtitle="Hãy là người đầu tiên bắt đầu cuộc trò chuyện."
          />
        ) : (
          messages.map((message, i) => {
            const prev = messages[i - 1];
            const showDate =
              !prev || !isSameDay(prev.createdAt, message.createdAt);
            return (
              <div key={message.id}>
                {showDate && <DateSeparator timestamp={message.createdAt} />}
                <MessageItem
                  message={message}
                  isOwn={message.displayName === currentDisplayName}
                  onRetry={onRetry}
                />
              </div>
            );
          })
        )}
      </div>

      {newMessageCount > 0 && (
        <button
          onClick={() => scrollToBottom(true)}
          className="animate-toast-in absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
        >
          <ArrowDown size={13} />
          {newMessageCount} tin nhắn mới
        </button>
      )}
    </div>
  );
}
