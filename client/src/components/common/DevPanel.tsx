import { useEffect, useState } from "react";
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
 * Panel giả lập sự cố — CHỈ dùng để test UI states ở giai đoạn local,
 * chỉ render khi import.meta.env.DEV, sẽ bị loại bỏ cùng stub ở giai đoạn 2.
 */
export function DevPanel() {
  const [flags, setFlags] = useState<DevFlags>(getDevFlags);
  const [open, setOpen] = useState(false);

  useEffect(() => subscribeDevFlags(setFlags), []);

  return (
    <div className="fixed bottom-4 left-4 z-40">
      {open ? (
        <div className="w-60 rounded-xl border border-warning/40 bg-surface p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-warning">
              <FlaskConical size={14} /> Dev toggles (stub)
            </span>
            <button
              onClick={() => setOpen(false)}
              className="text-xs text-muted hover:text-ink"
            >
              Thu gọn
            </button>
          </div>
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
      ) : (
        <button
          onClick={() => setOpen(true)}
          aria-label="Mở dev toggles"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-warning/40 bg-surface text-warning shadow-md transition-transform hover:scale-105"
        >
          <FlaskConical size={16} />
        </button>
      )}
    </div>
  );
}
