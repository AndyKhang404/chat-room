import { Menu, Moon, Sun } from "lucide-react";
import { useTheme } from "../../hooks/useTheme";
import { ConnectionStatus } from "../common/ConnectionStatus";
import { DevPanel } from "../common/DevPanel";
import type { ConnectionState } from "../../services/socketClient";

interface TopbarProps {
  connState: ConnectionState;
  onMenuClick: () => void;
}

export function Topbar({ connState, onMenuClick }: TopbarProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-surface px-4 transition-colors">
      <button
        onClick={onMenuClick}
        aria-label="Mở danh sách phòng"
        className="rounded-lg p-2 text-muted transition-colors hover:bg-surface-hover hover:text-ink md:hidden"
      >
        <Menu size={20} />
      </button>

      <div className="flex items-center gap-2.5">
        <img
          src="/logo-icon.png"
          alt="Roomly logo"
          className="h-9 w-9 rounded-xl object-cover shadow-sm"
        />
        <div className="leading-tight">
          <p className="text-[15px] font-bold tracking-tight text-ink">
            Roomly
          </p>
          <p className="hidden text-[11px] text-muted sm:block">
            A space for every conversation.
          </p>
        </div>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <ConnectionStatus state={connState} />
        {import.meta.env.DEV && <DevPanel />}
        <button
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Chuyển sang sáng" : "Chuyển sang tối"}
          className="rounded-lg border border-border p-2 text-muted transition-colors hover:bg-surface-hover hover:text-ink"
        >
          {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </div>
    </header>
  );
}
