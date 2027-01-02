import { ChevronRight, Trophy } from 'lucide-react';
import Link from 'next/link';
import { topPath, type Top } from '@/lib/tops';
import { cn } from '@/lib/utils';

/** On a dish page: the ranking of who makes it best, with its first three. */
export function TopTeaser({ top, className }: { top: Top; className?: string }) {
  return (
    <Link
      href={topPath(top)}
      className={cn(
        'flex items-center gap-2 rounded-xl sm:gap-3 border border-gilt/50 bg-gilt/10 px-3 py-2 transition-colors hover:bg-gilt/20 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        className,
      )}
    >
      <Trophy className="size-6 shrink-0 text-ember" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">
          {top.title}, {top.carta ? 'según las cartas' : 'según la gente'}
        </span>
        <span className="block text-sm text-muted-foreground max-sm:truncate">
          {top.list.entries
            .slice(0, 3)
            .map(({ name }, index) => `${index + 1}. ${name}`)
            .join(' · ')}
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}
