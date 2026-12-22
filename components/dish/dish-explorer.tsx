'use client';

import { Bike, SlidersHorizontal, Store, X } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useId, useMemo, useState } from 'react';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import { LoadMore } from '@/components/layout/load-more';
import { EASE_OUT } from '@/components/motion/reveal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import {
  EMPTY_FILTERS,
  EXPLORER_CHANNELS,
  EXPLORER_KINDS,
  EXPLORER_RARITIES,
  EXPLORER_SORTS,
  activeExplorerCount,
  advancedExplorerCount,
  channelChoices,
  explorerQuery,
  facetValues,
  filterDishes,
  parseExplorer,
  type ExplorerChannel,
  type ExplorerDish,
  type ExplorerFilters,
  type ExplorerKind,
  type ExplorerRarity,
  type ExplorerSort,
} from '@/lib/dish-filter';
import { count } from '@/lib/format';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { MultiSelect } from '@/components/search/multi-select';
import { CATEGORIES, CUISINES, DIETS, DIET_SLUGS, DRINK_TYPES, NON_DISH_CATEGORIES, type CategorySlug, type CuisineSlug, type DrinkTypeSlug } from '@/lib/taxonomy/schema';
import { cn } from '@/lib/utils';
import { DishCard } from './dish-card';

const PAGE = 24;

/** Same icons as on the cards (DishChannels). */
const CHANNEL_ICON: Record<ExplorerChannel, typeof Bike> = { delivery: Bike, fuera: Store };

type Facet = 'cocina' | 'cat' | 'rareza' | 'bebida';

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:border-primary/40 hover:bg-muted',
      )}
    >
      {children}
    </button>
  );
}

/**
 * A long dish list with filters, for pages that already hold every dish
 * (exotic, a category, a cuisine, the drinks). Dishes or drinks (when the
 * list holds both), kind of drink (when it holds drinks), cuisine, rarity,
 * how to get it (delivered, off PedidosYa) and order are always in view; kind
 * of drink, cuisine and type of food take several values each, folded in one
 * list (`MultiSelect`); type of food, diet, price and photo wait behind
 * "Filtros avanzados".
 * The server renders the first cards of the unfiltered list (indexable,
 * works without JavaScript); filters run in the browser and mirror into the
 * URL query, and the rest of the cards load as the visitor scrolls.
 */
