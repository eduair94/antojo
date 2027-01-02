'use client';

import { List, LoaderCircle, MapPinned, Search, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useAddressBook } from '@/components/address/address-store';
import { AskAddress } from '@/components/address/ask-address';
import { useMyCards } from '@/components/cards/cards-store';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import { LoadMore } from '@/components/layout/load-more';
import { Segmented } from '@/components/layout/segmented';
import { MapCanvas } from '@/components/map/map-canvas';
import { OfferPreviews } from '@/components/preview/previews';
import { FilterPanel } from '@/components/search/filter-panel';
import { MultiSelect } from '@/components/search/multi-select';
import { SortSelect } from '@/components/search/sort-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { track } from '@/lib/analytics';
import { bankList } from '@/lib/card-offers';
import {
  aroundHome,
  CARD_SORTS,
  cardFacets,
  cardFilterNames,
  cardPin,
  cardQuery,
  countedCards,
  dishPrice,
  DISHES_SHOWN,
  effectiveCardSort,
  EMPTY_CARD_FILTERS,
  inBounds,
  listPlaces,
  parseCardFilters,
  placesByDay,
  sortPlaces,
  WEEK,
  type CardBoard,
  type CardFilters,
  type CardSort,
  type PackedRows,
} from '@/lib/card-places';
import { weekdayInUruguay } from '@/lib/card-price';
import { cityName, count } from '@/lib/format';
import { MONTEVIDEO_POINT, type Bounds } from '@/lib/map';
import { chosenBanks } from '@/lib/my-cards';
import type { OfferRow } from '@/lib/offer-table';
import { searchWords } from '@/lib/text';
import { useDesktop } from '@/lib/use-desktop';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { useUrlFilters } from '@/lib/use-url-filters';
import { cn } from '@/lib/utils';
import { BankPicker } from './bank-picker';
import { DayStrip } from './day-strip';
import { PlaceCard, PlaceCardSkeleton } from './place-card';
import { useCardPlaces, useDishSearch, usePlaceDishes } from './use-card-places';

const PAGE = 24;
const TYPING_MS = 450;
const NOUN = 'lugares';
const VIEWS = [
  { value: 'lista', label: 'Lista', icon: List },
  { value: 'mapa', label: 'Mapa', icon: MapPinned },
] as const;
const PADDING = { top: 40, bottom: 40, left: 40, right: 40 };
/** On phones the card of the chosen place covers the map up to about here: its pin goes above it. */
const UNDER_CARD = { ...PADDING, bottom: 430 };

const places = (total: number) => `${count(total)} ${total === 1 ? 'lugar' : NOUN}`;

/**
 * Everything of /descuentos-con-tarjeta under its title: the cards, the day,
 * the search and the places, as a list or beside the map. The browser holds
 * every place and works all of it out (lib/card-places.ts); only the dishes
 * are asked for, those of the places in view or the ones searched.
 */
