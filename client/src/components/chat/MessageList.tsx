import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import type { LocalMessage } from "../../types/message";
import type { RichContent } from "../../types/content";
import { resolveAttachment } from "../../services";
import { EmptyState } from "../common/EmptyState";
import { LoadingSkeleton } from "../common/LoadingSkeleton";
import { Lightbox, type LightboxImage } from "../common/Lightbox";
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
  onEdit: (messageId: string, content: RichContent) => Promise<void>;
  onRecall: (messageId: string) => Promise<void>;
  onError: (text: string) => void;
}

export function MessageList({
  messages,
  loading,
  currentDisplayName,
  roomName,
  onRetry,
  onEdit,
  onRecall,
  onError,
}: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const lastIdRef = useRef<string | null>(null);
  const [newMessageCount, setNewMessageCount] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Tất cả ảnh của room (chưa thu hồi) để lightbox prev/next
  const roomImages = useMemo<LightboxImage[]>(() => {
    const list: LightboxImage[] = [];
    for (const m of messages) {
      if (m.recalledAt) continue;
      const att = resolveAttachment(m);
      if (!att?.isImage) continue;
      list.push({
        src: att.url,
        messageId: m.id,
        senderName: m.displayName,
        createdAt: m.createdAt,
      });
    }
    return list;
  }, [messages]);

  const openImage = useCallback(
    (messageId: string) => {
      const idx = roomImages.findIndex((img) => img.messageId === messageId);
      if (idx !== -1) setLightboxIndex(idx);
    },
    [roomImages]
  );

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

  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (loading || messages.length === 0) {
      if (messages.length === 0) {
        lastIdRef.current = null;
        nearBottomRef.current = true;
      }
      return;
    }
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
  }, [messages, loading, scrollToBottom]);

  // Giữ cuộn ở cuối khi ảnh tải xong làm tăng scrollHeight (nếu người dùng đang ở gần cuối)
  useEffect(() => {
    if (loading) return;
    const el = contentRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (nearBottomRef.current) {
        scrollToBottom();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading, scrollToBottom]);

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
        <div ref={contentRef}>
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
                    onEdit={onEdit}
                    onRecall={onRecall}
                    onImageClick={openImage}
                    onError={onError}
                  />
                </div>
              );
            })
          )}
        </div>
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

      {lightboxIndex !== null && (
        <Lightbox
          images={roomImages}
          index={lightboxIndex}
          onNavigate={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </div>
  );
}
