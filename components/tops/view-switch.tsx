import Link from 'next/link';
import { topPath, type Top } from '@/lib/tops';
import type { TopView } from '@/lib/tops/schema';
import { cn } from '@/lib/utils';

const VIEWS: Record<TopView, string> = { gente: 'Lo que se comenta', fuentes: 'Todas las fuentes' };

interface SwitchLink {
  href: string;
  label: string;
  current: boolean;
}

/** Switches between the two rankings of a food. */
export const ViewSwitch = ({ top, view }: { top: Top; view: TopView }) => (
  <TopSwitch
    label="Qué opiniones cuentan"
    links={(Object.keys(VIEWS) as TopView[]).map((key) => ({ href: topPath(top, { view: key }), label: VIEWS[key], current: key === view }))}
  />
);

/** Between the places and the dishes of a diet. */
export function PairSwitch({ top, pair }: { top: Top; pair: Top }) {
  const places = top.carta?.ranks ? pair : top;
  const dishes = top.carta?.ranks ? top : pair;
  return (
    <TopSwitch
      label="Qué comparar"
      links={[
        { href: topPath(places), label: 'Lugares', current: places === top },
        { href: topPath(dishes), label: 'Platos', current: dishes === top },
      ]}
    />
  );
}

/** Links, not a control: each ranking has its own page to share. */
function TopSwitch({ label, links }: { label: string; links: readonly SwitchLink[] }) {
  return (
    <nav aria-label={label} className="flex w-full max-w-md rounded-lg border border-border bg-background p-0.5">
      {links.map(({ href, label: text, current }) => (
        <Link
          key={href}
          href={href}
          scroll={false}
          aria-current={current ? 'page' : undefined}
          className={cn(
            'inline-flex min-h-11 flex-1 items-center justify-center rounded-md px-3 text-center text-sm leading-tight font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
            current ? 'bg-secondary text-secondary-foreground shadow-xs' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          {text}
        </Link>
      ))}
    </nav>
  );
}
