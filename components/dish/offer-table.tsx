'use client';

import { Bike, LoaderCircle, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Fragment, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAddressUi } from '@/components/address/address-provider';
import { AskAddress } from '@/components/address/ask-address';
import { useAddressBook } from '@/components/address/address-store';
import { useMyCards } from '@/components/cards/cards-store';
import { AskCards, MyCardsLine } from '@/components/cards/my-cards-line';
import { LoadMore } from '@/components/layout/load-more';
import { MapLoading } from '@/components/map/map-loading';
import { ViewToggle } from '@/components/layout/view-toggle';
import { DIET_ASK_HINT } from '@/components/search/form-fields';
import { FilterPanel } from '@/components/search/filter-panel';
import { MultiSelect } from '@/components/search/multi-select';
import { SortSelect } from '@/components/search/sort-select';
import { EASE_OUT } from '@/components/motion/reveal';
import { DeckButton } from '@/components/preview/deck-button';
import { QuickView } from '@/components/preview/quick-view';
import { useQuickView } from '@/components/preview/use-quick-view';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { DELIVERY_RADIUS_KM, WIDE_RADIUS_KM } from '@/lib/addresses';
import { track } from '@/lib/analytics';
import { APTO_LABEL, coeliacRule, dietOptions, dietPlacesHref } from '@/lib/diet-pages';
import { cityName, count } from '@/lib/format';
import {
  EMPTY_OFFER_FILTERS,
  OFFER_DELIVERY,
  OFFER_SORTS,
  activeOfferCount,
  filterOffers,
  hasVariants,
  isUnchecked,
  measureFrom,
  offerChips,
  offerCities,
  offerDeliveries,
  offerDiets,
  offersApto,
  offerFilterNames,
  offerIngredients,
  offerPlace,
  offerQuery,
  offerSorts,
  offerTest,
  parseOfferFilters,
  placePrices,
  withCardPrices,
  withMenus,
  type OfferDelivery,
  type OfferFilters,
  type OfferRow,
  type OfferSort,
} from '@/lib/offer-table';
import { rowFavorite } from '@/lib/favorites';
import { MIN_DECK, offerCard } from '@/lib/preview';
import { priceSpread } from '@/lib/price-spread';
import { tapDiet } from '@/lib/search';
import { DIETS } from '@/lib/taxonomy/schema';
import { looksLikeAddress } from '@/lib/typed-address';
import { useDietPlaces } from '@/lib/use-diet-places';
import { useNearRows } from '@/lib/use-near-rows';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { cn } from '@/lib/utils';
import { DietIcon } from './diet-tags';
import { OfferCard } from './offer-card';
import type { NewTried } from '@/lib/tried';
import { useOfferFilters } from './offer-filters';
import { OfferPage } from './offer-page';
import { PriceChart } from './price-chart';
import { useMapArea } from './use-map-area';

const PAGE = 25;

/** The map library is heavy: only for who opens the map, and it only runs in a browser. */
const ResultsMap = dynamic(() => import('@/components/map/results-map').then((module) => module.ResultsMap), { ssr: false, loading: () => <MapLoading /> });
/** Only downloaded by who needs it: a list by diet with nothing near. */
const DietSuggestions = dynamic(() => import('@/components/diet/diet-suggestions').then((module) => module.DietSuggestions));

function Check({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label htmlFor={id} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
      <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-4 accent-primary" />
      {children}
    </label>
  );
}

/** How many filters are in use, on the button that opens them. */
function CountBadge({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn('rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground', className)}>{children}</span>;
}