export function DishExplorer({
  dishes,
  fallbackSort,
  hide = [],
  priorityCount = 4,
  headingLevel = 'h3',
  noun = 'platos',
}: {
  dishes: ExplorerDish[];
  fallbackSort: ExplorerSort;
  /** Facets that make no sense on this page (the cuisine page hides cuisine). */
  hide?: Facet[];
  priorityCount?: number;
  headingLevel?: 'h2' | 'h3';
  /** What the list holds, plural ("platos", "bebidas", "platos y bebidas"). */
  noun?: string;
}) {
  const [filters, setFilters] = useState<ExplorerFilters>(EMPTY_FILTERS);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  // State, not a ref: the URL is written only after the link's filters are in place (React's dev double mount ran the writer first and wiped them).
  const [loaded, setLoaded] = useState(false);
  const panelId = useId();

  // Filters from a shared link apply once the page is interactive; the first render matches the server's.
  useEffect(() => {
    const initial = parseExplorer(new URLSearchParams(window.location.search));
    setFilters(initial);
    if (advancedExplorerCount(initial) > 0) setAdvancedOpen(true);
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const query = explorerQuery(filters);
    window.history.replaceState(window.history.state, '', query ? `?${query}` : window.location.pathname);
  }, [filters, loaded]);

  const results = useMemo(() => filterDishes(dishes, filters, fallbackSort), [dishes, filters, fallbackSort]);
  const { shown, more, sentinelRef } = useProgressiveList(results.length, { page: PAGE, view: explorerQuery(filters) });
  const cuisines = useMemo(
    () =>
      facetValues(
        dishes.filter((dish) => dish.drinkType === null),
        'cuisine',
      ),
    [dishes],
  );
  const categories = useMemo(() => facetValues(dishes, 'category').filter(({ value }) => !NON_DISH_CATEGORIES.has(value)), [dishes]);
  const drinkTypes = useMemo(() => facetValues(dishes, 'drinkType'), [dishes]);
  const mixed = drinkTypes.length > 0 && dishes.some((dish) => dish.drinkType === null);
  const showDrinkTypes = !hide.includes('bebida') && drinkTypes.length > 1 && filters.que !== 'platos';
  const showCuisines = !hide.includes('cocina') && cuisines.length > 1 && filters.que !== 'bebidas';
  const rarities = useMemo(() => (Object.keys(EXPLORER_RARITIES) as ExplorerRarity[]).filter((value) => dishes.some((dish) => dish.rarity === Number(value))), [dishes]);
  const channels = useMemo(() => channelChoices(dishes), [dishes]);

  const update = (patch: Partial<ExplorerFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
  };
  const advanced = advancedExplorerCount(filters);
  const active = activeExplorerCount(filters);
  const cards = results.slice(0, shown);

  return (
    <div>
      <div role="search" aria-label={`Filtrar ${noun}`} className="mb-6 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant={advancedOpen ? 'secondary' : 'outline'} aria-expanded={advancedOpen} aria-controls={panelId} onClick={() => setAdvancedOpen((open) => !open)}>
            <SlidersHorizontal aria-hidden="true" />
            Filtros avanzados
            {advanced > 0 ? <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{advanced}</span> : null}
          </Button>
          <label className="sr-only" htmlFor={`${panelId}-orden`}>
            Orden
          </label>
          <NativeSelect
            id={`${panelId}-orden`}
            className="w-auto"
            value={filters.orden ?? fallbackSort}
            onChange={(event) => update({ orden: event.target.value as ExplorerSort })}
          >
            {(Object.keys(EXPLORER_SORTS) as ExplorerSort[]).map((key) => (
              <option key={key} value={key}>
                {EXPLORER_SORTS[key]}
              </option>
            ))}
          </NativeSelect>
          {active > 0 ? (
            <Button variant="ghost" onClick={() => update({ ...EMPTY_FILTERS, orden: filters.orden })}>
              <X aria-hidden="true" />
              Quitar filtros
            </Button>
          ) : null}
        </div>

        {mixed ? (
          <CollapsibleRow as="div" role="group" label="Platos o bebidas">
            <Pill active={!filters.que} onClick={() => update({ que: undefined })}>
              Todo
            </Pill>
            {(Object.keys(EXPLORER_KINDS) as ExplorerKind[]).map((value) => (
              <Pill
                key={value}
                active={filters.que === value}
                // Dishes only: a kind of drink chosen before no longer applies.
                onClick={() => update(filters.que === value ? { que: undefined } : { que: value, bebida: value === 'platos' ? [] : filters.bebida })}
              >
                {EXPLORER_KINDS[value]}
              </Pill>
            ))}
          </CollapsibleRow>
        ) : null}

        {!hide.includes('rareza') && rarities.length > 1 ? (
          <CollapsibleRow as="div" role="group" label="Rareza">
            <Pill active={!filters.rareza} onClick={() => update({ rareza: undefined })}>
              Todos
            </Pill>
            {rarities.map((value) => (
              <Pill key={value} active={filters.rareza === value} onClick={() => update({ rareza: filters.rareza === value ? undefined : value })}>
                {EXPLORER_RARITIES[value]}
              </Pill>
            ))}
          </CollapsibleRow>
        ) : null}

        {channels.length > 0 ? (
          <div role="group" aria-label="Cómo pedirlo" className="flex flex-wrap gap-2">
            {channels.map((value) => {
              const Icon = CHANNEL_ICON[value];
              return (
                <Pill key={value} active={filters.pedir === value} onClick={() => update({ pedir: filters.pedir === value ? undefined : value })}>
                  <Icon className="size-4" aria-hidden="true" />
                  {EXPLORER_CHANNELS[value]}
                </Pill>
              );
            })}
          </div>
        ) : null}

        {showDrinkTypes || showCuisines ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {showDrinkTypes ? (
              <MultiSelect
                id={`${panelId}-bebida`}
                label="Tipo de bebida"
                allLabel={mixed ? 'Todas las bebidas' : 'Todas'}
                floating
                value={filters.bebida}
                onChange={(bebida) => update({ bebida: bebida as DrinkTypeSlug[] })}
                options={drinkTypes.map(({ value, count: total }) => ({ value, label: DRINK_TYPES[value], count: total }))}
              />
            ) : null}
            {/* Drinks show no cuisine: the list would only narrow them by accident. */}
            {showCuisines ? (
              <MultiSelect
                id={`${panelId}-cocina`}
                label="Cocina"
                allLabel="Todas las cocinas"
                floating
                value={filters.cocina}
                onChange={(cocina) => update({ cocina: cocina as CuisineSlug[] })}
                options={cuisines.map(({ value, count: total }) => ({ value, label: CUISINES[value], count: total }))}
              />
            ) : null}
          </div>
        ) : null}

        <AnimatePresence initial={false}>
          {advancedOpen ? (
            <m.div
              id={panelId}
              key="advanced"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: EASE_OUT }}
              className="overflow-hidden"
            >
              <div className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
                {!hide.includes('cat') && categories.length > 1 ? (
                  <MultiSelect
                    id={`${panelId}-cat`}
                    label="Tipo de comida"
                    allLabel="Todos"
                    value={filters.cat}
                    onChange={(cat) => update({ cat: cat as CategorySlug[] })}
                    options={categories.map(({ value, count: total }) => ({ value, label: CATEGORIES[value], count: total }))}
                  />
                ) : null}
                <div className="space-y-1.5">
                  <label htmlFor={`${panelId}-dieta`} className="text-sm font-medium">
                    Dieta
                  </label>
                  <NativeSelect
                    id={`${panelId}-dieta`}
                    value={filters.dieta ?? ''}
                    onChange={(event) => update({ dieta: (event.target.value || undefined) as ExplorerFilters['dieta'] })}
                  >
                    <option value="">Cualquiera</option>
                    {DIET_SLUGS.map((slug) => (
                      <option key={slug} value={slug}>
                        {DIETS[slug]}
                      </option>
                    ))}
                  </NativeSelect>
                  <p className="text-xs text-muted-foreground">Solo cuando la carta lo dice.</p>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor={`${panelId}-max`} className="text-sm font-medium">
                    Precio de mercado hasta
                  </label>
                  <Input
                    id={`${panelId}-max`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={50}
                    placeholder="$ sin límite"
                    value={filters.max ?? ''}
                    onChange={(event) => update({ max: Number(event.target.value) > 0 ? Math.round(Number(event.target.value)) : undefined })}
                  />
                  <p className="text-xs text-muted-foreground">La mediana de todos los lugares.</p>
                </div>
                <label htmlFor={`${panelId}-foto`} className="flex min-h-10 cursor-pointer items-center gap-3 self-center text-sm">
                  <input
                    id={`${panelId}-foto`}
                    type="checkbox"
                    checked={filters.foto}
                    onChange={(event) => update({ foto: event.target.checked })}
                    className="size-4 accent-primary"
                  />
                  Solo con foto
                </label>
              </div>
            </m.div>
          ) : null}
        </AnimatePresence>

        <p className="tabular text-sm text-muted-foreground" aria-live="polite">
          {results.length === dishes.length ? `${count(dishes.length)} ${noun}` : `${count(results.length)} de ${count(dishes.length)} ${noun}`}
        </p>
      </div>

      {results.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/50 px-4 py-8 text-center text-muted-foreground">
          <p>Nada cumple todos esos filtros.</p>
          <Button variant="outline" className="mt-3" onClick={() => update({ ...EMPTY_FILTERS, orden: filters.orden })}>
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
