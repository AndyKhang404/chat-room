import { ArrowLeftRight } from "lucide-react";
import type { Room } from "../../types/room";
import { RoomIcon } from "../common/RoomIcon";
import { avatarColor } from "../../utils/avatarColor";

interface SidebarProps {
  rooms: Room[];
  activeRoomId: string;
  displayName: string;
  onSelectRoom: (roomId: string) => void;
  onChangeIdentity: () => void;
}

export function Sidebar({
  rooms,
  activeRoomId,
  displayName,
  onSelectRoom,
  onChangeIdentity,
}: SidebarProps) {
  return (
    <div className="flex h-full w-full flex-col bg-surface transition-colors">
      <p className="px-5 pb-2 pt-5 text-[11px] font-semibold uppercase tracking-wider text-muted">
        Roomly Workspace
      </p>

      <nav aria-label="Danh sách phòng" className="flex-1 space-y-1 px-3">
        {rooms.map((room) => {
          const active = room.id === activeRoomId;
          return (
            <button
              key={room.id}
              onClick={() => onSelectRoom(room.id)}
              aria-current={active ? "true" : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                active
                  ? "bg-primary-light text-primary"
                  : "text-ink hover:bg-surface-hover"
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  active
                    ? "bg-primary text-white"
                    : "bg-surface-hover text-muted"
                }`}
              >
                <RoomIcon icon={room.icon} size={16} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">
                  {room.name}
                </span>
                <span className="block truncate text-xs text-muted">
                  {room.description}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-border p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${avatarColor(displayName)}`}
          >
            {displayName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold text-ink">
              {displayName}
            </p>
            <p className="text-[11px] text-muted">Tên hiển thị</p>
          </div>
          <button
            onClick={onChangeIdentity}
            aria-label="Đổi tên hoặc phòng"
            title="Đổi tên / phòng"
            className="rounded-lg p-2 text-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <ArrowLeftRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