/**
 * Every place and line selling a dish, as photo-led cards (a grid from md)
 * or, with the site-wide "Lista" switch at the top, a compact list.
 * Sorts (price both ways, by piece, discount, distance, rating, freshness, name), filters (words,
 * city, price range, known to deliver or not, stated diets, photo, direct orders, discounts) and one line per place
 * or all of them. A line whose place also publishes its own menu shows both
 * prices and ranks by the lower one; places off the delivery app are lines too.
 * With an address, a dish's own page (`nearFirst`) opens with the places near
 * it, asked again for that point (`useNearRows`): the page only holds the
 * cheapest of the city, and nobody should call a place that will not come.
 * "Ver todos" brings the page's list back. When nothing that near fits, the
 * list is never left empty: it shows the nearest ones that do, further than
 * places usually deliver, and says so. Without an address, the first thing
 * above the list asks for it.
 * "Sin gluten" shows the lines that warn of traces too, with their warning;
 * "Apto celíacos", beside it, only what is fit for people with coeliac disease.
 * With a diet chosen most lines are only worth asking about, so what a menu
 * states goes first, then the places whose menu states it on other lines
 * (`useDietPlaces`), and a link leads to all of those.
 * With the visitor's cards ("Mis tarjetas") each line says its price with them,
 * and the orders and the price range count it (lib/card-price.ts).
 * "Mapa", the third view, shows the same filtered places on a map in the
 * list's place (`ResultsMap`); it goes in the URL (`vista=mapa`). Moving it
 * asks for the places around there (`useMapArea`), which take the list's place.
 * Tapping a line opens it in the quick view, which steps through the same
 * filtered list. The server renders the first rows in price order
 * (indexable, works without JavaScript); the rest load as the visitor scrolls.
 */
