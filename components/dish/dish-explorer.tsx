'use client';

import { X } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useId, useMemo, useState } from 'react';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import { LoadMore } from '@/components/layout/load-more';
import { EASE_OUT } from '@/components/motion/reveal';
import { pillClass } from '@/components/search/pill';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import {
  EMPTY_FILTERS,
  EXPLORER_CHANNELS,
  EXPLORER_KINDS,
  EXPLORER_RARITIES,
  EXPLORER_SORTS,
  explorerChips,
  explorerFacets,
  explorerQuery,
  filterDishes,
  parseExplorer,
  withoutFilters,
  type ExplorerDish,
  type ExplorerFacet,
  type ExplorerFilters,
  type ExplorerSort,
} from '@/lib/dish-filter';
import { count } from '@/lib/format';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { cn } from '@/lib/utils';
import { DishCard } from './dish-card';
import { CHANNEL_ICON } from './dish-channels';
import { ExplorerFilterSheet } from './explorer-filter-sheet';

const PAGE = 24;

/** A quick filter as a pill: on or off. */
function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn(pillClass(active), 'shrink-0 whitespace-nowrap')}>
      {children}
    </button>
  );
}

/**
 * A long dish list with filters, for pages that already hold every dish
 * (exotic, a category, a cuisine, the drinks). The dishes are what matters,
 * so the controls are one line (the "Filtros" button and the order)
 * and every filter waits in a panel (`ExplorerFilterSheet`); what is chosen
 * shows as one line of removable chips. From `xl` the short choices (dishes or
 * drinks, rarity, how to get it) are also pills beside the button.
 * The server renders the first cards of the unfiltered list (indexable,
 * works without JavaScript); filters run in the browser and mirror into the
 * URL query, and the rest of the cards load as the visitor scrolls.
 */
export function DishExplorer({
  dishes,
  fallbackSort,
  hide,
  priorityCount = 4,
  headingLevel = 'h3',
  noun = 'platos',
}: {
  dishes: ExplorerDish[];
  fallbackSort: ExplorerSort;
  /** Facets that make no sense on this page (the cuisine page hides cuisine). */
  hide?: ExplorerFacet[];
  priorityCount?: number;
  headingLevel?: 'h2' | 'h3';
  /** What the list holds, plural ("platos", "bebidas", "platos y bebidas"). */
  noun?: string;
}) {
  const [filters, setFilters] = useState<ExplorerFilters>(EMPTY_FILTERS);
  // State, not a ref: the URL is written only after the link's filters are in place (React's dev double mount ran the writer first and wiped them).
  const [loaded, setLoaded] = useState(false);
  const id = useId();

  // Filters from a shared link apply once the page is interactive; the first render matches the server's.
  useEffect(() => {
    setFilters(parseExplorer(new URLSearchParams(window.location.search)));
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const { pathname } = window.location;
    const query = explorerQuery(filters);
    const write = () => {
      // Back to another page fires this too, before the list goes away: that URL is not ours.
      if (window.location.pathname === pathname) window.history.replaceState(window.history.state, '', query ? `?${query}` : pathname);
    };
    write();
    // Closing the panel goes back to the entry from before it opened, whose URL lacks what was chosen inside.
    window.addEventListener('popstate', write);
    return () => window.removeEventListener('popstate', write);
  }, [filters, loaded]);

  const results = useMemo(() => filterDishes(dishes, filters, fallbackSort), [dishes, filters, fallbackSort]);
  const { shown, more, sentinelRef } = useProgressiveList(results.length, { page: PAGE, view: explorerQuery(filters) });
  const facets = useMemo(() => explorerFacets(dishes, hide), [dishes, hide]);

  const update = (patch: Partial<ExplorerFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
  };
  const clear = () => setFilters(withoutFilters);
  const chips = explorerChips(filters);
  const cards = results.slice(0, shown);

  return (
    <div>
      <div role="search" aria-label={`Filtrar ${noun}`} className="mb-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <ExplorerFilterSheet filters={filters} facets={facets} total={results.length} update={update} clear={clear} />
          <div role="group" aria-label="Filtros rápidos" className="hidden flex-wrap gap-2 xl:flex">
            {facets.kinds.map((value) => (
              <Pill
                key={value}
                active={filters.que === value}
                // Dishes only: a kind of drink chosen before no longer applies.
                onClick={() => update(filters.que === value ? { que: undefined } : { que: value, bebida: value === 'platos' ? [] : filters.bebida })}
              >
                {EXPLORER_KINDS[value]}
              </Pill>
            ))}
            {facets.rarities.map((value) => (
              <Pill key={value} active={filters.rareza === value} onClick={() => update({ rareza: filters.rareza === value ? undefined : value })}>
                {EXPLORER_RARITIES[value]}
              </Pill>
            ))}
            {facets.channels.map((value) => {
              const Icon = CHANNEL_ICON[value];
              return (
                <Pill key={value} active={filters.pedir === value} onClick={() => update({ pedir: filters.pedir === value ? undefined : value })}>
                  <Icon className="size-4" aria-hidden="true" />
                  {EXPLORER_CHANNELS[value]}
                </Pill>
              );
            })}
          </div>
          <div className="min-w-0 flex-1 sm:flex-none xl:ml-auto">
            <label className="sr-only" htmlFor={`${id}-orden`}>
              Orden
            </label>
            <NativeSelect id={`${id}-orden`} value={filters.orden ?? fallbackSort} onChange={(event) => update({ orden: event.target.value as ExplorerSort })}>
              {(Object.keys(EXPLORER_SORTS) as ExplorerSort[]).map((key) => (
                <option key={key} value={key}>
                  {EXPLORER_SORTS[key]}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>

        {chips.length > 0 ? (
          <CollapsibleRow label="Filtros aplicados" className={chips.every((chip) => chip.quick) ? 'xl:hidden' : undefined}>
            {chips.map((chip) => (
              <li key={chip.key} className={chip.quick ? 'xl:hidden' : undefined}>
                <Button variant="secondary" className="rounded-full" onClick={() => update(chip.remove)}>
                  {chip.label}
                  <X aria-hidden="true" />
                  <span className="sr-only">(quitar filtro)</span>
                </Button>
              </li>
            ))}
          </CollapsibleRow>
        ) : null}

        <p className="tabular text-sm text-muted-foreground" aria-live="polite">
          {results.length === dishes.length ? `${count(dishes.length)} ${noun}` : `${count(results.length)} de ${count(dishes.length)} ${noun}`}
        </p>
      </div>

      {results.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/50 px-4 py-8 text-center text-muted-foreground">
          <p>Nada cumple todos esos filtros.</p>
          <Button variant="outline" className="mt-3" onClick={clear}>
            Quitar filtros
          </Button>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          <AnimatePresence initial={false} mode="popLayout">
            {cards.map((dish, index) => (
              <m.li
                key={dish.slug}
                layout="position"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.22, ease: EASE_OUT }}
              >
                <DishCard dish={dish} headingLevel={headingLevel} priority={index < priorityCount} />
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <LoadMore sentinelRef={sentinelRef} shown={shown} total={results.length} batch={PAGE} onMore={more} noun={noun} />
    </div>
  );
}
