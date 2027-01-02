'use client';

import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** One question about the visitor that is the button itself, above a list that should start on the first screen. */
export function AskLine({
  icon,
  title,
  children,
  half = false,
  onClick,
  className,
}: {
  icon: ReactNode;
  title: string;
  children: string;
  /** It shares its line with another one: a phone only has room for the title, and the rest stays for screen readers. */
  half?: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      className={cn(
        'flex min-h-11 w-full min-w-0 items-center gap-2 rounded-xl border border-gilt/60 bg-gilt/10 px-3 py-2 text-left text-sm transition-colors outline-none hover:bg-gilt/20 focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-base [&>svg]:size-5 [&>svg]:shrink-0',
        className,
      )}
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span className="font-semibold">{title}</span> <span className={cn(half && 'max-md:sr-only')}>{children}</span>
      </span>
      <ChevronRight className={cn('text-muted-foreground', half && 'max-md:hidden')} aria-hidden="true" />
    </button>
  );
}
