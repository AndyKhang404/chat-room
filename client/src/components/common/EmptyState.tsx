import { MessageSquareDashed } from "lucide-react";

interface EmptyStateProps {
  title: string;
  subtitle?: string;
}

export function EmptyState({ title, subtitle }: EmptyStateProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 px-6 py-16 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-light text-primary">
        <MessageSquareDashed size={22} />
      </div>
      <p className="mt-1 text-sm font-semibold text-ink">{title}</p>
      {subtitle && <p className="max-w-xs text-sm text-muted">{subtitle}</p>}
    </div>
  );
}
