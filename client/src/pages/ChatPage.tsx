import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { chatApi, socketClient } from "../services";
import { useChat } from "../hooks/useChat";
import { useConnectionState } from "../hooks/useConnectionState";
import { useRoomTheme } from "../hooks/useRoomTheme";
import { useToast } from "../hooks/useToast";
import { useUpload } from "../hooks/useUpload";
import { AppLayout } from "../components/layout/AppLayout";
import { Sidebar } from "../components/layout/Sidebar";
import { ChatHeader } from "../components/chat/ChatHeader";
import { MessageList } from "../components/chat/MessageList";
import { MessageComposer } from "../components/chat/MessageComposer";
import { LoadingSkeleton } from "../components/common/LoadingSkeleton";
import { loadSession, saveSession, type Session } from "../types/session";
import type { Room } from "../types/room";

export function ChatPage() {
  // Đọc session ĐỒNG BỘ trước mọi hook còn lại; chưa join thì quay về /join
  const [session] = useState<Session | null>(loadSession);
  if (!session) return <Navigate to="/join" replace />;
  return <ChatView session={session} />;
}

function ChatView({ session }: { session: Session }) {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [roomId, setRoomId] = useState(session.roomId);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Room từ session không còn tồn tại -> derive về phòng đầu tiên
  const effectiveRoomId =
    rooms.length > 0 && !rooms.some((r) => r.id === roomId)
      ? rooms[0].id
      : roomId;

  const connState = useConnectionState();
  const { messages, loading, send, retry, edit, recall } = useChat(
    session.displayName,
    effectiveRoomId
  );
  const upload = useUpload((message) => pushToast("error", message));

  // Kết nối 1 lần cho cả phiên, ngắt khi rời trang
  useEffect(() => {
    socketClient.connect();
    return () => socketClient.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    chatApi.getRooms().then((list) => {
      if (!cancelled) setRooms(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Toast theo trạng thái kết nối thực tế
  const prevConnRef = useRef(connState);
  useEffect(() => {
    const prev = prevConnRef.current;
    prevConnRef.current = connState;
    if (connState === prev) return;
    if (connState === "disconnected") {
      pushToast("error", "Mất kết nối. Đang chờ kết nối lại…");
    } else if (connState === "connected" && prev !== "connecting") {
      pushToast("success", "Đã kết nối lại, đồng bộ tin nhắn xong.");
    }
  }, [connState, pushToast]);

  const selectRoom = (id: string) => {
    if (id === effectiveRoomId) {
      setMobileSidebarOpen(false);
      return;
    }
    setRoomId(id);
    saveSession({ displayName: session.displayName, roomId: id });
    setMobileSidebarOpen(false);
  };

  const room = rooms.find((r) => r.id === effectiveRoomId);
  const { theme: roomTheme, setTheme: setRoomTheme } = useRoomTheme(
    effectiveRoomId,
    room?.themeId,
    (text) => pushToast("error", text)
  );

  // Giữ rooms[].themeId đồng bộ khi đổi room qua lại trong cùng phiên
  useEffect(() => {
    return socketClient.onRoomTheme(({ roomId: targetId, themeId }) => {
      setRooms((prev) =>
        prev.map((r) => (r.id === targetId ? { ...r, themeId } : r))
      );
    });
  }, []);

  const handleThemeChange = (nextThemeId: string) => {
    setRoomTheme(nextThemeId);
    setRooms((prev) =>
      prev.map((r) =>
        r.id === effectiveRoomId ? { ...r, themeId: nextThemeId } : r
      )
    );
  };

  return (
    <div
      className="contents"
      style={
        {
          "--room-accent": roomTheme.accent,
          "--room-bubble-from": roomTheme.bubbleFrom,
          "--room-bubble-to": roomTheme.bubbleTo,
        } as React.CSSProperties
      }
    >
      <AppLayout
        connState={connState}
        mobileSidebarOpen={mobileSidebarOpen}
        onToggleSidebar={() => setMobileSidebarOpen((o) => !o)}
        onCloseSidebar={() => setMobileSidebarOpen(false)}
        sidebar={
          <Sidebar
            rooms={rooms}
            activeRoomId={effectiveRoomId}
            displayName={session.displayName}
            onSelectRoom={selectRoom}
            onChangeIdentity={() => navigate("/join")}
          />
        }
      >
        {room ? (
          <>
            <ChatHeader
              room={room}
              theme={roomTheme}
              onThemeChange={handleThemeChange}
            />
            <MessageList
              key={effectiveRoomId}
              messages={messages}
              loading={loading}
              currentDisplayName={session.displayName}
              roomName={room.name}
              onRetry={retry}
              onEdit={edit}
              onRecall={recall}
              onError={(text) => pushToast("error", text)}
            />
            <MessageComposer
              roomName={room.name}
              upload={upload}
              onSend={(content, imageId) => void send(content, imageId)}
            />
          </>
        ) : (
          <LoadingSkeleton />
        )}
      </AppLayout>
    </div>
  );
}
