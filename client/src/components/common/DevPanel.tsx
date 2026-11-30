import { useEffect, useState } from "react";
import { FlaskConical } from "lucide-react";
import { IS_LOCAL_BACKEND, socketClient } from "../../services";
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

interface ServerFaultState {
  failWrites: number;
  dropAcks: number;
  failUploads: number;
}

function ServerDevPanel() {
  const [open, setOpen] = useState(false);
  const [offline, setOffline] = useState(false);
  const [faults, setFaults] = useState<ServerFaultState>({
    failWrites: 0,
    dropAcks: 0,
    failUploads: 0,
  });

  const refreshFaults = () => {
    fetch("/api/dev/faults")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ServerFaultState | null) => {
        if (data) setFaults(data);
      })
      .catch(() => undefined);
  };

  useEffect(() => {
    if (open) refreshFaults();
  }, [open]);

  const patchFault = async (patch: Partial<ServerFaultState>) => {
    try {
      const res = await fetch("/api/dev/faults", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        setFaults((await res.json()) as ServerFaultState);
      }
    } catch {
      // ignore if DEV_FAULTS is disabled
    }
  };

  const toggleOffline = (next: boolean) => {
    setOffline(next);
    if (next) socketClient.disconnect();
    else socketClient.connect();
  };

  return (
    <div className="fixed bottom-4 left-4 z-40">
      {open ? (
        <div className="w-64 rounded-xl border border-warning/40 bg-surface p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-warning">
              <FlaskConical size={14} /> Dev faults (server)
            </span>
            <button
              onClick={() => setOpen(false)}
              className="text-xs text-muted hover:text-ink"
            >
              Thu gọn
            </button>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1.5 text-sm text-ink hover:bg-surface-hover">
            <input
              type="checkbox"
              checked={offline}
              onChange={(e) => toggleOffline(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Ngắt Socket.IO client
          </label>

          <div className="mt-2 space-y-1.5 text-xs">
            <button
              type="button"
              onClick={() => void patchFault({ failWrites: 1 })}
              className="flex w-full items-center justify-between rounded-lg border border-border px-2.5 py-1.5 text-left text-ink hover:bg-surface-hover"
            >
              <span>Lỗi ghi DB (1 lần)</span>
              <span className="font-mono text-muted">{faults.failWrites}</span>
            </button>
            <button
              type="button"
              onClick={() => void patchFault({ dropAcks: 1 })}
              className="flex w-full items-center justify-between rounded-lg border border-border px-2.5 py-1.5 text-left text-ink hover:bg-surface-hover"
            >
              <span>Mất ack sau khi lưu (1 lần)</span>
              <span className="font-mono text-muted">{faults.dropAcks}</span>
            </button>
            <button
              type="button"
              onClick={() => void patchFault({ failUploads: 1 })}
              className="flex w-full items-center justify-between rounded-lg border border-border px-2.5 py-1.5 text-left text-ink hover:bg-surface-hover"
            >
              <span>Lỗi upload ảnh (1 lần)</span>
              <span className="font-mono text-muted">{faults.failUploads}</span>
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-snug text-muted">
            Kích hoạt sự cố thật trên server (cần DEV_FAULTS=1).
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

/**
 * Panel giả lập sự cố — chỉ render khi import.meta.env.DEV.
 * Tự chuyển giữa stub local và /api/dev/faults trên server thật.
 */
export function DevPanel() {
  if (!IS_LOCAL_BACKEND) {
    return <ServerDevPanel />;
  }
  return <LocalDevPanel />;
}

function LocalDevPanel() {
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
