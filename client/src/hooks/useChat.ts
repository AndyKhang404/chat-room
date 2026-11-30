import { useCallback, useEffect, useRef, useState } from "react";
import { chatApi, socketClient, uploadApi } from "../services";
import type { AttachmentRef, LocalMessage, Message } from "../types/message";
import type { RichContent } from "../types/content";
import { useConnectionState } from "./useConnectionState";
import type { ConnectionState } from "../services/socketClient";

function bySeq(a: LocalMessage, b: LocalMessage): number {
  if (a.seq !== b.seq) return a.seq - b.seq;
  return a.createdAt - b.createdAt;
}

function toLocal(message: Message): LocalMessage {
  return { ...message, status: "sent" };
}

function mergeDedupe(prev: LocalMessage[], incoming: LocalMessage[]): LocalMessage[] {
  const incomingById = new Map(incoming.map((m) => [m.id, m]));
  const updatedPrev = prev.map((m) => {
    const next = incomingById.get(m.id);
    if (!next) return m;
    // Cập nhật nếu bản từ server có edit/recall mới hơn
    if (
      (next.recalledAt && next.recalledAt !== m.recalledAt) ||
      (next.editedAt && next.editedAt !== m.editedAt)
    ) {
      return next;
    }
    return m;
  });

  const seenIds = new Set(updatedPrev.map((m) => m.id));
  const seenClientIds = new Set(updatedPrev.map((m) => m.clientMessageId));
  const fresh = incoming.filter(
    (m) => !seenIds.has(m.id) && !seenClientIds.has(m.clientMessageId)
  );
  return [...updatedPrev, ...fresh].sort(bySeq);
}

export interface UseChatResult {
  messages: LocalMessage[];
  loading: boolean;
  send: (content: RichContent, attachment?: AttachmentRef) => Promise<void>;
  retry: (clientMessageId: string) => Promise<void>;
  edit: (messageId: string, content: RichContent) => Promise<void>;
  recall: (messageId: string) => Promise<void>;
}

