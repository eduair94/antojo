import Image from 'next/image';
import Link from 'next/link';
import { RevealItem } from '@/components/motion/reveal';
import { ChipList, type Chip } from './chip-list';

export interface PictureChip extends Chip {
  /** A painted cutout without a background (lib/og/illustrations.ts). */
  image: string;
}

/**
 * Kinds of food or cuisines as tiles with their painted picture, like the
 * categories of the delivery apps: the first `tiles` with a picture of their
 * own, and the rest as pills below. 12 fills the rows at every width. `unit`
 * is what `meta` counts, said on the tiles ("451 platos").
 */
export function PictureTiles({ items, label, unit, tiles = 12 }: { items: PictureChip[]; label: string; unit: string; tiles?: number }) {
  const pictures = new Set<string>();
  const shown: PictureChip[] = [];
  const rest: PictureChip[] = [];
  for (const item of items) {
    // Two tiles with the same hamburger look like a mistake.
    const fits = shown.length < tiles && !pictures.has(item.image);
    (fits ? shown : rest).push(item);
    if (fits) pictures.add(item.image);
  }
  return (
    <div className="space-y-4">
      <ul aria-label={label} className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 sm:gap-4 lg:grid-cols-6">
        {shown.map((item, index) => (
          <RevealItem key={item.href} index={index} className="flex min-w-0">
            <Link
              href={item.href}
              rel={item.thin ? 'nofollow' : undefined}
              className="group/tile flex w-full min-w-0 flex-col items-center gap-2 rounded-2xl text-center outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="relative aspect-[5/4] w-full overflow-hidden rounded-2xl bg-secondary transition-colors duration-200 group-hover/tile:bg-gilt/30">
                <Image
                  src={item.image}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 170px, (min-width: 640px) 22vw, 28vw"
                  className="object-contain p-2 transition-transform duration-300 sm:p-3 group-hover/tile:scale-110 group-hover/tile:-rotate-2 group-active/tile:scale-100"
                />
              </span>
              <span className="w-full text-sm leading-tight font-semibold text-balance">
                {item.label}
                {item.meta ? (
                  <span className="tabular block text-xs font-normal text-muted-foreground">
                    {item.meta} {unit}
                  </span>
                ) : null}
              </span>
            </Link>
          </RevealItem>
        ))}
      </ul>
      {rest.length > 0 ? <ChipList items={rest} label={`${label}: más opciones`} rows={2} /> : null}
    </div>
  );
}
