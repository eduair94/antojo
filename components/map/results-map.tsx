'use client';

import { List, LoaderCircle, LocateFixed, Maximize2, RotateCw, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import { LoadMore } from '@/components/layout/load-more';
import { CHIP } from '@/components/search/applied-filters';
import { Button } from '@/components/ui/button';
import { inUruguay } from '@/lib/addresses';
import { track } from '@/lib/analytics';
import { count } from '@/lib/format';
import { MONTEVIDEO_POINT, pinsFromRows } from '@/lib/map';
import type { OfferRow } from '@/lib/offer-table';
import { useDesktop } from '@/lib/use-desktop';
import { useLocate } from '@/lib/use-locate';
import { useOverlayBack } from '@/lib/use-overlay-back';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { cn } from '@/lib/utils';
import { FullScreen } from './full-screen';
import { MapCanvas, type LatLng, type MapView } from './map-canvas';
import { MapCard, MapListItem } from './map-card';
import { MAP_HEIGHT } from './map-loading';

const LIST_BATCH = 30;
/** What the card covers at the foot of the map: a pin under it comes up. */
const CARD_ROOM = 210;
/** Pins closer than this (about 10 m) are one point to a finger. */
const samePoint = (a: LatLng, b: LatLng) => a.lat.toFixed(4) === b.lat.toFixed(4) && a.lng.toFixed(4) === b.lng.toFixed(4);

/** A filter in use. In a page the server draws, taking it off is a link. */
export type MapChip = { key: string; label: string } & ({ href: string } | { onRemove: () => void });

/**
 * A list of places as a map: the same rows, one pin per place with its price.
 * It sits in the page where the list was, and one button takes it to the whole
 * screen, where it brings along what the page had around it: the filters, how
 * many places there are, each filter in use, and on a wide screen the list.
 *
 * Back closes one thing at a time: the filters, the place, the full screen.
 * A pin opens a card; the card opens the quick view of the list (`onOpen`).
 * `onArea` looks for places where the visitor moved the map, and `onLocate`
 * around them; neither point is kept nor reaches analytics.
 * For the browser only: load it with `dynamic` and `ssr: false`.
 */
export function ResultsMap({
  rows,
  placeOf,
  context,
  label,
  user,
  fitKey,
  page,
  busy,
  note,
  empty,
  filters,
  order,
  chips,
  onOpen,
  onArea,
  onLocate,
  onLeave,
}: {
  /** The rows of the list, filtered and in its order. */
  rows: readonly OfferRow[];
  placeOf: (row: OfferRow) => string | null;
  context: string;
  /** What the map is of, for who does not see it. */
  label: string;
  user: LatLng | null;
  /** Changes with the place searched: the map frames its places again. Not with a filter. */
  fitKey: string;
  /** The page's own URL, when a filter changes it under the open map (useOverlayBack). */
  page?: string;
  busy: boolean;
  note?: string;
  /** Why there is nothing, and what to do about it. */
  empty: ReactNode;
  /** The button that opens the filters, for the full screen. */
  filters: ReactNode;
  /** The order of the list beside the map. */
  order?: ReactNode;
  chips: readonly MapChip[];
  onOpen: (row: OfferRow, element: HTMLElement) => void;
  onArea: (view: MapView) => void;
  onLocate: (point: LatLng) => void;
  /** Back to the list. */
  onLeave: () => void;
}) {
  const [full, setFull] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [moved, setMoved] = useState<MapView | null>(null);
  const [abroad, setAbroad] = useState(false);
  const desktop = useDesktop();
  const list = useRef<HTMLUListElement>(null);
  const grow = useRef<HTMLButtonElement>(null);

  const { pins, rowOf, unplaced } = useMemo(() => pinsFromRows(rows), [rows]);
  // One line per place, in the order of the list; the ones no map can show too.
  const places = useMemo(() => {
    const seen = new Set<string>();
    return rows.filter(({ vendorId }) => !seen.has(vendorId) && seen.add(vendorId)).map((row) => rowOf.get(row.vendorId) ?? row);
  }, [rows, rowOf]);
  const selected = (selectedId && rowOf.get(selectedId)) || null;
  const here = selected && pins.find(({ id }) => id === selected.vendorId);
  const others = here ? pins.filter((pin) => samePoint(pin, here)).length - 1 : 0;
  const progressive = useProgressiveList(places.length, { page: LIST_BATCH, view: `mapa:${fitKey}` });

  const resize = (next: boolean) => {
    setFull(next);
    setSelectedId(null);
    track({ name: 'map_fullscreen', params: { open: next ? 1 : 0, context } });
  };
  useOverlayBack(full && selected != null, () => setSelectedId(null));
  // While a search is read too: its answer writes the entry again, also when the URL is the same.
  useOverlayBack(full, () => resize(false), page && `${page} ${busy}`);

  // Another search: what was open belongs to the one before.
  useEffect(() => {
    setSelectedId(null);
    setMoved(null);
  }, [page, fitKey]);

  // The card closed with the focus inside it: it goes back to the map, not to a page that cannot take it.
  const frame = useRef<HTMLElement>(null);
  useEffect(() => {
    if (full && !selected && document.activeElement === document.body) frame.current?.focus({ preventScroll: true });
  }, [full, selected]);

  const wasFull = useRef(false);
  useEffect(() => {
    if (wasFull.current && !full) grow.current?.focus({ preventScroll: true });
    wasFull.current = full;
  }, [full]);

  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => {
      // A dialog over the map takes its own Escape.
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (selected) setSelectedId(null);
      else resize(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full, selected]);

  const { state: locating, locate } = useLocate((point) => {
    // The catalog covers Uruguay only.
    setAbroad(!inUruguay(point.lat, point.lng));
    if (inUruguay(point.lat, point.lng)) onLocate(point);
  });

  const pick = (id: string | null, from: 'map' | 'list') => {
    setSelectedId(id);
    const row = id && rowOf.get(id);
    if (!row) return;
    track({ name: 'map_select', params: { source: row.source, from } });
    if (from === 'map') requestAnimationFrame(() => list.current?.querySelector(`[data-pin="${CSS.escape(row.vendorId)}"]`)?.scrollIntoView({ block: 'nearest' }));
  };

  const beside = full && desktop;
  const notes = [note, unplaced > 0 ? `${count(unplaced)} sin ubicación: ${unplaced === 1 ? 'está' : 'están'} solo en la lista.` : null].filter(Boolean).join(' ');
  const warning = abroad
    ? 'Estás fuera de Uruguay, y acá solo hay lugares del país.'
    : locating === 'denied'
      ? 'No pudimos usar tu ubicación. Mové el mapa hasta tu zona y tocá «Buscar en esta zona».'
      : null;

  return (
    <div>
      <FullScreen full={full} label={label} className={MAP_HEIGHT}>
        <section ref={frame} tabIndex={-1} aria-label={label} className={cn('flex h-full flex-col outline-none', !full && 'overflow-hidden rounded-2xl border border-border')}>
          {full ? (
            <header className="shrink-0 space-y-2 border-b border-border px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
              <div className="flex items-center gap-2">
                <div className="max-sm:[&_svg]:hidden">{filters}</div>
                <p role="status" className="tabular min-w-0 flex-1 truncate text-sm font-medium">
                  {count(pins.length)} {pins.length === 1 ? 'lugar' : 'lugares'}
                </p>
                <Button variant="outline" onClick={onLeave}>
                  <List className="max-sm:hidden" aria-hidden="true" />
                  Lista
                </Button>
                <Button onClick={() => resize(false)}>
                  <X className="max-sm:hidden" aria-hidden="true" />
                  Salir
                </Button>
              </div>
              {chips.length > 0 ? (
                <CollapsibleRow label="Filtros aplicados" itemHeight="2rem" openClassName="max-h-[30dvh] overflow-y-auto">
                  {chips.map((chip) => {
                    const content = (
                      <>
                        <span className="truncate">{chip.label}</span>
                        <X className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="sr-only">(quitar filtro)</span>
                      </>
                    );
                    return (
                      <li key={chip.key} className="max-w-full">
                        {'href' in chip ? (
                          <Link href={chip.href} scroll={false} className={cn(CHIP, 'max-w-full')}>
                            {content}
                          </Link>
                        ) : (
                          <button type="button" onClick={chip.onRemove} className={cn(CHIP, 'max-w-full')}>
                            {content}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </CollapsibleRow>
              ) : null}
              {notes ? <p className="text-xs text-muted-foreground">{notes}</p> : null}
            </header>
          ) : null}

          <div className="flex min-h-0 flex-1">
            {beside ? (
              <div className="w-96 shrink-0 space-y-3 overflow-y-auto overscroll-contain border-r border-border p-3">
                {order}
                <ul ref={list} aria-label="Lugares en el mapa" className="space-y-2">
                  {places.slice(0, progressive.shown).map((row) => (
                    <li key={row.vendorId} data-pin={row.vendorId}>
                      <MapListItem
                        row={row}
                        place={placeOf(row)}
                        selected={row.vendorId === selectedId}
                        onHover={(on) => setHoveredId(on ? row.vendorId : null)}
                        onPick={(element) => (rowOf.has(row.vendorId) ? pick(row.vendorId, 'list') : onOpen(row, element))}
                      />
                    </li>
                  ))}
                </ul>
                <LoadMore sentinelRef={progressive.sentinelRef} shown={progressive.shown} total={places.length} batch={LIST_BATCH} onMore={progressive.more} noun="lugares" />
              </div>
            ) : null}

            {/* Recordings never hold where somebody is looking. */}
            <div className="relative min-w-0 flex-1" data-clarity-mask="true">
              <MapCanvas
                pins={pins}
                center={user ?? MONTEVIDEO_POINT}
                radiusKm={null}
                user={user}
                selectedId={selectedId}
                hoveredId={hoveredId}
                fitKey={fitKey}
                padding={{ top: full ? 56 : 72, bottom: selected ? CARD_ROOM : 48, left: 36, right: 36 }}
                inPage={!full}
                onSelect={(id) => pick(id, 'map')}
                onMoved={setMoved}
                className="h-full w-full"
              />
              {full ? null : (
                <Button ref={grow} variant="outline" onClick={() => resize(true)} className="absolute top-3 left-3 z-10 bg-background shadow-md">
                  <Maximize2 aria-hidden="true" />
                  Pantalla completa
                </Button>
              )}
              <div className={cn('pointer-events-none absolute inset-x-3 z-10 flex flex-col items-center gap-2 lg:inset-x-14', full ? 'top-3' : 'top-16 lg:top-3')}>
                {busy ? (
                  <span role="status" className="inline-flex h-10 items-center gap-2 rounded-full bg-card px-4 text-sm shadow-md">
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    Buscando lugares…
                  </span>
                ) : moved && inUruguay(moved.center.lat, moved.center.lng) ? (
                  <Button
                    onClick={() => {
                      setMoved(null);
                      setSelectedId(null);
                      track({ name: 'map_area', params: { context } });
                      onArea(moved);
                    }}
                    className="pointer-events-auto rounded-full shadow-md"
                  >
                    <RotateCw aria-hidden="true" />
                    Buscar en esta zona
                  </Button>
                ) : null}
                {warning ? (
                  <p role="alert" className="rounded-lg bg-card px-3 py-2 text-sm shadow-md">
                    {warning}
                  </p>
                ) : null}
              </div>
              {pins.length === 0 && !busy ? (
                <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
                  <div className="pointer-events-auto max-w-sm rounded-2xl bg-card p-5 text-center text-sm shadow-md">{empty}</div>
                </div>
              ) : null}
              {/* Over the map's credit only while a place is open. */}
              <div
                className={cn(
                  'pointer-events-none absolute inset-x-3 z-10 flex flex-col items-end gap-2',
                  selected ? 'bottom-[max(0.75rem,env(safe-area-inset-bottom))]' : 'bottom-11',
                )}
              >
                <Button
                  variant="outline"
                  size="icon"
                  onClick={locate}
                  disabled={locating === 'locating'}
                  aria-label="Buscar cerca de mi ubicación"
                  className="pointer-events-auto size-11 rounded-full bg-background shadow-md"
                >
                  {locating === 'locating' ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <LocateFixed aria-hidden="true" />}
                </Button>
                {selected ? (
                  <div className="pointer-events-auto flex w-full justify-center">
                    <MapCard row={selected} place={placeOf(selected)} others={others} onOpen={(element) => onOpen(selected, element)} onClose={() => setSelectedId(null)} />
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      </FullScreen>
      <p className="mt-2 text-xs text-muted-foreground">{[notes, 'Mapa © OpenStreetMap.'].filter(Boolean).join(' ')}</p>
    </div>
  );
}
