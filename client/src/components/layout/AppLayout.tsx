import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Topbar } from "./Topbar";
import type { ConnectionState } from "../../services/socketClient";

interface AppLayoutProps {
  connState: ConnectionState;
  sidebar: ReactNode;
  children: ReactNode;
  mobileSidebarOpen: boolean;
  onToggleSidebar: () => void;
  onCloseSidebar: () => void;
}

export function AppLayout({
  connState,
  sidebar,
  children,
  mobileSidebarOpen,
  onToggleSidebar,
  onCloseSidebar,
}: AppLayoutProps) {
  return (
    <div className="flex h-full flex-col bg-background">
      <Topbar connState={connState} onMenuClick={onToggleSidebar} />

      <div className="flex min-h-0 flex-1">
        {/* Desktop / tablet sidebar */}
        <aside className="hidden w-[250px] shrink-0 border-r border-border md:block">
          {sidebar}
        </aside>

        {/* Mobile drawer */}
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-40 md:hidden">
            <div
              className="animate-fade-in absolute inset-0 bg-black/40"
              onClick={onCloseSidebar}
            />
            <div className="animate-fade-in absolute inset-y-0 left-0 w-[270px] border-r border-border bg-surface shadow-xl">
              <button
                onClick={onCloseSidebar}
                aria-label="Đóng danh sách phòng"
                className="absolute right-3 top-3 rounded-lg p-1.5 text-muted hover:bg-surface-hover hover:text-ink"
              >
                <X size={18} />
              </button>
              {sidebar}
            </div>
          </div>
        )}

        <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      </div>
    </div>
  );
}
