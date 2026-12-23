import Link from 'next/link';
import { topPath, type Top } from '@/lib/tops';
import type { TopView } from '@/lib/tops/schema';
import { cn } from '@/lib/utils';

const VIEWS: Record<TopView, string> = { gente: 'Lo que se comenta', fuentes: 'Todas las fuentes' };

/** Switches between the two rankings of a food. Links, not a control: each has its own page to share. */
export function ViewSwitch({ top, view }: { top: Top; view: TopView }) {
  return (
    <nav aria-label="Qué opiniones cuentan" className="flex w-full max-w-md rounded-lg border border-border bg-background p-0.5">
      {(Object.keys(VIEWS) as TopView[]).map((key) => (
        <Link
          key={key}
          href={topPath(top, { view: key })}
          scroll={false}
          aria-current={key === view ? 'page' : undefined}
          className={cn(
            'inline-flex min-h-11 flex-1 items-center justify-center rounded-md px-3 text-center text-sm leading-tight font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
            key === view ? 'bg-secondary text-secondary-foreground shadow-xs' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          {VIEWS[key]}
        </Link>
      ))}
    </nav>
  );
}