export function OfferTable({
  rows: pageRows,
  slug,
  name,
  nearFirst,
  caption,
  fallbackSort,
  context,
  tried,
  bars = false,
}: {
  rows: OfferRow[];
  /** The dish or drink, to ask for its places near the visitor. */
  slug: string;
  /** Its name in a sentence: "milanesa". */
  name: string;
  /** Open with the places near the visitor's address, when there is one. Off where the page is about a place of its own (a barrio). */
  nearFirst: boolean;
  caption: string;
  fallbackSort: OfferSort;
  context: string;
  /** The dish as "Lo probé" keeps it, for who rates a line of the list. */
  tried?: NewTried;
  /** Price bars in the filter panel on phones, where the header has no room for them. Off when the rows are only the cheap end of the list. */
  bars?: boolean;
}) {
  const { filters, setFilters } = useOfferFilters();
  const [panelOpen, setPanelOpen] = useState(false);
  const reported = useRef('');
  const id = useId();
  const { selected } = useAddressBook();
  const { openAddresses } = useAddressUi();
  const cards = useMyCards();

  // A shared link that filters by what is in the panel opens it.
  useEffect(() => {
    const initial = parseOfferFilters(new URLSearchParams(window.location.search));
    // "Con delivery" has its own button in the bar; the other delivery choice lives in the panel.
    if (
      initial.ciudad ||
      initial.min ||
      initial.max ||
      initial.entrega === 'sin' ||
      initial.foto ||
      initial.directo ||
      initial.oferta ||
      initial.tarjeta ||
      initial.variantes ||
      initial.compartir ||
      initial.con.length > 0
    )
      setPanelOpen(true);
  }, []);

  useEffect(() => {
    // Analytics get which filters are in use, never the words typed.
    const names = offerFilterNames(filters);
    if (names && names !== reported.current) track({ name: 'filter_apply', params: { filters: `tabla:${names}` } });
    reported.current = names;
  }, [filters]);

  // "cerca" means nothing without an address. While its places are read, a line says so; if they cannot be, the page's own rows are cut to it.
  // Nor does it where the visitor moved the map: there, the list is of that place.
  const area = useMapArea(slug, filters.mapa);
  const near = !area.rows && selected != null && (filters.cerca ?? nearFirst);
  const nearby = useNearRows(slug, near ? selected : null);
  // With the visitor's cards every row says what they pay with them, and the orders and the price range read that.
  const own = useMemo(() => withCardPrices(pageRows, cards), [pageRows, cards]);
  const closeRows = useMemo(() => nearby.rows && withCardPrices(nearby.rows, cards), [nearby.rows, cards]);
  const nearRows = (near && closeRows) || own;
  // Places within the delivery distance that pass the filters, whatever words are typed or not.
  const someNear = useMemo(() => {
    if (!near) return { any: true, typed: true };
    const measuredNear = measureFrom(nearRows, selected);
    return { any: measuredNear.some(offerTest({ ...filters, texto: '', cerca: true })), typed: measuredNear.some(offerTest({ ...filters, cerca: true })) };
  }, [near, nearRows, selected, filters]);
  const nearUnchecked = near && isUnchecked(nearRows, filters);
  // None: the nearest ones further away. Not asked for because of a typed word, nor when the first answer was cut (there are more places near than one answer holds), failed or could not be checked.
  const wide = useNearRows(slug, !nearby.reading && !someNear.any && !nearUnchecked && nearby.rows && nearby.complete ? selected : null, WIDE_RADIUS_KM);
  const reading = nearby.reading || wide.reading;
  const fits = useMemo(() => offerTest({ ...filters, cerca: false }), [filters]);
  // Past that, the page's own rows.
  const wideRows = useMemo(() => wide.rows && withCardPrices(wide.rows, cards), [wide.rows, cards]);
  const areaRows = useMemo(() => area.rows && withCardPrices(area.rows, cards), [area.rows, cards]);
  const rows = areaRows ?? (reading || someNear.typed ? nearRows : wideRows?.some(fits) ? wideRows : own);
  const dietPlaces = useDietPlaces(filters, selected);
  // Distances from the visitor's address replace the page's own.
  const measured = useMemo(() => {
    const known = dietPlaces ? withMenus(rows, dietPlaces.menus) : rows;
    const from = selected ?? area.user;
    if (from) return measureFrom(known, from);
    // Measured from the middle of the map, which is nobody's place.
    return areaRows ? known.map((row) => ({ ...row, distanceMeters: null })) : known;
  }, [rows, dietPlaces, selected, area.user, areaRows]);
  // Said of the rows shown: the page's own may hold a near one that the answers left out.
  const far = useMemo(() => near && !reading && !measured.some(offerTest({ ...filters, cerca: true })), [near, reading, measured, filters]);

  const sorts = useMemo(() => offerSorts(measured, filters.dieta), [measured, filters.dieta]);
  const cities = useMemo(() => offerCities(measured), [measured]);
  const variants = useMemo(() => hasVariants(measured), [measured]);
  const deliveries = useMemo(() => offerDeliveries(rows), [rows]);
  const diets = useMemo(() => offerDiets(rows), [rows]);
  const anyDirect = rows.some((row) => row.direct);
  const anyDiscount = rows.some((row) => row.originalPrice != null);
  const anyCards = rows.some((row) => row.cards);
  const chosen = cards.size > 0;
  const askCards = anyCards && !chosen;
  const anyPhoto = rows.some((row) => row.image);
  // What the photo model saw (scripts/taxonomy/photos.ts): only offered when some photo says it.
  const anyLook = rows.some((row) => row.look);
  const anyShared = rows.some((row) => row.look?.shared);
  const ingredients = useMemo(() => offerIngredients(rows), [rows]);
  const places = useMemo(() => new Set(rows.map((row) => row.vendorId)).size, [rows]);
  const spread = useMemo(() => (bars && panelOpen ? priceSpread(placePrices(rows)) : null), [bars, panelOpen, rows]);

  const usual = sorts.includes(fallbackSort) ? fallbackSort : 'precio';
  const base = far ? 'cerca' : filters.dieta.length > 0 ? 'dieta' : usual;
  const sort = filters.orden && sorts.includes(filters.orden) ? filters.orden : base;
  const results = useMemo(() => filterOffers(measured, { ...filters, cerca: near && !far, orden: sort }, base), [measured, filters, near, far, sort, base]);
  // The near ones among the page's own rows show at once; the rest join them when they arrive (2 to 6 s), in their place by price.
  const waiting = reading && results.length === 0;
  const { shown, more, sentinelRef } = useProgressiveList(results.length, { page: PAGE, view: offerQuery(filters) });
  const visible = results.slice(0, shown);

  const withCity = cities.length > 1;
  const placeOf = (row: OfferRow) => offerPlace(row, { from: selected?.label, withCity });

  // The quick view keeps the list it was opened from: an address added inside it changes the page's list, not the place the visitor is looking at.
  const [opened, setOpened] = useState<OfferRow[]>([]);
  const quickRows = useMemo(() => (selected ? measureFrom(opened, selected) : opened), [opened, selected]);
  // The map frames its places again when it is about another place, not for every filter.
  const home = useMemo(() => (selected ? { lat: selected.lat, lng: selected.lng } : null), [selected]);
  const where = [near, far, home?.lat, home?.lng, filters.ciudad].join('|');
  const [framed, setFramed] = useState(where);
  if (!areaRows && framed !== where) setFramed(where);
  const fitKey = `${areaRows ? framed : where}|${area.frames}`;
  const cardsOf = (list: OfferRow[]) => list.map((row) => offerCard(row, placeOf(row)));
  const quickCards = cardsOf(quickRows);
  const quick = useQuickView({
    cards: quickCards,
    kind: 'linea',
    context,
    // Stepping past the cards in view shows the next batch, so closing lands on the card of the line last seen.
    onStep: (index) => {
      if (index >= shown) more();
    },
  });
  const openQuick = (row: OfferRow, element: HTMLElement) => {
    setOpened(results);
    quick.openCard(cardsOf(results), rowFavorite(row).id, element);
  };
  const quickRow = quickRows[quick.index];

  const update = (patch: Partial<OfferFilters>) => setFilters((current) => ({ ...current, ...patch }));
  // On a dish that is always without gluten there is no "Sin gluten" to tap first: "Apto celíacos" brings it along, and takes it away.
  const byGluten = diets.includes('sin-tacc');
  const tapApto = () =>
    update(
      !filters.apto
        ? { apto: true, dieta: filters.dieta.includes('sin-tacc') ? filters.dieta : [...filters.dieta, 'sin-tacc'] }
        : byGluten
          ? { apto: false }
          : tapDiet(filters, 'sin-tacc'),
    );
  const aptoButton = (
    <Button variant={filters.apto ? 'secondary' : 'outline'} aria-pressed={filters.apto} onClick={tapApto}>
      {APTO_LABEL}
    </Button>
  );
  const anyApto = !byGluten && (filters.apto || offersApto(rows));
  const anyQuick = deliveries.length > 0 || diets.length > 0 || anyApto;
  // In the bar from md; on phones inside the panel, so the places start on the first screen.
  const quickButtons = (
    <>
      {deliveries.length > 0 ? (
        <Button
          variant={filters.entrega === 'delivery' ? 'secondary' : 'outline'}
          aria-pressed={filters.entrega === 'delivery'}
          onClick={() => update({ entrega: filters.entrega === 'delivery' ? undefined : 'delivery' })}
        >
          <Bike aria-hidden="true" />
          Con delivery
        </Button>
      ) : null}
      {diets.map((diet) => (
        <Fragment key={diet}>
          <Button variant={filters.dieta.includes(diet) ? 'secondary' : 'outline'} aria-pressed={filters.dieta.includes(diet)} onClick={() => update(tapDiet(filters, diet))}>
            <DietIcon diet={diet} />
            {DIETS[diet]}
          </Button>
          {diet === 'sin-tacc' && filters.dieta.includes(diet) ? aptoButton : null}
        </Fragment>
      ))}
      {anyApto ? aptoButton : null}
    </>
  );
  const textBox = (prefix: string, className?: string) => (
    <div className={cn('relative min-w-0', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <label htmlFor={`${prefix}-texto`} className="sr-only">
        Buscar local, variante o calle
      </label>
      <Input
        id={`${prefix}-texto`}
        type="search"
        placeholder="Buscar local, variante o calle"
        value={filters.texto}
        onChange={(event) => update({ texto: event.target.value })}
        className="h-10 pl-9"
      />
    </div>
  );
  const sortSelect = (prefix: string, className: string, wrapperClassName?: string) => (
    <SortSelect
      id={`${prefix}-orden`}
      className={className}
      wrapperClassName={wrapperClassName}
      value={sort}
      onChange={(event) => update({ orden: event.target.value as OfferSort })}
      options={sorts.map((value) => ({ value, label: value === 'cerca' && selected ? `Más cerca de ${selected.label}` : OFFER_SORTS[value] }))}
    />
  );
  // In the page's own panel and in the one of the full-screen map: each needs ids of its own.
  const fields = (prefix: string) => (
    <>
      {cities.length > 1 ? (
        <div className="space-y-1.5">
          <label htmlFor={`${prefix}-ciudad`} className="text-sm font-medium">
            Ciudad
          </label>
          <NativeSelect id={`${prefix}-ciudad`} value={filters.ciudad ?? ''} onChange={(event) => update({ ciudad: event.target.value || undefined })}>
            <option value="">Todas</option>
            {cities.map(({ city, places: inCity }) => (
              <option key={city} value={city}>
                {cityName(city)} ({inCity})
              </option>
            ))}
          </NativeSelect>
        </div>
      ) : null}
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">Precio</legend>
        <div className="flex items-center gap-2">
          <label htmlFor={`${prefix}-min`} className="sr-only">
            Precio desde
          </label>
          <Input
            id={`${prefix}-min`}
            type="number"
            inputMode="numeric"
            min={0}
            step={50}
            placeholder="Desde $"
            value={filters.min ?? ''}
            onChange={(event) => update({ min: Number(event.target.value) > 0 ? Math.round(Number(event.target.value)) : undefined })}
          />
          <label htmlFor={`${prefix}-max`} className="sr-only">
            Precio hasta
          </label>
          <Input
            id={`${prefix}-max`}
            type="number"
            inputMode="numeric"
            min={0}
            step={50}
            placeholder="Hasta $"
            value={filters.max ?? ''}
            onChange={(event) => update({ max: Number(event.target.value) > 0 ? Math.round(Number(event.target.value)) : undefined })}
          />
        </div>
      </fieldset>
      {deliveries.length > 0 ? (
        <div className="space-y-1.5">
          <label htmlFor={`${prefix}-entrega`} className="text-sm font-medium">
            Delivery
          </label>
          <NativeSelect
            id={`${prefix}-entrega`}
            value={filters.entrega ?? ''}
            onChange={(event) => update({ entrega: (event.target.value || undefined) as OfferDelivery | undefined })}
          >
            <option value="">Todos los lugares</option>
            {deliveries.map((choice) => (
              <option key={choice} value={choice}>
                {OFFER_DELIVERY[choice]}
              </option>
            ))}
          </NativeSelect>
        </div>
      ) : null}
      {ingredients.length > 0 ? (
        <MultiSelect
          id={`${prefix}-con`}
          label="Se ve en la foto"
          allLabel="Cualquier ingrediente"
          options={ingredients}
          value={filters.con}
          onChange={(values) => update({ con: values })}
        />
      ) : null}
      <div className="space-y-0.5 sm:col-span-2">
        {variants ? (
          <Check id={`${prefix}-variantes`} checked={filters.variantes} onChange={(checked) => update({ variantes: checked })}>
            Ver todas las opciones de cada local (tamaños y variantes)
          </Check>
        ) : null}
        {anyPhoto ? (
          <Check id={`${prefix}-foto`} checked={filters.foto} onChange={(checked) => update({ foto: checked })}>
            {anyLook ? 'Solo con foto real del plato (sin imágenes de marca ni dibujos)' : 'Solo con foto'}
          </Check>
        ) : null}
        {anyShared ? (
          <Check id={`${prefix}-compartir`} checked={filters.compartir} onChange={(checked) => update({ compartir: checked })}>
            Para compartir (la foto muestra una porción grande o varias)
          </Check>
        ) : null}
        {anyDirect ? (
          <Check id={`${prefix}-directo`} checked={filters.directo} onChange={(checked) => update({ directo: checked })}>
            Solo con pedido directo (teléfono o WhatsApp)
          </Check>
        ) : null}
        {anyDiscount ? (
          <Check id={`${prefix}-oferta`} checked={filters.oferta} onChange={(checked) => update({ oferta: checked })}>
            Solo con descuento en la app
          </Check>
        ) : null}
        {anyCards ? (
          <Check id={`${prefix}-tarjeta`} checked={filters.tarjeta} onChange={(checked) => update({ tarjeta: checked })}>
            {chosen ? 'Solo con descuento de mis tarjetas' : 'Solo con descuento de tarjeta'} (suele valer al pagar en el local)
          </Check>
        ) : null}
      </div>
    </>
  );
  const clear = () => setFilters({ ...EMPTY_OFFER_FILTERS, orden: filters.orden, variantes: filters.variantes, cerca: filters.cerca, mapa: filters.mapa });
  const active = activeOfferCount(filters);
  const panelCount =
    [
      filters.ciudad,
      filters.min,
      filters.max,
      filters.entrega === 'sin',
      filters.foto,
      filters.directo,
      filters.oferta,
      filters.tarjeta,
      filters.variantes,
      filters.compartir,
    ].filter(Boolean).length + filters.con.length;
  // On phones the one-tap filters of the bar are in the panel too, so its button counts them.
  const quickCount = [filters.entrega === 'delivery', filters.apto].filter(Boolean).length + filters.dieta.length;
  // Which one is the cheapest is known once all are here.
  const cheapestFirst = (sort === 'precio' || sort === 'unidad') && active === 0 && !reading;
  const noun = filters.variantes ? 'opciones' : 'lugares';
  const total = filters.variantes ? rows.length : places;
  const typedAddress = looksLikeAddress(filters.texto);
  const dietHref = dietPlacesHref(filters.dieta, { near: selected != null, apto: filters.apto });
  const farLine = far && results.length > 0;
  const emptyText = isUnchecked(rows, filters)
    ? 'No pudimos revisar qué cartas avisan de gluten o trazas, así que no te mostramos ninguna. Probá de nuevo en un minuto.'
    : active === 0
      ? areaRows
        ? `No vimos ${name} en esta zona. Mové el mapa y buscá de nuevo.`
        : `Ningún lugar tiene ${name} en las cartas que leemos.`
      : 'Ningún lugar cumple todos esos filtros.';
  // Beside places too far to deliver, or none at all: where the menu does say there is something for them.
  const suggestions =
    !reading && dietPlaces && dietPlaces.places.length > 0 && (far || results.length === 0) ? (
      <DietSuggestions places={farLine ? dietPlaces.places.slice(0, 3) : dietPlaces.places} diets={dietPlaces.diets} apto={dietPlaces.apto} from={selected ?? undefined} />
    ) : null;

  return (
    <div>
      {selected ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-border bg-card p-4">
          <p className="flex min-w-0 flex-1 basis-56 items-start gap-2">
            <MapPin className="mt-0.5 size-5 shrink-0 text-ember" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block font-semibold">
                {areaRows
                  ? 'Lugares en la zona del mapa'
                  : farLine
                    ? `Los lugares más cercanos a ${selected.label}`
                    : near
                      ? `Lugares cerca de ${selected.label}`
                      : `Todos los lugares, también los que quedan lejos de ${selected.label}`}
              </span>
              <span className="block truncate text-sm text-muted-foreground" data-clarity-mask="true">
                {selected.line}
              </span>
            </span>
          </p>
          <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:*:flex-1">
            <Button variant="outline" onClick={() => openAddresses()} aria-haspopup="dialog">
              Cambiar dirección
            </Button>
            {areaRows ? (
              <Button onClick={area.clear}>Dejar la zona</Button>
            ) : (
              <Button variant={near ? 'ghost' : 'default'} onClick={() => update({ cerca: !near })}>
                {near ? 'Ver todos' : 'Ver los de cerca'}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className={cn('mb-3 grid gap-2', askCards && 'grid-cols-2')}>
          <AskAddress compact half={askCards} title="¿Te lo envían?">
            Poné tu dirección
          </AskAddress>
          {askCards ? <AskCards half source="dish" /> : null}
        </div>
      )}
      {selected && askCards ? <AskCards source="dish" className="mb-3" /> : null}
      {anyCards && chosen ? <MyCardsLine source="dish" className="mb-3" /> : null}
      <div role="search" aria-label="Filtrar lugares" className="mb-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {textBox(id, 'flex-1 max-md:basis-full md:basis-56')}
          {sortSelect(id, 'w-full md:w-auto', 'min-w-0 max-md:flex-1')}
          {anyQuick ? <div className="hidden flex-wrap gap-2 md:flex">{quickButtons}</div> : null}
          <Button variant={panelOpen ? 'secondary' : 'outline'} aria-expanded={panelOpen} aria-controls={`${id}-panel`} onClick={() => setPanelOpen((open) => !open)}>
            <SlidersHorizontal aria-hidden="true" />
            Filtros
            {panelCount > 0 ? <CountBadge className="max-md:hidden">{panelCount}</CountBadge> : null}
            {panelCount + quickCount > 0 ? <CountBadge className="md:hidden">{panelCount + quickCount}</CountBadge> : null}
          </Button>
          {active > 0 ? (
            <Button variant="ghost" onClick={clear} className="max-md:hidden">
              <X aria-hidden="true" />
              Quitar filtros
            </Button>
          ) : null}
        </div>

        <AnimatePresence initial={false}>
          {panelOpen ? (
            <m.div
              id={`${id}-panel`}
              key="panel"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: EASE_OUT }}
              className="overflow-hidden"
            >
              <div className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
                {anyQuick ? <div className="flex flex-wrap gap-2 sm:col-span-2 md:hidden">{quickButtons}</div> : null}
                {spread ? <PriceChart spread={spread} className="sm:col-span-2 md:hidden" /> : null}
                {fields(id)}
              </div>
            </m.div>
          ) : null}
        </AnimatePresence>

        {dietHref ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="min-w-0 flex-1 basis-72 text-sm text-muted-foreground">
              {DIET_ASK_HINT}
              {filters.dieta.includes('sin-tacc') ? ` ${coeliacRule(filters.apto)}` : ''}
            </p>
            <Button variant="outline" className="h-auto min-h-10 max-w-full py-2 text-left whitespace-normal" asChild>
              <Link href={dietHref}>Lugares con {dietOptions(filters.dieta, filters.apto)}</Link>
            </Button>
          </div>
        ) : null}

        <div className="flex min-h-10 flex-wrap items-center justify-between gap-2">
          {/* The bare count shares its line with the buttons on a phone; a whole sentence takes its own. */}
          <p
            className={cn('tabular min-w-0 flex-1 text-sm text-muted-foreground', reading || near ? 'basis-full md:basis-40' : active > 0 ? 'basis-40' : 'basis-18 md:basis-40')}
            aria-live="polite"
          >
            {reading
              ? `Buscando ${waiting ? 'los' : 'más lugares'} que te quedan cerca de ${selected?.label}…`
              : farLine
                ? `${nearby.failed ? 'No pudimos leer los de tu zona.' : nearUnchecked ? 'No pudimos revisar las cartas de tu zona.' : `No encontramos ninguno que envíe a menos de ${DELIVERY_RADIUS_KM} km de ${selected?.label}.`} Estos son los más cercanos: puede que tengas que ir a buscarlo.`
                : near
                  ? `${count(results.length)} ${results.length === 1 ? (filters.variantes ? 'opción' : 'lugar') : noun} a menos de ${DELIVERY_RADIUS_KM} km de ${selected.label}, la distancia a la que suelen enviar. Cada local elige su zona: confirmalo al pedir.`
                  : results.length === total
                    ? `${count(total)} ${noun}`
                    : `${count(results.length)} de ${count(total)} ${noun}`}
            {areaRows ? ' en la zona del mapa' : ''}
            {near && !far && nearby.failed ? ' No pudimos traer todos los de tu zona: puede haber más.' : ''}
            {near && !nearby.complete ? (farLine ? ' Puede haber otros.' : ' Son los más cercanos: puede haber más.') : ''}
          </p>
          {/* On a phone it sits beside the count: in the bar it would leave no room for the order. With no results the empty box has its own. */}
          {active > 0 && results.length > 0 ? (
            <Button variant="ghost" onClick={clear} className="md:hidden">
              <X aria-hidden="true" />
              Quitar filtros
            </Button>
          ) : null}
          {results.length >= MIN_DECK && !filters.mapa ? (
            <DeckButton
              onOpen={(element) => {
                setOpened(results);
                quick.openDeck(cardsOf(results), element);
              }}
            />
          ) : null}
          {areaRows && !selected ? (
            <Button variant="ghost" onClick={area.clear}>
              Dejar la zona
            </Button>
          ) : null}
          <ViewToggle context={context} map={{ on: filters.mapa, onChange: (mapa) => update({ mapa }) }} className="ml-auto" />
        </div>
      </div>

      {filters.mapa ? (
        <ResultsMap
          rows={results}
          placeOf={placeOf}
          context={context}
          label={`Mapa: ${caption}`}
          user={area.user ?? home}
          fitKey={fitKey}
          busy={reading || area.reading}
          note={area.note}
          empty={
            <>
              <p>{emptyText}</p>
              {active > 0 ? (
                <Button variant="outline" onClick={clear} className="mt-3">
                  Quitar filtros
                </Button>
              ) : null}
            </>
          }
          filters={
            <FilterPanel active={active} total={results.length} clear={clear} noun="El mapa">
              {textBox(`${id}-m`)}
              {anyQuick ? <div className="flex flex-wrap gap-2">{quickButtons}</div> : null}
              {fields(`${id}-m`)}
            </FilterPanel>
          }
          order={sortSelect(`${id}-m`, 'w-full')}
          chips={[
            ...(areaRows ? [{ key: 'zona', label: 'Zona del mapa', onRemove: area.clear }] : []),
            ...offerChips(filters).map(({ key, label, patch }) => ({ key, label, onRemove: () => update(patch) })),
          ]}
          onOpen={openQuick}
          onArea={({ center, radius }) => area.search(center, radius)}
          onLocate={area.locate}
          onLeave={() => update({ mapa: false })}
        />
      ) : waiting ? (
        <div className="flex min-h-80 items-center justify-center rounded-2xl border border-border bg-muted/40 text-muted-foreground" aria-hidden="true">
          <LoaderCircle className="size-8 animate-spin" />
        </div>
      ) : results.length === 0 ? (
        <div className="space-y-8">
          {typedAddress ? (
            <AskAddress title="¿Es tu dirección?" line={filters.texto.trim()}>
              Acá se buscan locales y variantes. Guardala como dirección y te mostramos los lugares que te quedan cerca.
            </AskAddress>
          ) : null}
          <div className="rounded-xl border border-dashed border-border bg-muted/50 px-4 py-8 text-center text-muted-foreground">
            <p>{emptyText}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {active > 0 ? (
                <Button variant="outline" onClick={clear}>
                  Quitar filtros
                </Button>
              ) : null}
            </div>
          </div>
          {suggestions}
        </div>
      ) : (
        <>
          {suggestions ? (
            <div className="mb-4 space-y-8">
              {suggestions}
              <h3 className="font-heading text-xl font-bold">Lo más cercano con {name}</h3>
            </div>
          ) : null}
          {/* One card per line, the photo leading: a column on phones, a grid from md. The list view is one column of rows. */}
          <ol className="grid gap-4 view-list:gap-3 view-cards:md:grid-cols-2 view-cards:md:gap-5 view-cards:lg:grid-cols-3" aria-label={caption}>
            {visible.map((row, index) => (
              // The cell stretches to its row and the card fills it, so every card of a row is as tall as the tallest; min-w-0 keeps a long line from widening the column.
              <li key={row.key} className="flex min-w-0">
                <OfferCard row={row} rank={index + 1} best={cheapestFirst && index === 0} place={placeOf(row)} onOpen={(element) => openQuick(row, element)} />
              </li>
            ))}
          </ol>
        </>
      )}

      {/* Outside the list: it stays open while the list behind it is read again for a new address. */}
      {quickRow ? (
        <QuickView
          view={quick}
          cards={quickCards}
          noun={filters.variantes ? 'Opción' : 'Lugar'}
          back={filters.mapa ? 'Volver al mapa' : undefined}
          page={
            <OfferPage
              key={quickRow.key}
              row={quickRow}
              best={cheapestFirst && quick.index === 0}
              place={placeOf(quickRow)}
              from={selected?.label}
              dish={slug}
              tried={tried}
              onGo={(leaves) => quick.go('page', leaves)}
              // With none near, the button would lead back to this same list.
              onNear={
                far
                  ? undefined
                  : () => {
                      // Closing takes back the history entry the view added, and the address bar with it: the filter changes after that, or its URL would be lost.
                      window.addEventListener('popstate', () => update({ cerca: true }), { once: true });
                      // The places of the zone the map was moved to are not the near ones.
                      area.clear();
                      quick.close();
                    }
              }
            />
          }
        />
      ) : null}

      {reading || filters.mapa ? null : <LoadMore sentinelRef={sentinelRef} shown={shown} total={results.length} batch={PAGE} onMore={more} noun={noun} />}
    </div>
  );
}
