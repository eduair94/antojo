'use client';

import { Search, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef } from 'react';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import { LoadMore } from '@/components/layout/load-more';
import { FilterPanel } from '@/components/search/filter-panel';
import { ChoicePills } from '@/components/search/form-fields';
import { MultiSelect } from '@/components/search/multi-select';
import { SortSelect } from '@/components/search/sort-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { track } from '@/lib/analytics';
import type { BusinessList } from '@/lib/creators/businesses';
import {
  EMPTY_VIDEO_FILTERS,
  VIDEO_SORTS,
  VIDEO_VERDICTS,
  filterBusinesses,
  parseVideoFilters,
  videoChips,
  videoFacets,
  videoFilterNames,
  videoQuery,
  withoutVideoFilters,
  type VideoFilters,
  type VideoSort,
  type VideoVerdict,
} from '@/lib/creators/filter';
import { PLATFORMS, type Platform } from '@/lib/creators/schema';
import { count } from '@/lib/format';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { useUrlFilters } from '@/lib/use-url-filters';
import { BusinessCard } from './business-card';

const PAGE = 24;
const NOUN = 'lugares';
const SORT_OPTIONS = (Object.keys(VIDEO_SORTS) as VideoSort[]).map((value) => ({ value, label: VIDEO_SORTS[value] }));
const VERDICT_OPTIONS = [{ value: '', label: 'Todas' }, ...(Object.keys(VIDEO_VERDICTS) as VideoVerdict[]).map((value) => ({ value, label: VIDEO_VERDICTS[value] }))];

/**
 * Every business with videos, with its filters (`FilterPanel`) and a box to
 * find one by name, food or person. Same rules as `DishExplorer`: the server
 * renders the first cards of the whole list, the browser filters what the page
 * already holds and the URL follows.
 */
export function VideoExplorer({ businesses, zones }: BusinessList) {
  const [filters, setFilters] = useUrlFilters(EMPTY_VIDEO_FILTERS, parseVideoFilters, videoQuery);
  const id = useId();
  const reported = useRef('');

  const facets = useMemo(() => videoFacets(businesses, zones), [businesses, zones]);
  const results = useMemo(() => filterBusinesses(businesses, filters), [businesses, filters]);
  const { shown, more, sentinelRef } = useProgressiveList(results.length, { page: PAGE, view: videoQuery(filters) });

  const names = videoFilterNames(filters);
  const used = names.join(',');
  useEffect(() => {
    if (used && used !== reported.current) track({ name: 'filter_apply', params: { filters: `videos:${used}` } });
    reported.current = used;
  }, [used]);

  const update = (patch: Partial<VideoFilters>) => setFilters((current) => ({ ...current, ...patch }));
  const clear = () => setFilters(withoutVideoFilters);
  const chips = videoChips(filters, zones);

  return (
    <div>
      <div role="search" aria-label={`Filtrar ${NOUN}`} className="mb-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-full sm:basis-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <label htmlFor={`${id}-texto`} className="sr-only">
              Buscar local, comida o influencer
            </label>
            <Input
              id={`${id}-texto`}
              type="search"
              placeholder="Buscar local, comida o influencer"
              value={filters.texto}
              onChange={(event) => update({ texto: event.target.value })}
              className="h-10 pl-9"
            />
          </div>
          <FilterPanel
            active={names.filter((name) => name !== 'texto').length}
            total={results.length}
            clear={() => setFilters((current) => ({ ...withoutVideoFilters(current), texto: current.texto }))}
          >
            <MultiSelect id={`${id}-zona`} label="Barrio o ciudad" allLabel="Todo el país" value={filters.zona} onChange={(zona) => update({ zona })} options={facets.zones} />
            <MultiSelect id={`${id}-tipo`} label="Tipo de lugar" allLabel="Todos los tipos" value={filters.tipo} onChange={(tipo) => update({ tipo })} options={facets.kinds} />
            <MultiSelect id={`${id}-quien`} label="Influencer" allLabel="Todos" value={filters.quien} onChange={(quien) => update({ quien })} options={facets.creators} />
            <ChoicePills
              name={`${id}-red`}
              legend="Dónde está el video"
              value={filters.red ?? ''}
              onValueChange={(value) => update({ red: (value || undefined) as Platform | undefined })}
              options={[{ value: '', label: 'Todas' }, ...facets.platforms.map((value) => ({ value, label: PLATFORMS[value] }))]}
            />
            <ChoicePills
              name={`${id}-opinion`}
              legend="Qué les pareció"
              value={filters.opinion ?? ''}
              onValueChange={(value) => update({ opinion: (value || undefined) as VideoVerdict | undefined })}
              options={VERDICT_OPTIONS}
            />
          </FilterPanel>
          <div className="min-w-0 flex-1 sm:flex-none">
            <SortSelect id={`${id}-orden`} value={filters.orden ?? 'influencers'} onChange={(event) => update({ orden: event.target.value as VideoSort })} options={SORT_OPTIONS} />
          </div>
        </div>

        {chips.length > 0 ? (
          <CollapsibleRow label="Filtros aplicados">
            {chips.map((chip) => (
              <li key={chip.key}>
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
          {results.length === businesses.length ? `${count(businesses.length)} ${NOUN}` : `${count(results.length)} de ${count(businesses.length)} ${NOUN}`}
        </p>
      </div>

      {results.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/50 px-4 py-8 text-center text-muted-foreground">
          <p>Ningún lugar con videos cumple todo eso.</p>
          <Button variant="outline" className="mt-3" onClick={clear}>
            Quitar filtros
          </Button>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {results.slice(0, shown).map((business) => (
            <li key={business.path} className="min-w-0">
              <BusinessCard business={business} />
            </li>
          ))}
        </ul>
      )}

      <LoadMore sentinelRef={sentinelRef} shown={shown} total={results.length} batch={PAGE} onMore={more} noun={NOUN} />
    </div>
  );
}