export function useChat(displayName: string, roomId: string): UseChatResult {
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const messagesRef = useRef<LocalMessage[]>([]);
  const connState = useConnectionState();
  const prevConnStateRef = useRef<ConnectionState>(connState);
  const historyFailedRef = useRef(false);

  // Reset khi đổi room (render-phase reset, theo khuyến nghị React)
  const [prevRoomId, setPrevRoomId] = useState(roomId);
  if (prevRoomId !== roomId) {
    setPrevRoomId(roomId);
    setLoading(true);
    setMessages([]);
  }

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Join room + tải lịch sử khi đổi room; leave room cũ + gỡ listener nhờ cleanup
  useEffect(() => {
    let cancelled = false;
    historyFailedRef.current = false;
    socketClient.joinRoom(roomId);
    chatApi
      .getHistory(roomId)
      .then((history) => {
        if (cancelled) return;
        historyFailedRef.current = false;
        setMessages((prev) => mergeDedupe(prev, history.map(toLocal)));
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          historyFailedRef.current = true;
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
      socketClient.leaveRoom(roomId);
    };
  }, [roomId]);

  // Nhận message realtime của room hiện tại
  useEffect(() => {
    const unsubscribe = socketClient.onMessage((message) => {
      if (message.roomId !== roomId) return;
      setMessages((prev) =>
        prev.some(
          (m) => m.id === message.id || m.clientMessageId === message.clientMessageId
        )
          ? prev
          : [...prev, toLocal(message)].sort(bySeq)
      );
    });
    return unsubscribe;
  }, [roomId]);

  // Message bị sửa/thu hồi (từ tab khác hoặc ack của chính mình)
  useEffect(() => {
    const unsubscribe = socketClient.onMessageUpdate((message) => {
      if (message.roomId !== roomId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === message.id ? { ...toLocal(message), status: "sent" } : m
        )
      );
    });
    return unsubscribe;
  }, [roomId]);

  // Sau khi kết nối lại: tải phần bỏ lỡ theo seq cuối đã nhận (+ đồng bộ sửa/thu hồi gần nhất)
  useEffect(() => {
    const prevConnState = prevConnStateRef.current;
    prevConnStateRef.current = connState;

    if (connState !== "connected" || prevConnState === "connected") return;

    const lastSeq = messagesRef.current.reduce(
      (max, m) => (Number.isFinite(m.seq) ? Math.max(max, m.seq) : max),
      0
    );

    if (lastSeq === 0 && !historyFailedRef.current) return;

    let cancelled = false;
    if (lastSeq > 0) {
      chatApi
        .getHistoryAfter(roomId, lastSeq)
        .then((missed) => {
          if (cancelled || missed.length === 0) return;
          setMessages((prev) => mergeDedupe(prev, missed.map(toLocal)));
        })
        .catch(() => undefined);
    }

    chatApi
      .getHistory(roomId)
      .then((latest) => {
        if (cancelled) return;
        historyFailedRef.current = false;
        if (latest.length === 0) return;
        setMessages((prev) => mergeDedupe(prev, latest.map(toLocal)));
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [connState, roomId]);

  const send = useCallback(
    async (content: RichContent, attachment?: AttachmentRef) => {
      const clientMessageId = crypto.randomUUID();
      const optimistic: LocalMessage = {
        id: `local_${clientMessageId}`,
        seq: Number.MAX_SAFE_INTEGER, // message lạc quan xếp cuối tới khi có ack
        roomId,
        clientMessageId,
        displayName,
        content,
        attachment: attachment
          ? { ...attachment, url: uploadApi.getFileUrl(attachment.id) }
          : undefined,
        createdAt: Date.now(),
        status: "sending",
      };
      setMessages((prev) => [...prev, optimistic]);
      try {
        const ack = await socketClient.sendMessage({
          roomId,
          clientMessageId,
          displayName,
          content,
          attachment,
        });
        // Chỉ báo "đã gửi" sau khi có ack mang id/seq do server cấp
        setMessages((prev) =>
          prev
            .map((m) =>
              m.clientMessageId === clientMessageId ? toLocal(ack) : m
            )
            .sort(bySeq)
        );
      } catch {
        setMessages((prev) =>
          prev.map((m) =>
            m.clientMessageId === clientMessageId
              ? { ...m, status: "failed" }
              : m
          )
        );
      }
    },
    [displayName, roomId]
  );

  // Retry giữ NGUYÊN clientMessageId để server chống trùng
  const retry = useCallback(async (clientMessageId: string) => {
    const failed = messagesRef.current.find(
      (m) => m.clientMessageId === clientMessageId && m.status === "failed"
    );
    if (!failed) return;
    setMessages((prev) =>
      prev.map((m) =>
        m.clientMessageId === clientMessageId ? { ...m, status: "sending" } : m
      )
    );
    try {
      const ack = await socketClient.sendMessage({
        roomId: failed.roomId,
        clientMessageId,
        displayName: failed.displayName,
        content: failed.content,
        attachment: failed.attachment,
      });
      setMessages((prev) =>
        prev
          .map((m) =>
            m.clientMessageId === clientMessageId ? toLocal(ack) : m
          )
          .sort(bySeq)
      );
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === clientMessageId
            ? { ...m, status: "failed" }
            : m
        )
      );
    }
  }, []);

  const edit = useCallback(
    async (messageId: string, content: RichContent) => {
      const updated = await socketClient.editMessage(
        messageId,
        displayName,
        content
      );
      setMessages((prev) =>
        prev.map((m) => (m.id === updated.id ? toLocal(updated) : m))
      );
    },
    [displayName]
  );

  const recall = useCallback(
    async (messageId: string) => {
      const updated = await socketClient.recallMessage(messageId, displayName);
      setMessages((prev) =>
        prev.map((m) => (m.id === updated.id ? toLocal(updated) : m))
      );
    },
    [displayName]
  );

  return { messages, loading, send, retry, edit, recall };
}
