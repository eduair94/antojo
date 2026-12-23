import { monthYear } from '@/lib/format';
import type { TopLink } from '@/lib/tops/schema';
import { cn } from '@/lib/utils';

/** The conversations, videos and articles the opinions were read from. */
export function SourceList({ links, className }: { links: readonly TopLink[]; className?: string }) {
  return (
    <ul className={cn('space-y-1', className)}>
      {links.map((link) => (
        <li key={link.url} className="text-sm">
          <a href={link.url} target="_blank" rel="noopener nofollow ugc" className="inline-block py-1.5 text-foreground underline underline-offset-4 hover:text-primary">
            {link.title}
          </a>{' '}
          <span className="text-muted-foreground">
            {link.channel}, {monthYear(`${link.at}T12:00:00Z`)}
          </span>
        </li>
      ))}
    </ul>
  );
}
