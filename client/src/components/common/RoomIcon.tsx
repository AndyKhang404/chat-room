import { Code2, Hash } from "lucide-react";
import type { Room } from "../../types/room";

export function RoomIcon({
  icon,
  size = 18,
  className,
}: {
  icon: Room["icon"];
  size?: number;
  className?: string;
}) {
  return icon === "code" ? (
    <Code2 size={size} className={className} />
  ) : (
    <HashFallback size={size} className={className} />
  );
}

function HashFallback({
  size,
  className,
}: {
  size: number;
  className?: string;
}) {
  return <Hash size={size} className={className} />;
}
