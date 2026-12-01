/** A placeholder block with a slow gold sheen while data loads. Size it with classes. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

/** Whole-page placeholder in the shape of a masthead and a few rows, for pages that load before they can draw. */
export function PageSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="space-y-6">
      <div className="space-y-3">
        <Skeleton className="h-3 w-32 rounded-full" />
        <Skeleton className="h-12 w-2/3 rounded-2xl sm:w-1/2" />
        <Skeleton className="h-4 w-1/2 rounded-full sm:w-1/3" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: rows * 2 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-[22px]" />
        ))}
      </div>
    </div>
  );
}
