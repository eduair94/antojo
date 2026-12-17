'use client';

import { usePathname } from 'next/navigation';
import { SearchBox } from './search-box';

/** The header's search, left out on /buscar, whose own search box (with the filters) takes its place. */
export function HeaderSearch({ className }: { className?: string }) {
  const pathname = usePathname();
  if (pathname === '/buscar') return <div className={className} aria-hidden="true" />;
  return <SearchBox className={className} />;
}
