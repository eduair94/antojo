'use client';

import { ArrowDown, ArrowUp, ArrowUpDown, MapPin, Navigation, Phone, Plus, Search, SlidersHorizontal, Star, X } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import Link from 'next/link';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAddressUi } from '@/components/address/address-provider';
import { useAddressBook } from '@/components/address/address-store';
import { GalleryRoot, GalleryThumb, type GalleryPhoto } from '@/components/gallery/photo-gallery';
import { LoadMore } from '@/components/layout/load-more';
import { EASE_OUT } from '@/components/motion/reveal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { DELIVERY_RADIUS_KM } from '@/lib/addresses';
import { track } from '@/lib/analytics';
import { cityName, count, distance, price, seen, thumbnail } from '@/lib/format';
import {
  EMPTY_OFFER_FILTERS,
  OFFER_SORTS,
  activeOfferCount,
  discountPct,
  filterOffers,
  hasVariants,
  measureFrom,
  offerCities,
  offerFilterNames,
  offerQuery,
  offerSorts,
  parseOfferFilters,
  type OfferFilters,
  type OfferRow,
  type OfferSort,
} from '@/lib/offer-table';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { cn } from '@/lib/utils';

const PAGE = 25;

/** A column header that sorts the table; `asc`/`desc` are the orders it toggles between. */
function SortHeader({
  label,
  current,
  asc,
  desc,
  onSort,
  className,
}: {
  label: string;
  current: OfferSort;
  asc: OfferSort;
  desc?: OfferSort;
  onSort: (sort: OfferSort) => void;
  className?: string;
}) {
  const direction = current === asc ? 'ascending' : current === desc ? 'descending' : 'none';
  const Icon = direction === 'ascending' ? ArrowUp : direction === 'descending' ? ArrowDown : ArrowUpDown;
  const next = direction === 'ascending' && desc ? desc : asc;
  return (
    <th scope="col" aria-sort={direction} className={cn('px-2 py-1 font-medium sm:px-3', className)}>
      <button
        type="button"
        onClick={() => onSort(next)}
        className="-mx-2 inline-flex h-10 items-center gap-1 rounded-md px-2 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {label}
        <Icon className={cn('size-3.5', direction === 'none' && 'opacity-50')} aria-hidden="true" />
      </button>
    </th>
  );
}

function Check({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label htmlFor={id} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
      <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-4 accent-primary" />
      {children}
    </label>
  );
}

