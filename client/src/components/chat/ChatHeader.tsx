import type { Room } from "../../types/room";
import { RoomIcon } from "../common/RoomIcon";

interface ChatHeaderProps {
  room: Room;
}

export function ChatHeader({ room }: ChatHeaderProps) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-5 transition-colors">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-light text-primary">
        <RoomIcon icon={room.icon} size={16} />
      </span>
      <div className="min-w-0 leading-tight">
        <h1 className="truncate text-sm font-semibold text-ink">{room.name}</h1>
        <p className="truncate text-xs text-muted">{room.description}</p>
      </div>
    </header>
  );
}
