'use client';

import { Search, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef } from 'react';
import { useAddressUi } from '@/components/address/address-provider';
import { useAddressBook } from '@/components/address/address-store';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import { LoadMore } from '@/components/layout/load-more';
import { FilterPanel } from '@/components/search/filter-panel';
import { CheckPills, Toggle } from '@/components/search/form-fields';
import { MultiSelect } from '@/components/search/multi-select';
import { SortSelect } from '@/components/search/sort-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { track } from '@/lib/analytics';
import {
  DIET_FLAG_LABELS,
  DIET_SORTS,
  EMPTY_DIET_FILTERS,
  dietChips,
  dietFacets,
  dietFilterNames,
  dietQuery,
  filterDietPlaces,
  parseDietFilters,
  withoutDietFilters,
  type DietFilters,
  type DietPlace,
  type DietSort,
} from '@/lib/diet-places';
import { count } from '@/lib/format';
import { coeliacRule } from '@/lib/diet-pages';
import { DIETS, type DietSlug } from '@/lib/taxonomy/schema';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { useUrlFilters } from '@/lib/use-url-filters';
import { DietPlaceCard } from './diet-place-card';

const PAGE = 24;
const NOUN = 'lugares';
const SORT_OPTIONS = (Object.keys(DIET_SORTS) as DietSort[]).map((value) => ({ value, label: DIET_SORTS[value] }));

/**
 * The places of a diet page with their filters. Same rules as `VideoExplorer`:
 * the server renders the first cards of the whole list, the browser filters
 * what the page already holds and the URL follows. The distance to the
 * visitor's address is worked out here, so the address never leaves.
 */
export function DietExplorer({ diet, places, zones }: { diet: DietSlug; places: DietPlace[]; zones: Record<string, string> }) {
  const [filters, setFilters] = useUrlFilters(EMPTY_DIET_FILTERS, parseDietFilters, dietQuery);
  const { selected } = useAddressBook();
  const { openAddresses } = useAddressUi();
  const id = useId();
  const reported = useRef('');

  const facets = useMemo(() => dietFacets(places, zones), [places, zones]);
  const results = useMemo(() => filterDietPlaces(places, filters, selected ?? null), [places, filters, selected]);
  const { shown, more, sentinelRef } = useProgressiveList(results.length, { page: PAGE, view: dietQuery(filters) });
  const withCity = useMemo(() => new Set(places.map((place) => place.city)).size > 1, [places]);

  const names = dietFilterNames(filters);
  const used = names.join(',');
  useEffect(() => {
    if (used && used !== reported.current) track({ name: 'filter_apply', params: { filters: `${diet}:${used}` } });
    reported.current = used;
  }, [used, diet]);

  const update = (patch: Partial<DietFilters>) => setFilters((current) => ({ ...current, ...patch }));
  const sortBy = (orden: DietSort) => {
    update({ orden });
    // "Más cerca" needs to know of where: the order applies once there is an address.
    if (orden === 'cerca' && !selected) openAddresses({ adding: true });
  };
  // "Apto celíacos" has its own button.
  const chips = dietChips(filters, zones).filter(({ key }) => key !== 'apto');

  return (
    <div>
      <div role="search" aria-label={`Filtrar ${NOUN}`} className="mb-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-full sm:basis-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <label htmlFor={`${id}-texto`} className="sr-only">
              Buscar local, plato o calle
            </label>
            <Input
              id={`${id}-texto`}
              type="search"
              placeholder="Buscar local, plato o calle"
              value={filters.texto}
              onChange={(event) => update({ texto: event.target.value })}
              className="h-10 pl-9"
            />
          </div>
          <FilterPanel
            active={names.filter((name) => name !== 'texto' && name !== 'apto').length}
            total={results.length}
            clear={() => setFilters((current) => ({ ...withoutDietFilters(current), texto: current.texto }))}
          >
            {facets.zones.length > 1 ? (
              <MultiSelect
                id={`${id}-zona`}
                label={withCity ? 'Barrio o ciudad' : 'Barrio'}
                allLabel={withCity ? 'Todo el país' : 'Todos'}
                value={filters.zona}
                onChange={(zona) => update({ zona })}
                options={facets.zones}
              />
            ) : null}
            {facets.kinds.length > 1 ? (
              <MultiSelect id={`${id}-tipo`} label="Tipo de lugar" allLabel="Todos los tipos" value={filters.tipo} onChange={(tipo) => update({ tipo })} options={facets.kinds} />
            ) : null}
            {facets.also.length > 0 ? (
              <CheckPills
                name={`${id}-tambien`}
                legend="Que también tenga algo"
                hint="En la misma carta, no siempre en el mismo plato."
                value={filters.tambien}
                onValueChange={(tambien) => update({ tambien: tambien as DietSlug[] })}
                options={facets.also.map((value) => ({ value, label: DIETS[value] }))}
              />
            ) : null}
            <div className="space-y-1">
              {facets.dedicated ? (
                <Toggle
                  id={`${id}-especializados`}
                  label={DIET_FLAG_LABELS.especializados}
                  hint="Solo o casi solo ese tipo de comida."
                  checked={filters.especializados}
                  onCheckedChange={(especializados) => update({ especializados })}
                />
              ) : null}
              {facets.delivery ? (
                <Toggle
                  id={`${id}-entrega`}
                  label={DIET_FLAG_LABELS.entrega}
                  hint="Los que están en una app de delivery."
                  checked={filters.entrega}
                  onCheckedChange={(entrega) => update({ entrega })}
                />
              ) : null}
            </div>
          </FilterPanel>
          {facets.apt || filters.apto ? (
            <Button variant={filters.apto ? 'secondary' : 'outline'} aria-pressed={filters.apto} onClick={() => update({ apto: !filters.apto })}>
              {DIET_FLAG_LABELS.apto}
            </Button>
          ) : null}
          <div className="min-w-0 flex-1 sm:flex-none">
            <SortSelect id={`${id}-orden`} value={filters.orden ?? 'opciones'} onChange={(event) => sortBy(event.target.value as DietSort)} options={SORT_OPTIONS} />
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
          {results.length === places.length ? `${count(places.length)} ${NOUN}` : `${count(results.length)} de ${count(places.length)} ${NOUN}`}
          {diet === 'sin-tacc' ? `. ${coeliacRule(filters.apto)}` : null}
        </p>
      </div>

      {results.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/50 px-4 py-8 text-center text-muted-foreground">
          <p>Ningún lugar cumple todo eso.</p>
          <Button variant="outline" className="mt-3" onClick={() => setFilters(withoutDietFilters)}>
            Quitar filtros
          </Button>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {results.slice(0, shown).map((place) => (
            <li key={place.id} className="flex min-w-0">
              <DietPlaceCard place={place} diet={diet} withCity={withCity} />
            </li>
          ))}
        </ul>
      )}

      <LoadMore sentinelRef={sentinelRef} shown={shown} total={results.length} batch={PAGE} onMore={more} noun={NOUN} />
    </div>
  );
}
