import { thumbnail } from '@/lib/format';
import { cn } from '@/lib/utils';

const SIZES = { small: { px: 48, className: 'size-12 rounded-lg' }, large: { px: 72, className: 'size-16 rounded-xl sm:size-[72px]' } } as const;

/** The place's logo beside its name; decorative, the name says it. Served as-is by its source (no host image quota). */
export function PlaceLogo({ src, size = 'large' }: { src: string; size?: keyof typeof SIZES }) {
  const { px, className } = SIZES[size];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={thumbnail(src, px)}
      alt=""
      width={px}
      height={px}
      loading={size === 'small' ? 'lazy' : undefined}
      referrerPolicy="no-referrer"
      className={cn('shrink-0 border border-border bg-muted object-cover', className)}
    />
  );
}
