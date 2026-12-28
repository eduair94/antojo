/** How much of a list is done, drawn. The words beside it say the same. */
export function ProgressBar({ done, total }: { done: number; total: number }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
      <div className="h-full rounded-full bg-primary" style={{ width: `${total ? Math.round((100 * Math.min(done, total)) / total) : 0}%` }} />
    </div>
  );
}
