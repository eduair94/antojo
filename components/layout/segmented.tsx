import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Two or three ways of looking at the same thing, side by side: icons on phones, with their words from `sm`. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; icon: LucideIcon }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('inline-flex shrink-0 rounded-lg border border-border bg-background p-0.5', className)}>
      {options.map(({ value: key, label: words, icon: Icon }) => {
        const on = key === value;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(key)}
            className={cn(
              'inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              on ? 'bg-secondary text-secondary-foreground shadow-xs' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">{words}</span>
          </button>
        );
      })}
    </div>
  );
}
