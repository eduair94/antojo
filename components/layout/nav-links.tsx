'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { NAV, isCurrent } from './nav';

/** Header navigation with the current section marked. */
export function NavLinks() {
  const pathname = usePathname();
  return (
    <ul className="flex items-center gap-1">
      {NAV.map((item) => {
        const current = isCurrent(pathname, item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={current ? 'page' : undefined}
              className={cn(
                'rounded-md px-2 py-2 xl:px-3 text-sm font-medium transition-colors hover:bg-muted hover:text-foreground',
                current ? 'bg-muted text-foreground' : 'text-foreground/80',
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
