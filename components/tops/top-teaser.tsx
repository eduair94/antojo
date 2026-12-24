import { Trophy } from 'lucide-react';
import Link from 'next/link';
import { topPath, type Top } from '@/lib/tops';

/** On a dish page: the ranking of who makes it best, with its first three. */
export function TopTeaser({ top }: { top: Top }) {
  return (
    <Link
      href={topPath(top)}
      className="flex max-w-xl items-center gap-3 rounded-xl border border-gilt/50 bg-gilt/10 p-3 transition-colors hover:bg-gilt/20 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <Trophy className="size-6 shrink-0 text-ember" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block font-semibold">
          {top.title}, {top.carta ? 'según las cartas' : 'según la gente'}
        </span>
        <span className="block text-sm text-muted-foreground">
          {top.list.entries
            .slice(0, 3)
            .map(({ name }, index) => `${index + 1}. ${name}`)
            .join(' · ')}
        </span>
      </span>
    </Link>
  );
}
