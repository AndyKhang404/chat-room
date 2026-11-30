import { Loader2, Wifi, WifiOff } from "lucide-react";
import type { ConnectionState } from "../../services/socketClient";

const CONFIG: Record<
  ConnectionState,
  { label: string; dotClass: string; icon: typeof Wifi | null }
> = {
  connected: { label: "Đã kết nối", dotClass: "bg-success", icon: Wifi },
  connecting: { label: "Đang kết nối…", dotClass: "bg-warning", icon: Loader2 },
  reconnecting: {
    label: "Đang kết nối lại…",
    dotClass: "bg-warning",
    icon: Loader2,
  },
  disconnected: { label: "Mất kết nối", dotClass: "bg-error", icon: WifiOff },
};

export function ConnectionStatus({ state }: { state: ConnectionState }) {
  const { label, dotClass, icon: Icon } = CONFIG[state];
  const spinning = state === "connecting" || state === "reconnecting";
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted"
      title={label}
    >
      <span className={`h-2 w-2 rounded-full ${dotClass}`} />
      {Icon && (
        <Icon size={13} className={spinning ? "animate-spin" : undefined} />
      )}
      <span className="hidden sm:inline">{label}</span>
    </div>
  );
}
