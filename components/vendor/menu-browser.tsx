'use client';

import { Search, SmilePlus, X } from 'lucide-react';
import Link from 'next/link';
import { Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import { DietIcon, DietTags, MenuWarning } from '@/components/dish/diet-tags';
import { GalleryRoot, GalleryThumb, type GalleryOrder } from '@/components/gallery/photo-gallery';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import { MenuRateButton } from '@/components/ratings/menu-rate-button';
import { RateLine } from '@/components/ratings/rate-line';
import { RatingResult } from '@/components/ratings/rating-result';
import { ReportButton } from '@/components/report/report-button';
import { DIET_ASK_HINT } from '@/components/search/form-fields';
import { pillClass } from '@/components/search/pill';
import { Input } from '@/components/ui/input';
import { track } from '@/lib/analytics';
import { perUnit, price, thumbnail } from '@/lib/format';
import { dietChoices, dietWords, optionsCount } from '@/lib/diet-pages';
import { filterMenu, menuDiets, menuFavorite, menuGallery, menuTried, shownPrice } from '@/lib/menu';
import { saving } from '@/lib/own-price';
import { toggled } from '@/lib/search';
import type { LineDiets } from '@/lib/taxonomy/diets';
import { DIETS, type DietSlug } from '@/lib/taxonomy/schema';
import { slugify } from '@/lib/text';
import { cn } from '@/lib/utils';
import { DietFromUrl, writeDiets } from './diet-from-url';

export interface MenuItem extends LineDiets {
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
  /** On an app menu: what the place's own menu charges for this line, when it lists it (lib/own-price.ts). */
  ownPrice?: number | null;
  /** On a chain's menu: the lowest and the highest price among its branches, shown instead of `price` (lib/chains.ts). */
  range?: { lowest: number; highest: number };
  /** The dish's page, where its price in other places is (lib/menu.ts `bySection`). */
  compare?: { href: string; label: string } | null;
  /** The name of that dish. */
  dish?: string;
}

export type MenuSection = [name: string, items: MenuItem[]];

/**
 * A place's menu: jump links per section, a filter box and every dish photo
 * in one gallery (tap a line, then swipe or use the arrows). A line with no
 * photo leads to its dish's page instead, so a tap on a line always answers.
 *
 * The bar with the links and the filter sticks under the site header. On
 * phones it is one row: the filter folds into a button beside the links and
 * takes the row while it is in use.
 *
 * A menu with some line of a diet, stated or worth asking, has its diets above the bar, several
 * at once: only the lines that fit all of them. They live in the address
 * (`?dieta=vegetariano,sin-tacc`), so the lists of places by diet open a place
 * with what they promised in view.
 */
export function MenuBrowser({
  vendorId,
  vendorName,
  sections,
  order,
  seller,
  path,
}: {
  vendorId: string;
  vendorName: string;
  sections: MenuSection[];
  /** How to order from the place, offered under each photo; a chain's menu has no one place to order from. */
  order?: GalleryOrder;
  /** Whose lines these are, for a report (lib/reports.ts); absent on a chain's menu, made of several. */
  seller?: string;
  /** The place's page on this site. With `seller`, each line can be rated and saved. */
  path?: string;
}) {
  const [filter, setFilter] = useState('');
  const tracked = useRef(false);
  // Phones only, and only when there are links to share the row with: is the filter box out?
  const foldable = sections.length > 1;
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const wasSearching = useRef(false);

  // The keyboard follows the row: into the box when it opens, back to its button when it closes.
  useEffect(() => {
    if (searching) inputRef.current?.focus();
    else if (wasSearching.current) toggleRef.current?.focus();
    wasSearching.current = searching;
  }, [searching]);

  const closeSearch = () => {
    setFilter('');
    setSearching(false);
  };

  const { photos, photoIndex } = useMemo(() => menuGallery(sections, vendorName), [sections, vendorName]);
  const context = `menu:${vendorId}`;

  const needle = filter.trim();
  const diets = useMemo(() => menuDiets(sections.flatMap(([, items]) => items)), [sections]);
  const [asked, setAsked] = useState<DietSlug[]>([]);
  // A diet no line of this menu states or may be of would leave the page empty: said, not applied.
  const unknown = asked.filter((diet) => !diets.some((row) => row.diet === diet));
  const chosen = useMemo(() => asked.filter((diet) => diets.some((row) => row.diet === diet)), [asked, diets]);
  const gluten = diets.find(({ diet }) => diet === 'sin-tacc');
  const chooseDiet = (diet: DietSlug) => {
    const next = toggled(chosen, diet);
    setAsked(next);
    writeDiets(next);
    if (next.length > 0) track({ name: 'filter_apply', params: { filters: `menu:dieta:${next.join('+')}` } });
  };
  const visible = useMemo(() => filterMenu(sections, { diets: chosen, text: needle }), [sections, chosen, needle]);
  // One line at a time shows its faces.
  const [rating, setRating] = useState<string | null>(null);
  const facesId = useId();
  const favoriteOf = seller && path ? (item: MenuItem) => menuFavorite(item, { seller, name: vendorName, path, order: order?.channels }) : null;
  const shown = visible.reduce((sum, [, items]) => sum + items.length, 0);

  return (
    <GalleryRoot photos={photos} label={`Fotos de la carta de ${vendorName}`} context={context} order={order}>
      <Suspense fallback={null}>
        <DietFromUrl onChange={setAsked} />
      </Suspense>
      {diets.length > 0 ? (
        <div className="mb-3 space-y-2">
          <ul aria-label="Filtrar la carta por dieta" className="flex flex-wrap gap-2">
            {dietChoices([])
              .flatMap((diet) => diets.find((row) => row.diet === diet) ?? [])
              .map(({ diet, count: lines, ask = 0 }) => (
                <li key={diet}>
                  <button type="button" aria-pressed={chosen.includes(diet)} onClick={() => chooseDiet(diet)} className={pillClass(chosen.includes(diet))}>
                    <DietIcon diet={diet} className="size-4 shrink-0" />
                    {DIETS[diet]}
                    <span className="tabular font-normal opacity-80">{optionsCount(lines, ask)}</span>
                  </button>
                </li>
              ))}
          </ul>
          {gluten && chosen.includes('sin-tacc') ? <MenuWarning diet={gluten} /> : null}
          {chosen.length > 0 ? <p className="text-sm text-muted-foreground">{DIET_ASK_HINT}</p> : null}
        </div>
      ) : null}
      {unknown.length > 0 ? (
        <p className="mb-3 rounded-lg bg-muted/60 px-3 py-2 text-sm">Esta carta no dice cuáles son sus opciones {dietWords(unknown)}. Preguntale al local.</p>
      ) : null}
      <div
        className={cn(
          'under-header z-10 -mx-4 mb-4 border-b border-border bg-background/95 px-4 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:space-y-3 md:py-3',
          foldable && 'max-md:flex max-md:items-start max-md:gap-2',
        )}
      >
        <div className={cn('relative', foldable && 'max-md:flex-1', foldable && !searching && 'max-md:hidden')}>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            ref={inputRef}
            type="search"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              if (!tracked.current && event.target.value.trim()) {
                tracked.current = true;
                track({ name: 'menu_filter', params: { vendor_id: vendorId } });
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && searching) closeSearch();
            }}
            placeholder="Buscar en la carta"
            aria-label="Buscar en la carta"
            // The row's own button clears the box on phones: the browser's would sit under it.
            className={cn('pl-9', foldable && 'max-md:pr-10 max-md:[&::-webkit-search-cancel-button]:appearance-none')}
          />
          {foldable ? (
            <button
              type="button"
              onClick={closeSearch}
              aria-label="Cerrar la búsqueda en la carta"
              className="absolute top-0 right-0 inline-flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:hidden"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        {foldable ? (
          // 32 px like the links beside it; the ::before stretches what a thumb can hit to 40 px.
          <button
            ref={toggleRef}
            type="button"
            onClick={() => setSearching(true)}
            aria-label="Buscar en la carta"
            className={cn(
              'relative inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-card transition-colors before:absolute before:-inset-1 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:hidden',
              searching && 'hidden',
            )}
          >
            <Search className="size-4" aria-hidden="true" />
          </button>
        ) : null}
        {!needle && foldable ? (
          // Folded to one line and unfolded on demand: the bar is sticky, so the open list scrolls inside it.
          <nav aria-label="Secciones de la carta" className={cn('max-md:min-w-0 max-md:flex-1', searching && 'max-md:hidden')}>
            <CollapsibleRow label="Secciones de la carta" itemHeight="2rem" closeOnSelect openClassName="max-h-[45vh] overflow-y-auto">
              {visible.map(([name]) => (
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
          {needle || chosen.length > 0 ? `${shown} productos coinciden` : ''}
        </p>
      </div>

      {favoriteOf && visible.length > 0 ? (
        <p className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
          <SmilePlus className="size-5 shrink-0" aria-hidden="true" />
          ¿Ya comiste acá? Tocá la carita de un plato para calificarlo o guardarlo.
        </p>
      ) : null}
      {visible.length === 0 ? (
        <p className="py-6 text-center text-muted-foreground">
          {needle ? `Nada en la carta coincide con «${filter}»` : 'Ningún plato de esta carta parece servir para las dos cosas a la vez'}
          {needle && chosen.length > 0 ? ` entre las opciones ${dietWords(chosen)}` : ''}.
        </p>
      ) : null}

      {visible.map(([name, items]) => (
        <section key={name} id={`s-${slugify(name)}`} aria-label={name} className="mb-8 scroll-mt-[calc(var(--header-h)+4.5rem)] md:scroll-mt-[calc(var(--header-h)+8rem)]">
          <h3 className="mb-2 text-xl font-bold">{name}</h3>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {items.map((item) => {
              const photo = photoIndex.get(item.id);
              // Per-piece prices are in pesos only.
              const unit = item.currency === 'USD' ? null : perUnit(item);
              const saved = item.price != null ? saving({ price: item.price, ownPrice: item.ownPrice }) : null;
              const favorite = favoriteOf?.(item);
              const rated = rating === item.id;
              return (
                <li
                  key={item.id}
                  className={cn('flex flex-wrap items-start gap-x-3 gap-y-3 px-3 py-3 sm:px-4', photo !== undefined && 'relative transition-colors hover:bg-muted/50')}
                >
                  {photo !== undefined ? (
                    <GalleryThumb wholeRow index={photo} label={`Ver foto: ${item.name}`} className="size-16 shrink-0 rounded-lg sm:size-20">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={thumbnail(item.image!, 80)} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />
                    </GalleryThumb>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {photo === undefined && item.compare ? (
                        // Not prefetched: a long menu would ask the server for a hundred dish pages. The ::before makes the thumb's target 40 px tall.
                        <Link
                          href={item.compare.href}
                          prefetch={false}
                          onClick={() => track({ name: 'dish_compare', params: { context, from: 'line' } })}
                          className="relative inline-block rounded-sm underline decoration-border underline-offset-4 before:absolute before:inset-x-0 before:-inset-y-2 hover:decoration-current focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                        >
                          {item.name}
                          <span className="sr-only">. {item.compare.label}</span>
                        </Link>
                      ) : (
                        item.name
                      )}
                    </p>
                    {item.description ? <p className="mt-0.5 line-clamp-3 text-sm text-muted-foreground">{item.description}</p> : null}
                    {item.diets || item.ask ? (
                      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                        <DietTags line={item} />
                      </p>
                    ) : null}
                    {favorite ? <RatingResult line={favorite.id} className="mt-1" /> : null}
                  </div>
                  <div className="shrink-0 text-right">
                    {item.originalPrice && item.originalPrice > (item.price ?? 0) ? (
                      <s className="tabular block text-xs text-muted-foreground">{price(item.originalPrice)}</s>
                    ) : null}
                    <span className="tabular font-bold">{shownPrice(item)}</span>
                    {unit ? <span className="tabular block text-xs text-muted-foreground">{unit}</span> : null}
                    {item.ownPrice != null ? (
                      <span className={cn('tabular block text-xs', saved ? 'font-medium text-primary' : 'text-muted-foreground')}>
                        {saved ? `En su carta ${price(item.ownPrice)} (${price(saved.amount)} menos)` : `En su carta ${price(item.ownPrice)}`}
                      </span>
                    ) : null}
                  </div>
                  {favorite ? (
                    <MenuRateButton line={favorite.id} name={item.name} open={rated} controls={`${facesId}-faces`} onClick={() => setRating(rated ? null : item.id)} />
                  ) : null}
                  {favorite && rated ? (
                    // Above the row's stretched photo button.
                    <div id={`${facesId}-faces`} className="relative z-1 w-full cursor-default animate-in rounded-xl bg-muted p-3 duration-200 fade-in-0 slide-in-from-top-1">
                      <RateLine favorite={favorite} tried={menuTried(item)} from="menu" className="md:grid md:grid-cols-[auto_minmax(0,28rem)_1fr] md:items-center md:gap-4" />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {seller ? <ReportButton target={{ kind: 'menu', seller, place: vendorName, sections }} label="Reportar un error de esta carta" /> : null}
    </GalleryRoot>
  );
}
