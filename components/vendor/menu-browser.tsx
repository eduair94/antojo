'use client';

import { Search } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { GalleryRoot, GalleryThumb, type GalleryPhoto } from '@/components/gallery/photo-gallery';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import { Input } from '@/components/ui/input';
import { track } from '@/lib/analytics';
import { amount, perUnit, price, thumbnail } from '@/lib/format';
import { normalize, slugify } from '@/lib/text';

export interface MenuItem {
  id: string;
  name: string;
  /** Only when it adds something to the name. */
  description: string | null;
  price: number | null;
  originalPrice: number | null;
  image: string | null;
  units?: number | null;
  unitPrice?: number | null;
  /** Restaurants' own menus can price in dollars; the apps always use pesos. */
  currency?: 'UYU' | 'USD';
}

export type MenuSection = [name: string, items: MenuItem[]];

/**
 * A place's menu: jump links per section, a filter box and every dish photo
 * in one gallery (tap a photo, then swipe or use the arrows).
 */
export function MenuBrowser({ vendorId, vendorName, sections }: { vendorId: string; vendorName: string; sections: MenuSection[] }) {
  const [filter, setFilter] = useState('');
  const tracked = useRef(false);

  const { photos, photoIndex } = useMemo(() => {
    const list: GalleryPhoto[] = [];
    const index = new Map<string, number>();
    for (const [, items] of sections) {
      for (const item of items) {
        if (!item.image) continue;
        index.set(item.id, list.length);
        list.push({ src: thumbnail(item.image, 600), alt: `${item.name} en ${vendorName}`, title: item.name, detail: price(item.price) });
      }
    }
    return { photos: list, photoIndex: index };
  }, [sections, vendorName]);

  const needle = normalize(filter.trim());
  const visible = useMemo(
    () =>
      sections
        .map(([name, items]) => [name, needle ? items.filter((item) => normalize(`${item.name} ${item.description ?? ''}`).includes(needle)) : items] as MenuSection)
        .filter(([, items]) => items.length > 0),
    [sections, needle],
  );
  const shown = visible.reduce((sum, [, items]) => sum + items.length, 0);

  return (
    <GalleryRoot photos={photos} label={`Fotos de la carta de ${vendorName}`} context={`menu:${vendorId}`}>
      <div className="sticky top-(--header-h) z-10 -mx-4 mb-4 space-y-3 border-b border-border bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              if (!tracked.current && event.target.value.trim()) {
                tracked.current = true;
                track({ name: 'menu_filter', params: { vendor_id: vendorId } });
              }
            }}
            placeholder="Buscar en la carta"
            aria-label="Buscar en la carta"
            className="pl-9"
          />
        </div>
        {!needle && sections.length > 1 ? (
          // Folded to one line and unfolded on demand: the bar is sticky, so the open list scrolls inside it.
          <nav aria-label="Secciones de la carta">
            <CollapsibleRow label="Secciones de la carta" itemHeight="2rem" closeOnSelect openClassName="max-h-[45vh] overflow-y-auto">
              {sections.map(([name]) => (
                <li key={name} className="max-w-full min-w-0">
                  <a
                    href={`#s-${slugify(name)}`}
                    className="inline-flex h-8 max-w-full items-center rounded-full border border-border bg-card px-3 text-sm hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <span className="truncate">{name}</span>
                  </a>
                </li>
              ))}
            </CollapsibleRow>
          </nav>
        ) : null}
        <p className="sr-only" role="status">
          {needle ? `${shown} productos coinciden` : ''}
        </p>
      </div>

      {visible.length === 0 ? <p className="py-6 text-center text-muted-foreground">Nada en la carta coincide con «{filter}».</p> : null}

      {visible.map(([name, items]) => (
        <section key={name} id={`s-${slugify(name)}`} aria-label={name} className="mb-8 scroll-mt-40">
          <h3 className="mb-2 text-xl font-bold">{name}</h3>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {items.map((item) => {
              const photo = photoIndex.get(item.id);
              // Per-piece prices are in pesos only.
              const unit = item.currency === 'USD' ? null : perUnit(item);
              return (
                <li key={item.id} className="flex items-start gap-3 px-3 py-3 sm:px-4">
                  {photo !== undefined ? (
                    <GalleryThumb index={photo} label={`Ver foto: ${item.name}`} className="size-16 shrink-0 rounded-lg sm:size-20">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={thumbnail(item.image!, 80)} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />
                    </GalleryThumb>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{item.name}</p>
                    {item.description ? <p className="mt-0.5 line-clamp-3 text-sm text-muted-foreground">{item.description}</p> : null}
                  </div>
                  <div className="shrink-0 text-right">
                    {item.originalPrice && item.originalPrice > (item.price ?? 0) ? (
                      <s className="tabular block text-xs text-muted-foreground">{price(item.originalPrice)}</s>
                    ) : null}
                    <span className="tabular font-bold">{amount(item.price, item.currency)}</span>
                    {unit ? <span className="tabular block text-xs text-muted-foreground">{unit}</span> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </GalleryRoot>
  );
}
