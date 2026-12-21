'use client';

import { Bike, Navigation, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAddressUi } from '@/components/address/address-provider';
import { useAddressBook } from '@/components/address/address-store';
import { LoadMore } from '@/components/layout/load-more';
import { ViewToggle } from '@/components/layout/view-toggle';
import { MultiSelect } from '@/components/search/multi-select';
import { EASE_OUT } from '@/components/motion/reveal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { DELIVERY_RADIUS_KM } from '@/lib/addresses';
import { track } from '@/lib/analytics';
import { cityName, count } from '@/lib/format';
import {
  EMPTY_OFFER_FILTERS,
  OFFER_DELIVERY,
  OFFER_SORTS,
  activeOfferCount,
  filterOffers,
  hasVariants,
  measureFrom,
  offerCities,
  offerDeliveries,
  offerFilterNames,
  offerIngredients,
  offerPlace,
  offerQuery,
  offerSorts,
  parseOfferFilters,
  type OfferDelivery,
  type OfferFilters,
  type OfferRow,
  type OfferSort,
} from '@/lib/offer-table';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { OfferCard } from './offer-card';
import { OfferQuickView } from './offer-quick-view';

const PAGE = 25;

function Check({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label htmlFor={id} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
      <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-4 accent-primary" />
      {children}
    </label>
  );
}

/**
 * Every place and line selling a dish, as photo-led cards (a grid from md)
 * or, with the site-wide "Lista" switch at the top, a compact list.
 * Sorts (price both ways, by piece, discount, distance, rating, freshness, name), filters (words,
 * city, price range, known to deliver or not, photo, direct orders, discounts) and one line per place
 * or all of them. A line whose place also publishes its own menu shows both
 * prices and ranks by the lower one; places off the delivery app are lines too. With a saved address, every place is measured from it in
 * the browser: "Más cerca" and "Cerca de <address>" work on any dish page.
 * Tapping a line opens it in the quick view, which steps through the same
 * filtered list. The server renders the first rows in price order
 * (indexable, works without JavaScript); the rest load as the visitor scrolls.
 */
