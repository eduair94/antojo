import { cn } from '@/lib/utils';

/** Look of a toggle pill above the results (quick filters, delivery address). */
export function pillClass(active: boolean): string {
  return cn(
    'inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
    active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:border-primary/40 hover:bg-muted',
  );
}
