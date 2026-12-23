import { PlaceLogo } from '@/components/place/place-logo';
import type { TopEntry } from '@/lib/tops/schema';
import { cn } from '@/lib/utils';

/** A business's logo, or its initial when it has none. Decorative: its name goes beside it. */
export function EntryMark({ entry, size = 'small' }: { entry: Pick<TopEntry, 'logo' | 'name'>; size?: 'tiny' | 'small' }) {
  if (entry.logo) return <PlaceLogo src={entry.logo} size={size} />;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center border border-border bg-secondary font-bold text-secondary-foreground',
        size === 'tiny' ? 'size-8 rounded-md sm:size-12 sm:rounded-lg sm:text-lg' : 'size-12 rounded-lg text-lg',
      )}
    >
      {entry.name.replace(/^(el|la|los|las|lo de) /i, '')[0]?.toUpperCase()}
    </span>
  );
}