export function OfferTable({ rows, caption, fallbackSort, context }: { rows: OfferRow[]; caption: string; fallbackSort: OfferSort; context: string }) {
  const [filters, setFilters] = useState<OfferFilters>(EMPTY_OFFER_FILTERS);
  const [panelOpen, setPanelOpen] = useState(false);
  const loaded = useRef(false);
  const reported = useRef('');
  const id = useId();
  const { selected } = useAddressBook();
  const { openAddresses } = useAddressUi();

  // A shared link's filters apply once the page is interactive; the first render matches the server's.
  useEffect(() => {
    const initial = parseOfferFilters(new URLSearchParams(window.location.search));
    setFilters(initial);
    // "Con delivery" has its own button in the bar; the other delivery choice lives in the panel.
    if (
      initial.ciudad ||
      initial.min ||
      initial.max ||
      initial.entrega === 'sin' ||
      initial.foto ||
      initial.directo ||
      initial.oferta ||
      initial.variantes ||
      initial.compartir ||
      initial.con.length > 0
    )
      setPanelOpen(true);
    loaded.current = true;
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    const query = offerQuery(filters);
    window.history.replaceState(window.history.state, '', query ? `?${query}` : window.location.pathname);
    // Analytics get which filters are in use, never the words typed.
    const names = offerFilterNames(filters);
    if (names && names !== reported.current) track({ name: 'filter_apply', params: { filters: `tabla:${names}` } });
    reported.current = names;
  }, [filters]);

  // Distances from the visitor's address replace the page's own; "cerca" means nothing without one.
  const measured = useMemo(() => (selected ? measureFrom(rows, selected) : rows), [rows, selected]);
  const near = Boolean(selected) && filters.cerca;
  const canMeasure = rows.some((row) => row.lat != null);

  const sorts = useMemo(() => offerSorts(measured), [measured]);
  const cities = useMemo(() => offerCities(measured), [measured]);
  const variants = useMemo(() => hasVariants(measured), [measured]);
  const deliveries = useMemo(() => offerDeliveries(rows), [rows]);
  const anyDirect = rows.some((row) => row.direct);
  const anyDiscount = rows.some((row) => row.originalPrice != null);
  const anyPhoto = rows.some((row) => row.image);
  // What the photo model saw (scripts/taxonomy/photos.ts): only offered when some photo says it.
  const anyLook = rows.some((row) => row.look);
  const anyShared = rows.some((row) => row.look?.shared);
  const ingredients = useMemo(() => offerIngredients(rows), [rows]);
  const places = useMemo(() => new Set(rows.map((row) => row.vendorId)).size, [rows]);

  const base = sorts.includes(fallbackSort) ? fallbackSort : 'precio';
  const sort = filters.orden && sorts.includes(filters.orden) ? filters.orden : base;
  const results = useMemo(() => filterOffers(measured, { ...filters, cerca: near, orden: sort }, base), [measured, filters, near, sort, base]);
  const { shown, more, sentinelRef } = useProgressiveList(results.length, { page: PAGE, view: offerQuery(filters) });
  const visible = results.slice(0, shown);

  // The quick view keeps its last line while it fades out: `index` stays, `open` goes false.
  const [quick, setQuick] = useState<{ index: number | null; open: boolean }>({ index: null, open: false });
  const openQuick = (index: number) => {
    setQuick({ index, open: true });
    track({ name: 'quick_view_open', params: { context, index, total: results.length } });
  };
  const stepQuick = (index: number, direction: 'prev' | 'next') => {
    setQuick({ index, open: true });
    // Stepping past the cards in view shows the next batch, so closing lands on the card of the line last seen.
    if (index >= shown) more();
    track({ name: 'quick_view_navigate', params: { context, direction } });
  };
  const withCity = cities.length > 1;
  const placeOf = (row: OfferRow) => offerPlace(row, { from: selected?.label, withCity });

  const update = (patch: Partial<OfferFilters>) => setFilters((current) => ({ ...current, ...patch }));
  const clear = () => setFilters({ ...EMPTY_OFFER_FILTERS, orden: filters.orden, variantes: filters.variantes });
  const active = activeOfferCount(filters);
  const panelCount =
    [filters.ciudad, filters.min, filters.max, filters.entrega === 'sin', filters.foto, filters.directo, filters.oferta, filters.variantes, filters.compartir].filter(Boolean)
      .length + filters.con.length;
  const cheapestFirst = (sort === 'precio' || sort === 'unidad') && active === 0;
  const noun = filters.variantes ? 'opciones' : 'lugares';
  const total = filters.variantes ? rows.length : places;

  return (
    <div>
      <div role="search" aria-label="Filtrar lugares" className="mb-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <label htmlFor={`${id}-texto`} className="sr-only">
              Buscar local, variante o calle
            </label>
            <Input
              id={`${id}-texto`}
              type="search"
              placeholder="Buscar local, variante o calle"
              value={filters.texto}
              onChange={(event) => update({ texto: event.target.value })}
              className="h-10 pl-9"
            />
          </div>
          <label className="sr-only" htmlFor={`${id}-orden`}>
            Orden
          </label>
          <NativeSelect id={`${id}-orden`} className="w-auto" value={sort} onChange={(event) => update({ orden: event.target.value as OfferSort })}>
            {sorts.map((key) => (
              <option key={key} value={key}>
                {key === 'cerca' && selected ? `Más cerca de ${selected.label}` : OFFER_SORTS[key]}
              </option>
            ))}
          </NativeSelect>
          {selected && canMeasure ? (
            <Button variant={near ? 'secondary' : 'outline'} aria-pressed={near} onClick={() => update({ cerca: !near })}>
              <Navigation aria-hidden="true" />
              Cerca de {selected.label}
            </Button>
          ) : canMeasure ? (
            <Button variant="outline" onClick={() => openAddresses({ adding: true })}>
              <Plus aria-hidden="true" />
              Tu dirección
            </Button>
          ) : null}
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
          <Button variant={panelOpen ? 'secondary' : 'outline'} aria-expanded={panelOpen} aria-controls={`${id}-panel`} onClick={() => setPanelOpen((open) => !open)}>
            <SlidersHorizontal aria-hidden="true" />
            Filtros
            {panelCount > 0 ? <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{panelCount}</span> : null}
          </Button>
          {active > 0 ? (
            <Button variant="ghost" onClick={clear}>
              <X aria-hidden="true" />
              Quitar filtros
            </Button>
          ) : null}
          <ViewToggle context={context} className="ml-auto" />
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
                {cities.length > 1 ? (
                  <div className="space-y-1.5">
                    <label htmlFor={`${id}-ciudad`} className="text-sm font-medium">
                      Ciudad
                    </label>
                    <NativeSelect id={`${id}-ciudad`} value={filters.ciudad ?? ''} onChange={(event) => update({ ciudad: event.target.value || undefined })}>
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
                    <label htmlFor={`${id}-min`} className="sr-only">
                      Precio desde
                    </label>
                    <Input
                      id={`${id}-min`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={50}
                      placeholder="Desde $"
                      value={filters.min ?? ''}
                      onChange={(event) => update({ min: Number(event.target.value) > 0 ? Math.round(Number(event.target.value)) : undefined })}
                    />
                    <label htmlFor={`${id}-max`} className="sr-only">
                      Precio hasta
                    </label>
                    <Input
                      id={`${id}-max`}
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
                    <label htmlFor={`${id}-entrega`} className="text-sm font-medium">
                      Delivery
                    </label>
                    <NativeSelect
                      id={`${id}-entrega`}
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
                    id={`${id}-con`}
                    label="Se ve en la foto"
                    allLabel="Cualquier ingrediente"
                    options={ingredients}
                    value={filters.con}
                    onChange={(values) => update({ con: values })}
                  />
                ) : null}
                <div className="space-y-0.5 sm:col-span-2">
                  {variants ? (
                    <Check id={`${id}-variantes`} checked={filters.variantes} onChange={(checked) => update({ variantes: checked })}>
                      Ver todas las opciones de cada local (tamaños y variantes)
                    </Check>
                  ) : null}
                  {anyPhoto ? (
                    <Check id={`${id}-foto`} checked={filters.foto} onChange={(checked) => update({ foto: checked })}>
                      {anyLook ? 'Solo con foto real del plato (sin imágenes de marca ni dibujos)' : 'Solo con foto'}
                    </Check>
                  ) : null}
                  {anyShared ? (
                    <Check id={`${id}-compartir`} checked={filters.compartir} onChange={(checked) => update({ compartir: checked })}>
                      Para compartir (la foto muestra una porción grande o varias)
                    </Check>
                  ) : null}
                  {anyDirect ? (
                    <Check id={`${id}-directo`} checked={filters.directo} onChange={(checked) => update({ directo: checked })}>
                      Solo con pedido directo (teléfono o WhatsApp)
                    </Check>
                  ) : null}
                  {anyDiscount ? (
                    <Check id={`${id}-oferta`} checked={filters.oferta} onChange={(checked) => update({ oferta: checked })}>
                      Solo con descuento
                    </Check>
                  ) : null}
                </div>
              </div>
            </m.div>
          ) : null}
        </AnimatePresence>

        <p className="tabular text-sm text-muted-foreground" aria-live="polite">
          {results.length === total ? `${count(total)} ${noun}` : `${count(results.length)} de ${count(total)} ${noun}`}
          {near && selected ? ` a menos de ${DELIVERY_RADIUS_KM} km de ${selected.label}, la distancia a la que suelen enviar. Cada local elige su zona: confirmalo al pedir.` : ''}
        </p>
      </div>

      {results.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/50 px-4 py-8 text-center text-muted-foreground">
          <p>Ningún lugar cumple todos esos filtros.</p>
          <Button variant="outline" className="mt-3" onClick={clear}>
            Quitar filtros
          </Button>
        </div>
      ) : (
        <>
          {/* One card per line, the photo leading: a column on phones, a grid from md. The list view is one column of rows. */}
          <ol className="grid gap-4 view-list:gap-3 view-cards:md:grid-cols-2 view-cards:md:gap-5 view-cards:lg:grid-cols-3" aria-label={caption}>
            {visible.map((row, index) => (
              // The cell stretches to its row and the card fills it, so every card of a row is as tall as the tallest; min-w-0 keeps a long line from widening the column.
              <li key={row.key} className="flex min-w-0">
                <OfferCard row={row} rank={index + 1} best={cheapestFirst && index === 0} place={placeOf(row)} onOpen={() => openQuick(index)} />
              </li>
            ))}
          </ol>

          <OfferQuickView
            rows={results}
            index={quick.index}
            open={quick.open}
            onIndexChange={stepQuick}
            onClose={() => setQuick((current) => ({ ...current, open: false }))}
            from={selected?.label}
            withCity={withCity}
            noun={filters.variantes ? 'opción' : 'lugar'}
            cheapestFirst={cheapestFirst}
          />
        </>
      )}

      <LoadMore sentinelRef={sentinelRef} shown={shown} total={results.length} batch={PAGE} onMore={more} noun={noun} />
    </div>
  );
}