export function DiscountsExplorer({ first, dishes: firstDishes, total, byDay }: { first: CardBoard; dishes: PackedRows; total: number; byDay: number[] }) {
  const id = useId();
  const [filters, setFilters] = useUrlFilters(EMPTY_CARD_FILTERS, parseCardFilters, cardQuery);
  const { places: board, whole, failed, retry } = useCardPlaces(first);
  const mine = useMyCards();
  const ids = useMemo(() => countedCards(mine), [mine]);
  const { selected: address } = useAddressBook();
  const from = useMemo(() => (address ? { lat: address.lat, lng: address.lng } : null), [address]);
  // The page is cached: only the browser knows which day it is.
  const [today, setToday] = useState<number | null>(null);
  // No day at all meanwhile, or the server's clock and the browser's could draw two prices.
  const weekday = today ?? 0;
  useEffect(() => setToday(weekdayInUruguay()), []);

  const { q, dia, ciudad, tipo, mapa } = filters;
  const words = searchWords(q);
  const search = useDishSearch(q, board);
  const sort = effectiveCardSort(filters, from !== null);
  const priceOf = useMemo(() => (row: OfferRow) => dishPrice(row, ids, dia, weekday).price, [ids, dia, weekday]);

  const options = useMemo(() => ({ ids, ciudad, tipo, q, from, found: search.rows }), [ids, ciudad, tipo, q, from, search.rows]);
  const counts = useMemo(() => placesByDay(board, options), [board, options]);
  const results = useMemo(() => sortPlaces(listPlaces(board, { ...options, dia }), sort, priceOf), [board, options, dia, sort, priceOf]);
  const facets = useMemo(() => cardFacets(listPlaces(board, { ids, q: '', tipo: [], from: null, found: null })), [board, ids]);

  /* ---------- The map ---------- */
  const desktop = useDesktop();
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const pins = useMemo(() => (mapa ? results.map((place) => cardPin(place, priceOf)) : []), [mapa, results, priceOf]);
  const area = useMemo(() => (mapa && !ciudad ? aroundHome(results, from) : null), [mapa, results, ciudad, from]);
  // Framed again when what is looked for changes, not when a place moves in the list.
  const fitKey = JSON.stringify([cardQuery({ ...filters, orden: undefined }), [...ids], from, whole, search.loading]);
  // Another search: the place open belongs to the one before. During the render, so the map frames the new one with its whole height.
  const [framed, setFramed] = useState(fitKey);
  if (framed !== fitKey) {
    setFramed(fitKey);
    setSelectedId(null);
  }
  const selected = results.find((place) => place.id === selectedId) ?? null;
  const inView = useMemo(() => (mapa && bounds ? results.filter((place) => inBounds(place, bounds)) : results), [mapa, bounds, results]);
  // The place tapped on the map opens the list beside it.
  const listed = useMemo(() => (mapa && selected ? [selected, ...inView.filter((place) => place !== selected)] : inView), [mapa, selected, inView]);

  const { shown, more, sentinelRef } = useProgressiveList(listed.length, { page: PAGE, view: cardQuery(filters) });
  const visible = listed.slice(0, shown);
  const waiting = (!whole && !failed && mine.size > 0) || search.loading;

  /* ---------- The dishes ---------- */
  const ofView = usePlaceDishes(
    visible.filter((place) => place.menu && !place.found).map((place) => place.id),
    firstDishes,
    board,
  );
  const dishesOf = (place: (typeof visible)[number]) => place.found ?? ofView.get(place.id);
  const rows = visible.flatMap((place) => dishesOf(place)?.slice(0, DISHES_SHOWN) ?? []);

  /* ---------- The controls ---------- */
  const [typed, setTyped] = useState<string | null>(null);
  const update = (patch: Partial<CardFilters>) => setFilters((current) => ({ ...current, ...patch }));
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const write = (value: string, now = false) => {
    clearTimeout(typing.current);
    setTyped(value);
    typing.current = setTimeout(() => update({ q: value }), now ? 0 : TYPING_MS);
  };
  useEffect(() => () => clearTimeout(typing.current), []);
  const clear = () => {
    clearTimeout(typing.current);
    setTyped(null);
    setFilters(({ mapa: view, orden }) => ({ ...EMPTY_CARD_FILTERS, mapa: view, orden }));
  };

  /** Just above the sticky bar: the bar itself, once stuck, is already where a scroll would take it. */
  const top = useRef<HTMLDivElement>(null);
  const toTop = () => requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  const changeView = (view: 'lista' | 'mapa') => {
    if ((view === 'mapa') === mapa) return;
    setSelectedId(null);
    setBounds(null);
    update({ mapa: view === 'mapa' });
    track({ name: 'view_mode', params: { mode: view, context: 'descuentos' } });
    // The map takes the screen: its controls go to the top of it.
    toTop();
  };
  const select = (place: string | null) => {
    setSelectedId(place);
    if (!place) return;
    track({ name: 'map_select', params: { source: place.startsWith('carta:') ? 'carta' : 'app', from: 'map' } });
    if (desktop) toTop();
  };

  const names = cardFilterNames(filters).join(',');
  const reported = useRef('');
  useEffect(() => {
    if (names && names !== reported.current) track({ name: 'filter_apply', params: { filters: `descuentos:${names}` } });
    reported.current = names;
  }, [names]);
  const found = search.rows ? results.length : null;
  const searched = useRef('');
  useEffect(() => {
    if (found === null || !words || searched.current === words) return;
    searched.current = words;
    track({ name: 'search_results', params: { search_term: words, results: found, suggestion: '' } });
  }, [found, words]);

  /* ---------- Words ---------- */
  const banks = chosenBanks(mine).map(({ name }) => name);
  const kinds = facets.kinds.filter(({ value }) => tipo.includes(value));
  const chips: { key: string; label: string; remove: Partial<CardFilters> }[] = [
    ...(words ? [{ key: 'q', label: `«${words}»`, remove: { q: '' } }] : []),
    ...(ciudad ? [{ key: 'ciudad', label: cityName(ciudad), remove: { ciudad: undefined } }] : []),
    ...kinds.map(({ value, label }) => ({ key: value, label, remove: { tipo: tipo.filter((one) => one !== value) } })),
  ];
  const summary = waiting ? (
    <span className="inline-flex items-center gap-2">
      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      {search.loading ? `Buscando «${words}» en las cartas…` : 'Buscando tus descuentos…'}
    </span>
  ) : failed ? (
    'Solo los primeros lugares'
  ) : (
    <>
      <strong className="font-semibold text-foreground">{places(whole ? listed.length : total)}</strong>
      {mapa && inView.length < results.length ? ' en esta parte del mapa' : ''}
      {dia ? ` el ${WEEK[dia - 1]}` : ''}
      {banks.length > 0 ? <span data-clarity-mask="true"> con {bankList(banks)}</span> : ' con alguna tarjeta'}
    </>
  );

  const card = (place: (typeof visible)[number], className?: string) => (
    <PlaceCard
      place={place}
      dishes={dishesOf(place)}
      ids={ids}
      day={dia}
      today={weekday}
      label={address?.label}
      selected={mapa && place.id === selectedId}
      onHover={mapa ? setHoveredId : undefined}
      className={className}
    />
  );
  const grid = cn('grid items-stretch gap-4', mapa ? 'grid-cols-1' : 'lg:grid-cols-2');
  const withMenu = visible.filter(({ menu }) => menu);
  const without = visible.filter(({ menu }) => !menu);

  const nothing = failed ? (
    // Only the first places are here: that none of them fits says nothing of the rest.
    <>
      <p className="font-semibold">No pudimos leer todos los lugares</p>
      <p className="mt-1 text-sm text-muted-foreground">Entre los primeros no hay ninguno así. Puede haber en el resto.</p>
      <Button variant="outline" className="mt-3" onClick={retry}>
        Probar de nuevo
      </Button>
    </>
  ) : (
    <>
      <p className="font-semibold">{results.length > 0 ? 'Nada en esta parte del mapa' : words ? `Ningún lugar con descuento tiene «${words}»` : 'Ningún lugar cumple todo eso'}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {results.length > 0
          ? `Alejá el mapa o mirá los ${count(results.length)} en la lista.`
          : banks.length > 0
            ? 'Probá con otro día, sumá otro banco o quitá un filtro.'
            : 'Probá con otro día o quitá un filtro.'}
      </p>
      <Button variant="outline" className="mt-3" onClick={() => (results.length > 0 ? changeView('lista') : dia && chips.length === 0 ? update({ dia: undefined }) : clear())}>
        {results.length > 0 ? 'Ver la lista' : dia && chips.length === 0 ? 'Ver todos los días' : 'Quitar filtros'}
      </Button>
    </>
  );
  const list = waiting ? (
    <div className={grid} aria-hidden="true">
      {Array.from({ length: 4 }, (_, index) => (
        <PlaceCardSkeleton key={index} />
      ))}
    </div>
  ) : visible.length === 0 ? (
    <div className="rounded-xl border border-dashed border-border bg-muted/50 px-4 py-8 text-center">{nothing}</div>
  ) : (
    <>
      <ul className={grid}>
        {withMenu.map((place) => (
          <li key={place.id} className="flex min-w-0">
            {card(place)}
          </li>
        ))}
      </ul>
      {without.length > 0 ? (
        <section aria-labelledby={`${id}-sin-carta`} className={withMenu.length > 0 ? 'mt-8' : undefined}>
          <h2 id={`${id}-sin-carta`} className="text-xl font-bold">
            También tienen descuento
          </h2>
          <p className="mb-3 text-sm text-muted-foreground">Todavía no encontramos los precios de su carta.</p>
          <ul className={grid}>
            {without.map((place) => (
              <li key={place.id} className="flex min-w-0">
                {card(place)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <LoadMore sentinelRef={sentinelRef} shown={shown} total={listed.length} batch={PAGE} onMore={more} noun={NOUN} />
    </>
  );

  return (
    <div>
      <div className="grid gap-x-8 gap-y-2 lg:grid-cols-2">
        <BankPicker />
        <DayStrip counts={whole ? counts : mine.size > 0 ? null : byDay} day={dia} today={today} onChange={(day) => update({ dia: day })} />
      </div>

      <form
        role="search"
        aria-label="Buscar entre los descuentos"
        className="relative mt-4"
        onSubmit={(event) => {
          event.preventDefault();
          write(typed ?? q, true);
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <label htmlFor={`${id}-q`} className="sr-only">
          Plato o local
        </label>
        <Input
          id={`${id}-q`}
          type="search"
          enterKeyHint="search"
          placeholder="¿Qué querés comer? Pizza, sushi o un local"
          value={typed ?? q}
          onChange={(event) => write(event.target.value)}
          className="h-12 pl-11 text-base"
        />
      </form>

      <div ref={top} className="scroll-mt-(--header-h)" />
      <div className="under-header z-20 -mx-4 bg-background px-4 py-2">
        <div className="flex items-center gap-2">
          <FilterPanel active={(ciudad ? 1 : 0) + (tipo.length > 0 ? 1 : 0)} total={results.length} clear={() => update({ ciudad: undefined, tipo: [] })}>
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-ciudad`}>Ciudad</Label>
              <NativeSelect id={`${id}-ciudad`} value={ciudad ?? ''} onChange={(event) => update({ ciudad: event.target.value || undefined })}>
                <option value="">Todo el país</option>
                {facets.cities.map(({ value, label, count: some }) => (
                  <option key={value} value={value}>
                    {label} ({some})
                  </option>
                ))}
              </NativeSelect>
            </div>
            <MultiSelect id={`${id}-tipo`} label="Tipo de lugar" allLabel="Todos los tipos" value={tipo} onChange={(next) => update({ tipo: next })} options={facets.kinds} />
          </FilterPanel>
          <SortSelect
            id={`${id}-orden`}
            value={sort}
            onChange={(event) => update({ orden: event.target.value as CardSort })}
            options={(Object.keys(CARD_SORTS) as CardSort[])
              .filter((value) => (value !== 'cerca' || from) && (value !== 'precio' || words))
              .map((value) => ({ value, label: CARD_SORTS[value] }))}
            wrapperClassName="min-w-0 flex-1 sm:max-w-56"
          />
          <p role="status" className="hidden min-w-0 flex-1 truncate text-sm text-muted-foreground lg:block">
            {summary}
          </p>
          <Segmented label="Ver como" value={mapa ? 'mapa' : 'lista'} options={VIEWS} onChange={changeView} className="ml-auto" />
        </div>
      </div>

      <div className="space-y-2 pb-3">
        <p className="text-sm text-muted-foreground lg:hidden">{summary}</p>
        {chips.length > 0 ? (
          <CollapsibleRow label="Filtros aplicados">
            {chips.map((chip) => (
              <li key={chip.key}>
                <Button
                  variant="secondary"
                  className="rounded-full"
                  onClick={() => {
                    if (chip.key === 'q') setTyped(null);
                    update(chip.remove);
                  }}
                >
                  {chip.label}
                  <X aria-hidden="true" />
                  <span className="sr-only">(quitar filtro)</span>
                </Button>
              </li>
            ))}
          </CollapsibleRow>
        ) : null}
        {address ? null : (
          <AskAddress compact title="¿Dónde estás?">
            Mirá primero lo más cerca
          </AskAddress>
        )}
        {failed || search.failed ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/50 px-4 py-2 text-sm">
            <p>{failed ? 'No pudimos leer todos los lugares: estos son los primeros.' : 'No pudimos buscar en las cartas. Estos son los lugares con ese nombre.'}</p>
            {failed ? (
              <Button variant="outline" onClick={retry}>
                Probar de nuevo
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <OfferPreviews rows={rows} context="descuentos" name="descuentos">
        {mapa ? (
          <div className="lg:grid lg:grid-cols-2 lg:gap-4">
            <div className="hidden min-w-0 lg:block">{list}</div>
            <div className="relative lg:sticky lg:top-[calc(var(--header-h)+3.75rem)] lg:self-start">
              <MapCanvas
                pins={pins}
                center={from ?? MONTEVIDEO_POINT}
                radiusKm={null}
                area={area}
                user={from}
                selectedId={selectedId}
                hoveredId={hoveredId}
                fitKey={fitKey}
                padding={selected && !desktop ? UNDER_CARD : PADDING}
                onSelect={select}
                onBounds={setBounds}
                className="h-[calc(100dvh-var(--header-h)-12.75rem)] min-h-96 rounded-2xl border border-border md:h-[calc(100dvh-var(--header-h)-9.5rem)] lg:h-[calc(100dvh-var(--header-h)-5rem)]"
              />
              {selected ? (
                <div className="pointer-events-none absolute inset-x-2 top-20 bottom-2 z-10 flex flex-col items-end justify-end gap-2 lg:hidden">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Cerrar"
                    onClick={() => setSelectedId(null)}
                    className="pointer-events-auto shrink-0 rounded-full bg-card shadow-sm"
                  >
                    <X aria-hidden="true" />
                  </Button>
                  <div className="pointer-events-auto min-h-0 w-full overflow-y-auto overscroll-contain rounded-2xl shadow-lg">{card(selected, 'shadow-none')}</div>
                </div>
              ) : null}
              {/* From lg the list beside it says so. */}
              {results.length === 0 && !waiting ? (
                <div className="pointer-events-none absolute inset-0 grid place-items-center p-6 lg:hidden">
                  <div className="pointer-events-auto max-w-sm rounded-2xl bg-card p-5 text-center shadow-md">{nothing}</div>
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          list
        )}
      </OfferPreviews>
    </div>
  );
}
