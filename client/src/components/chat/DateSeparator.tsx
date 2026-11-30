import { isSameDay } from "../../utils/date";

interface DateSeparatorProps {
  timestamp: number;
}

function label(timestamp: number): string {
  const dayMs = 24 * 60 * 60 * 1000;
  const now = Date.now();
  if (isSameDay(timestamp, now)) return "Hôm nay";
  if (isSameDay(timestamp, now - dayMs)) return "Hôm qua";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(timestamp);
}

export function DateSeparator({ timestamp }: DateSeparatorProps) {
  return (
    <div className="flex items-center gap-3 px-5 py-2" aria-hidden="true">
      <div className="h-px flex-1 bg-border" />
      <span className="rounded-full border border-border bg-surface px-3 py-0.5 text-[11px] font-semibold text-muted">
        {label(timestamp)}
      </span>
      <div className="h-px flex-1 bg-border" />
    </div>
  );
}
