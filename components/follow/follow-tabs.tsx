import Link from 'next/link';
import { FOLLOWS_PATH } from '@/lib/follow/ids';
import { cn } from '@/lib/utils';

const TABS = [
  { href: '/favoritos', label: 'Favoritos' },
  { href: FOLLOWS_PATH, label: 'Avisos' },
] as const;

/** What the visitor saved and what they follow are one place with two pages. */
export function FollowTabs({ current }: { current: (typeof TABS)[number]['href'] }) {
  return (
    <nav aria-label="Lo tuyo" className="mb-6 inline-flex rounded-full border border-border bg-card p-1">
      {TABS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={href === current ? 'page' : undefined}
          className={cn(
            'inline-flex h-10 items-center rounded-full px-5 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
            href === current ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
