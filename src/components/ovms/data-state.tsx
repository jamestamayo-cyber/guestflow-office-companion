/**
 * The shared loading / error / empty wrapper for data-driven screens.
 *
 * Wrapping a table or chart in <DataState> means every screen gets the same skeleton, the
 * same retryable error panel and the same "nothing here" message, and no screen has to
 * invent its own. All three states come from the store, not props, so they stay consistent
 * with the actual fetch.
 */
import type { ReactNode } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOvms } from "@/lib/ovms/store";

/**
 * Renders its children only when data is present and no error occurred; otherwise renders
 * skeletons (while loading), a retry panel (on error) or a neutral message (when empty).
 * `chart` swaps the skeleton shape for chart-height blocks; `empty` lets the caller say
 * "no rows for this filter" without duplicating markup.
 */
export function DataState({
  children,
  empty = false,
  chart = false,
}: {
  children: ReactNode;
  empty?: boolean;
  chart?: boolean;
}) {
  const { loading, error, retry } = useOvms();
  if (loading)
    return (
      <div aria-busy="true" aria-label="Loading records" className="space-y-3 p-5">
        {Array.from({ length: chart ? 3 : 5 }, (_, i) => (
          <Skeleton key={i} className={chart ? "h-16 w-full" : "h-10 w-full"} />
        ))}
      </div>
    );
  if (error) return <LoadError />;
  if (empty)
    return (
      <div className="flex min-h-40 flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-muted-foreground">
          No visits in this period. Choose another date range.
        </p>
        <Button variant="outline" onClick={retry}>
          <RefreshCw /> Refresh records
        </Button>
      </div>
    );
  return children;
}

// The single error panel: explains that loading failed and offers a retry wired to the
// store's `retry()`, so a transient network failure is recoverable without a reload.
export function LoadError() {
  const { error, retry } = useOvms();
  return (
    <div
      role="alert"
      className="flex min-h-48 flex-col items-center justify-center gap-3 p-6 text-center"
    >
      <AlertCircle className="size-6 text-destructive" />
      <h2 className="font-semibold">Records couldn't be loaded</h2>
      <p className="max-w-lg text-sm text-muted-foreground">{error}</p>
      <Button variant="outline" onClick={retry}>
        <RefreshCw /> Retry
      </Button>
    </div>
  );
}
