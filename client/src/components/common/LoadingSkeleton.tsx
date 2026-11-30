export function LoadingSkeleton() {
  return (
    <div className="flex flex-col gap-5 px-5 py-6" aria-label="Đang tải">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-start gap-3">
          <div className="skeleton h-9 w-9 shrink-0 rounded-full" />
          <div className="flex-1">
            <div className="skeleton h-3.5 w-32 rounded-md" />
            <div
              className="skeleton mt-2 h-3 rounded-md"
              style={{ width: `${72 - i * 12}%` }}
            />
            <div
              className="skeleton mt-1.5 h-3 rounded-md"
              style={{ width: `${45 + i * 7}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