/**
 * Every place and line selling a dish, as a table: sorts (price both ways,
 * by piece, discount, distance, rating, freshness, name), filters (words,
 * city, price range, photo, direct orders, discounts) and one line per place
 * or all of them. With a saved address, every place is measured from it in
 * the browser: "Más cerca" and "Cerca de <address>" work on any dish page.
 * The server renders the first rows in price order (indexable,
 * works without JavaScript); the rest load as the visitor scrolls.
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
    if (initial.ciudad || initial.min || initial.max || initial.foto || initial.directo || initial.oferta || initial.variantes) setPanelOpen(true);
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
  const anyDirect = rows.some((row) => row.direct);
  const anyDiscount = rows.some((row) => row.originalPrice != null);
  const anyPhoto = rows.some((row) => row.image);
  const places = useMemo(() => new Set(rows.map((row) => row.vendorId)).size, [rows]);

  const base = sorts.includes(fallbackSort) ? fallbackSort : 'precio';
  const sort = filters.orden && sorts.includes(filters.orden) ? filters.orden : base;
  const results = useMemo(() => filterOffers(measured, { ...filters, cerca: near, orden: sort }, base), [measured, filters, near, sort, base]);
  const { shown, more, sentinelRef } = useProgressiveList(results.length, { page: PAGE, view: offerQuery(filters) });
  const visible = results.slice(0, shown);

  // Every photo of the filtered list goes in the gallery, so it pages past the rows in view.
  const { photos, photoIndex } = useMemo(() => {
    const list: GalleryPhoto[] = [];
    const index = new Map<string, number>();
    for (const row of results) {
      if (!row.image) continue;
      index.set(row.key, list.length);
      list.push({
        src: thumbnail(row.image, 600),
        alt: `${row.product}, foto publicada por ${row.vendor ?? 'el local'}`,
        title: row.product,
        detail: [row.vendor, price(row.price), seen(row.observedAt)].filter(Boolean).join(' · '),
      });
    }
    return { photos: list, photoIndex: index };
  }, [results]);

  const update = (patch: Partial<OfferFilters>) => setFilters((current) => ({ ...current, ...patch }));
  const clear = () => setFilters({ ...EMPTY_OFFER_FILTERS, orden: filters.orden, variantes: filters.variantes });
  const active = activeOfferCount(filters);
  const panelCount = [filters.ciudad, filters.min, filters.max, filters.foto, filters.directo, filters.oferta, filters.variantes].filter(Boolean).length;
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
                <div className="space-y-0.5 sm:col-span-2">
                  {variants ? (
                    <Check id={`${id}-variantes`} checked={filters.variantes} onChange={(checked) => update({ variantes: checked })}>
                      Ver todas las opciones de cada local (tamaños y variantes)
                    </Check>
                  ) : null}
                  {anyPhoto ? (
                    <Check id={`${id}-foto`} checked={filters.foto} onChange={(checked) => update({ foto: checked })}>
                      Solo con foto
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
          {near && selected
            ? ` a menos de ${DELIVERY_RADIUS_KM} km de ${selected.label}, la distancia a la que suelen enviar. Cada local elige su zona: confirmalo al pedir.`
            : ''}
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
        <GalleryRoot photos={photos} label="Fotos de los locales" context={context}>
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full table-fixed border-collapse text-left">
              <caption className="sr-only">{caption}</caption>
              <thead className="border-b border-border bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="w-11 px-2 py-1 font-medium sm:w-14 sm:px-3">
                    <span className="sr-only">Puesto</span>#
                  </th>
                  <SortHeader label="Local" current={sort} asc="local" onSort={(next) => update({ orden: next })} />
                  <SortHeader label="Visto" current={sort} asc="reciente" onSort={(next) => update({ orden: next })} className="hidden w-32 md:table-cell" />
                  <SortHeader label="Precio" current={sort} asc="precio" desc="precio-desc" onSort={(next) => update({ orden: next })} className="w-28 text-right sm:w-36" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visible.map((row, index) => {
                  const rank = index + 1;
                  const best = cheapestFirst && index === 0;
                  const photo = photoIndex.get(row.key);
                  const away = distance(row.distanceMeters);
                  const where = away && selected ? [row.street, `a ${away} de ${selected.label}`].filter(Boolean).join(' · ') : (away ?? row.street);
                  const off = discountPct(row);
                  return (
                    <tr key={row.key} className={cn('align-middle', best && 'bg-gilt/15')}>
                      <td className="px-2 py-3 sm:px-3">
                        <span
                          className={cn(
                            'tabular flex size-8 items-center justify-center rounded-full text-sm font-semibold',
                            best ? 'bg-ember text-ember-foreground' : 'bg-muted text-muted-foreground',
                          )}
                          aria-label={best ? `Puesto ${rank}, el más barato` : `Puesto ${rank}`}
                        >
                          {rank}
                        </span>
                      </td>
                      <td className="py-3 pr-2 sm:pr-3">
                        <div className="flex min-w-0 items-center gap-3">
                          {photo != null ? (
                            <GalleryThumb index={photo} label={`Ver foto de ${row.product} en ${row.vendor ?? 'el local'}`} className="size-14 shrink-0 sm:size-16">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={thumbnail(row.image!, 64)} alt="" width={64} height={64} loading="lazy" className="size-full object-cover" />
                            </GalleryThumb>
                          ) : (
                            <span className="size-14 shrink-0 rounded-lg bg-muted sm:size-16" aria-hidden="true" />
                          )}
                          <div className="min-w-0 flex-1">
                            <Link href={`/local/${row.vendorId}`} className="block truncate font-semibold text-foreground underline-offset-4 hover:underline">
                              {row.vendor ?? 'Local sin nombre'}
                            </Link>
                            <p className="line-clamp-2 text-sm text-muted-foreground sm:line-clamp-1">
                              {row.product}
                              <span className="md:hidden" suppressHydrationWarning>
                                {' '}
                                · {seen(row.observedAt)}
                              </span>
                            </p>
                            {where || row.direct || row.rating || (row.city && cities.length > 1) ? (
                              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                                {where ? (
                                  <span className="flex min-w-0 items-center gap-1">
                                    <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                                    <span className="truncate">
                                      {where}
                                      {row.city && cities.length > 1 ? `, ${cityName(row.city)}` : ''}
                                    </span>
                                  </span>
                                ) : row.city && cities.length > 1 ? (
                                  <span>{cityName(row.city)}</span>
                                ) : null}
                                {row.rating ? (
                                  <span className="tabular flex items-center gap-1">
                                    <Star className="size-3.5 fill-current text-gilt" aria-hidden="true" />
                                    <span className="sr-only">Puntaje</span>
                                    {row.rating.toLocaleString('es-UY', { maximumFractionDigits: 1 })}
                                  </span>
                                ) : null}
                                {row.direct ? (
                                  <span className="flex items-center gap-1 font-medium text-primary">
                                    <Phone className="size-3.5" aria-hidden="true" />
                                    Pedido directo
                                  </span>
                                ) : null}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="hidden px-3 py-3 text-sm text-muted-foreground md:table-cell" suppressHydrationWarning>
                        {seen(row.observedAt).replace(/^visto /, '')}
                      </td>
                      <td className="px-2 py-3 text-right sm:px-3">
                        {row.originalPrice ? (
                          <span className="tabular block text-xs text-muted-foreground">
                            <s>{price(row.originalPrice)}</s> <span className="font-medium text-primary">-{off} %</span>
                          </span>
                        ) : null}
                        <span className={cn('tabular text-lg font-bold sm:text-xl', best ? 'text-ember' : 'text-foreground')}>{price(row.price)}</span>
                        {row.units ? (
                          <span className="tabular block text-xs text-muted-foreground">
                            x{row.units} · {price(row.unitPrice)} c/u
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </GalleryRoot>
      )}

      <LoadMore sentinelRef={sentinelRef} shown={shown} total={results.length} batch={PAGE} onMore={more} noun={noun} />
    </div>
  );
}
