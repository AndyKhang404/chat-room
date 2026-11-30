import { useEffect, useRef, useState } from "react";
import { FlaskConical } from "lucide-react";
import {
  getDevFlags,
  setDevFlag,
  subscribeDevFlags,
  type DevFlags,
} from "../../services/local/devFlags";

const LABELS: Record<keyof DevFlags, string> = {
  offline: "Giả lập mất kết nối",
  failSend: "Giả lập lỗi gửi",
  failUpload: "Giả lập lỗi upload",
  slow: "Mạng chậm",
};

/**
 * Dropdown giả lập sự cố — CHỈ dùng để test UI states ở giai đoạn local,
 * chỉ render khi import.meta.env.DEV, sẽ bị loại bỏ cùng stub ở giai đoạn 2.
 * Đặt trong Topbar (tránh đè lên nội dung chat như bản fixed trước).
 */
export function DevPanel() {
  const [flags, setFlags] = useState<DevFlags>(getDevFlags);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => subscribeDevFlags(setFlags), []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const activeCount = Object.values(flags).filter(Boolean).length;

  return (
    <div ref={rootRef} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Mở dev toggles (giả lập sự cố)"
        aria-expanded={open}
        title="Dev toggles (stub)"
        className={`relative rounded-lg border p-2 transition-colors ${
          activeCount > 0
            ? "border-warning/50 text-warning"
            : "border-border text-muted hover:bg-surface-hover hover:text-ink"
        }`}
      >
        <FlaskConical size={17} />
        {activeCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-warning text-[9px] font-bold text-white">
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        <div className="animate-toast-in absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-warning/40 bg-surface p-3 shadow-lg">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-warning">
            <FlaskConical size={14} /> Dev toggles (stub)
          </p>
          {(Object.keys(LABELS) as (keyof DevFlags)[]).map((key) => (
            <label
              key={key}
              className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1.5 text-sm text-ink hover:bg-surface-hover"
            >
              <input
                type="checkbox"
                checked={flags[key]}
                onChange={(e) => setDevFlag(key, e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              {LABELS[key]}
            </label>
          ))}
          <p className="mt-2 text-[11px] leading-snug text-muted">
            Mô phỏng sự cố phía &quot;server&quot; local để kiểm tra UI states.
          </p>
        </div>
      )}
    </div>
  );
}
