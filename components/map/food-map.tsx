'use client';

import { LoaderCircle, LocateFixed, RotateCw, Search, Store, X } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addressStore, useAddressBook } from '@/components/address/address-store';
import { DietIcon } from '@/components/dish/diet-tags';
import { LoadMore } from '@/components/layout/load-more';
import { DIET_HINT } from '@/components/search/form-fields';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/analytics';
import { count } from '@/lib/format';
import { holidayNote } from '@/lib/holidays';
import { inUruguay, selectedAddress } from '@/lib/addresses';
import { HOURS_BATCH, activeFilters, addressMove, filterPins, hasMapSearch, mapApiHref, mapHref, sortPins, submitSearch, type MapPin, type MapState } from '@/lib/map';
import type { MapResult } from '@/lib/map-data';
import { openStatus, type Interval } from '@/lib/opening';
import { coeliacRule, dietWords } from '@/lib/diet-pages';
import { DIET_SLUGS, DIETS } from '@/lib/taxonomy/schema';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { cn } from '@/lib/utils';
import { MapCanvas, type LatLng, type MapView } from './map-canvas';
import { MapFilters, type FilterChange } from './map-filters';
import { MapSheet, type SheetSnap } from './map-sheet';
import { PinCard } from './pin-card';

/** "Abierto ahora" reads the hours of at most this many places, nearest first. */
const HOURS_LIMIT = 150;
const LIST_BATCH = 40;
const SEARCH_FAILED = 'No pudimos buscar ahora. Probá de nuevo en un rato.';
const OUTSIDE = 'Ese punto queda fuera de Uruguay: mové el mapa a una zona del país.';

const SUGGESTION =
  'inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-sm font-medium transition-colors hover:border-primary/40 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none';

type Hours = Record<string, Interval[] | null>;

/** Hours of up to HOURS_BATCH pins (ids sorted, so the same set is the same URL); a busy server gets two more tries. Null when it cannot say. */
async function fetchHours(ids: string[]): Promise<Hours | null> {
  const url = `/api/mapa/horarios?ids=${[...ids].sort().join(',')}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url);
      if (response.ok) return ((await response.json()) as { hours?: Hours }).hours ?? null;
      if (response.status !== 429 && response.status !== 503) return null;
    } catch {
      return null;
    }
    await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
  }
  return null;
}

type Locate = 'idle' | 'locating' | 'denied';

export interface Suggestion {
  slug: string;
  name: string;
}

function useDesktop(): boolean {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const update = () => setDesktop(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return desktop;
}

/** Open (true), closed (false) or unknown (null) at `now`, from week spans. */
function isOpen(intervals: Interval[] | null, now: Date): boolean | null {
  const status = openStatus(intervals ? { intervals, source: 'app' } : null, now);
  return status.state === 'unknown' ? null : status.state === 'open';
}

/** The time, ticking every minute, so "Abierto" turns into "Cerrado" on a page left open. */
function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/**
 * /mapa in the browser: the dish search (or every place around, with a menu
 * or without one), the filters, the map and the list
 * (a sheet on phones, a column on desktop). The page renders the first
 * search; later ones go through /api/mapa without leaving the page, and the
 * URL follows (history.replaceState). A diet or discount can change which
 * line a pin represents. Other filters apply to the pins already loaded.
 */
export function FoodMap({
  initialState,
  initial,
  initialError,
  suggestions,
}: {
  initialState: MapState;
  initial: MapResult | null;
  initialError: string | null;
  suggestions: Suggestion[];
}) {
  const [state, setState] = useState(initialState);
  const [result, setResult] = useState<MapResult | null>(initial);
  const [error, setError] = useState<string | null>(initialError);
  const [loading, setLoading] = useState(false);
  const [fitKey, setFitKey] = useState('initial');
  const [user, setUser] = useState<LatLng | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pending, setPending] = useState<MapView | null>(null);
  // Week spans per pin as read (null: the place publishes none); open or closed is worked out each minute.
  const [hours, setHours] = useState<ReadonlyMap<string, Interval[] | null>>(new Map());
  const now = useMinute();
  const [hoursLoading, setHoursLoading] = useState(false);
  const [snap, setSnap] = useState<SheetSnap>('peek');
  const [sheetHeight, setSheetHeight] = useState(120);
  const [controlsHeight, setControlsHeight] = useState(120);
  const [locate, setLocate] = useState<Locate>('idle');
  const [text, setText] = useState(initialState.plato ? '' : (initialState.q ?? ''));
  // Said when the button cannot search what was typed (nothing, or one letter).
  const [hint, setHint] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const desktop = useDesktop();
  const controls = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const request = useRef<AbortController | null>(null);
  const { book } = useAddressBook();
  const lastBook = useRef<typeof book | null>(null);
  const moved = useRef(false);
  const lastAddress = useRef<string | null | undefined>(undefined);
  const stateRef = useRef(state);
  stateRef.current = state;
  const root = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState<number | null>(null);

  const writeUrl = useCallback((next: MapState) => {
    // Let Next update useSearchParams as well, so ad requests stop when the URL gains a point.
    window.history.replaceState(null, '', mapHref(next));
  }, []);

  const search = useCallback(
    async (next: MapState) => {
      setPending(null);
      // The catalog covers Uruguay only: a point outside would be answered for Montevideo, off screen.
      if (next.located && !inUruguay(next.lat, next.lng)) {
        setError(OUTSIDE);
        return;
      }
      setState(next);
      setSelectedId(null);
      writeUrl(next);
      // The map frames the new circle at once, with or without a dish, before the pins arrive.
      setFitKey(`${next.lat},${next.lng},${next.radio}`);
      request.current?.abort();
      if (!hasMapSearch(next)) {
        setResult(null);
        setError(null);
        setLoading(false);
        return;
      }
      const controller = new AbortController();
      request.current = controller;
      setLoading(true);
      try {
        const response = await fetch(mapApiHref(next), { signal: controller.signal });
        // A proxy's error page is HTML: never show its text.
        const body = (await response.json().catch(() => null)) as (MapResult & { error?: string }) | null;
        if (controller.signal.aborted) return;
        if (!response.ok || !body?.pins) throw new Error(body?.error ?? SEARCH_FAILED);
        setResult(body);
        setError(null);
        track({
          name: 'map_search',
          params: { search_term: body.dish?.name ?? next.q ?? (next.lugares ? 'lugares' : next.dieta.join(',')), results: body.pins.length, radius: next.radio },
        });
      } catch (caught) {
        if (controller.signal.aborted) return;
        // The old dish's pins would answer a question nobody asked any more.
        setResult(null);
        setError(caught instanceof Error ? caught.message : SEARCH_FAILED);
      } finally {
        if (request.current === controller) setLoading(false);
      }
    },
    [writeUrl],
  );

  // The selected delivery address (the bar under the header) moves the map there: at first, unless the link names a point, and whenever another one is chosen.
  // The store is read directly: on the first render the hook still holds the server's empty book.
  useEffect(() => {
    const latest = addressStore.get();
    if (latest === lastBook.current) return;
    lastBook.current = latest;
    const current = selectedAddress(latest);
    const source = addressStore.source();
    const decision = addressMove(lastAddress.current, current, initialState.located, {
      restored: source === 'account' || source === 'storage',
      chosen: source === 'choice',
      moved: moved.current,
    });
    if (lastAddress.current !== undefined && source === 'choice') moved.current = true;
    lastAddress.current = decision.seen;
    if (!decision.move || !current) return;
    setUser({ lat: current.lat, lng: current.lng });
    search({ ...stateRef.current, lat: current.lat, lng: current.lng, located: true });
  }, [book, initialState.located, search]);

  // The map fills the screen below whatever sits above it (header, address bar), on every width.
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const measure = () => setTop(Math.round(element.getBoundingClientRect().top + window.scrollY));
    measure();
    window.addEventListener('resize', measure);
    // What sits above the map (the phone address bar) may mount or change height after hydration.
    const observer = new ResizeObserver(measure);
    const main = element.closest('main');
    for (let sibling = main?.previousElementSibling; sibling; sibling = sibling.previousElementSibling) observer.observe(sibling);
    return () => {
      window.removeEventListener('resize', measure);
      observer.disconnect();
    };
  }, []);

  // How much of the map the search bar and the sheet cover (phones), so the circle stays in the clear.
  useEffect(() => {
    const element = controls.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setControlsHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // The "could not use your location" note goes away by itself.
  useEffect(() => {
    if (locate !== 'denied') return;
    const timer = setTimeout(() => setLocate('idle'), 8000);
    return () => clearTimeout(timer);
  }, [locate]);

  function locateMe() {
    if (!('geolocation' in navigator)) {
      setLocate('denied');
      track({ name: 'locate', params: { result: 'unsupported' } });
      return;
    }
    setLocate('locating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocate('idle');
        track({ name: 'locate', params: { result: 'granted' } });
        const point = { lat: position.coords.latitude, lng: position.coords.longitude };
        moved.current = true;
        setUser(point);
        search({ ...stateRef.current, ...point, located: true });
      },
      () => {
        setLocate('denied');
        track({ name: 'locate', params: { result: 'denied' } });
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  }

  function changeFilters(change: FilterChange) {
    // A diet picks what is sold: it takes the place of the list of every place around.
    const next = { ...state, ...change, lugares: state.lugares && !change.dieta?.length };
    track({ name: 'map_filter', params: { filters: activeFilters(next).join(',') || 'ninguno' } });
    // The cheapest line on sale or on another diet can be different from the one on screen.
    if (change.dieta || change.apto !== undefined || change.oferta !== undefined || (change.radio !== undefined && change.radio !== state.radio)) {
      search(next);
      return;
    }
    setState(next);
    writeUrl(next);
  }

  // "Abierto ahora": read the hours of the nearest places not read yet, in batches.
  useEffect(() => {
    if (!state.abierto || !result) return;
    const wanted = sortPins(result.pins, 'cerca')
      .slice(0, HOURS_LIMIT)
      .map((pin) => pin.id)
      .filter((id) => !hours.has(id));
    if (wanted.length === 0) return;
    let cancelled = false;
    setHoursLoading(true);
    (async () => {
      for (let start = 0; start < wanted.length && !cancelled; start += HOURS_BATCH) {
        const ids = wanted.slice(start, start + HOURS_BATCH);
        const read = await fetchHours(ids);
        if (cancelled) return;
        setHours((known) => {
          const next = new Map(known);
          for (const id of ids) next.set(id, read?.[id] ?? null);
          return next;
        });
      }
      if (!cancelled) setHoursLoading(false);
    })();
    return () => {
      cancelled = true;
      setHoursLoading(false);
    };
    // `hours` is written by this effect; reading it again would restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.abierto, result]);

  // A chosen place's hours, so its card says open or closed even without the filter.
  const selectedKnown = selectedId ? hours.has(selectedId) : true;
  useEffect(() => {
    if (!selectedId || selectedKnown) return;
    let cancelled = false;
    fetchHours([selectedId]).then((read) => {
      if (!cancelled) setHours((known) => new Map(known).set(selectedId, read?.[selectedId] ?? null));
    });
    return () => {
      cancelled = true;
    };
  }, [selectedId, selectedKnown]);

  const open = useMemo(() => new Map([...hours].map(([id, spans]) => [id, isOpen(spans, now)] as const)), [hours, now]);
  const filtered = useMemo(() => (result ? filterPins(result.pins, state, open) : { pins: [] as MapPin[], unknownHours: 0, unread: 0 }), [result, state, open]);
  const shownPins = useMemo(() => sortPins(filtered.pins, state.orden), [filtered.pins, state.orden]);
  const selected = shownPins.find((pin) => pin.id === selectedId) ?? null;
  const listView = `${fitKey}|${activeFilters(state).join(',')}|${state.orden}`;
  const progressive = useProgressiveList(shownPins.length, { page: LIST_BATCH, view: listView });

  function select(id: string | null, from: 'map' | 'list') {
    setSelectedId(id);
    if (!id) return;
    const chosen = result?.pins.find((pin) => pin.id === id);
    if (chosen) track({ name: 'map_select', params: { source: chosen.source, from } });
    if (from === 'map') {
      if (desktop) {
        const index = shownPins.findIndex((pin) => pin.id === id);
        if (index >= progressive.shown) progressive.more();
        requestAnimationFrame(() => list.current?.querySelector(`[data-pin="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
      } else if (snap === 'full') setSnap('half');
    }
  }

  const dishName = result?.dish?.name ?? state.q;
  const hasSearch = hasMapSearch(state);
  // "pizza sin gluten"; without a dish, "opciones veganas".
  const dietNoun = state.dieta.length > 0 ? `${dishName ? `${dishName.toLowerCase()}, opciones` : 'opciones'} ${dietWords(state.dieta, state.apto)}` : null;
  const summary = (() => {
    if (!hasSearch) return '¿Qué tenés ganas de comer?';
    if (loading) return 'Buscando…';
    if (error) return error;
    const places = shownPins.length;
    if (state.lugares) {
      const withMenu = shownPins.filter((pin) => pin.hasMenu).length;
      return `${count(places)} ${places === 1 ? 'lugar' : 'lugares'} a ${state.radio} km · ${count(withMenu)} con carta`;
    }
    const what = dietNoun ? ` con ${dietNoun}` : dishName ? ` con ${dishName.toLowerCase()}` : '';
    return `${count(places)} ${places === 1 ? 'lugar' : 'lugares'}${what} a ${state.radio} km`;
  })();

  const padding = desktop ? { top: 56, bottom: 40, left: 40, right: 56 } : { top: controlsHeight + 16, bottom: Math.min(sheetHeight, 320) + 16, left: 24, right: 24 };

  const header = (
    <div className="px-4 pb-3 lg:px-0">
      {selected && !desktop ? (
        <div className="flex items-start gap-2">
          <PinCard pin={selected} open={open.get(selected.id)} selected className="min-w-0 flex-1" />
          <Button type="button" variant="ghost" size="icon" aria-label="Cerrar" onClick={() => setSelectedId(null)} className="size-10 shrink-0">
            <X aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p role="status" className={cn('font-heading text-base font-semibold', error && 'text-destructive')}>
            {summary}
          </p>
          {hasSearch && !desktop && shownPins.length > 0 ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setSnap(snap === 'peek' ? 'half' : 'peek')} aria-expanded={snap !== 'peek'} className="h-10 shrink-0">
              {snap === 'peek' ? 'Ver lista' : 'Ver mapa'}
            </Button>
          ) : null}
        </div>
      )}
      {hasSearch && !loading && !error ? (
        <p className="mt-1 text-xs text-muted-foreground empty:hidden">
          {[
            // The pins say "Abierto" from the first time it was asked, also with the filter off.
            state.abierto || hours.size > 0 ? (holidayNote(now) ?? '') : '',
            state.abierto && hoursLoading ? 'Revisando horarios…' : '',
            state.abierto && filtered.unknownHours > 0 ? `${count(filtered.unknownHours)} sin horario publicado quedan fuera.` : '',
            state.abierto && !hoursLoading && filtered.unread > 0 ? `Revisamos los ${HOURS_LIMIT} más cercanos; acercá el mapa para ver los otros ${count(filtered.unread)}.` : '',
            result?.truncated ? 'Hay más lugares: acercá el mapa o achicá la distancia para verlos todos.' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
      ) : null}
    </div>
  );

  return (
    <div
      ref={root}
      style={top == null ? undefined : { height: `calc(100dvh - ${top}px - var(--map-bottom))` }}
      className={cn(
        'relative -mx-4 -mt-6 -mb-8 overflow-hidden sm:-mt-8',
        // What stays fixed under the map: the tab bar on phones, a margin on desktop.
        '[--map-bottom:calc(3.5rem+env(safe-area-inset-bottom))] md:[--map-bottom:0px] lg:[--map-bottom:1.5rem]',
        // Before the first measurement: header plus the phone address bar, or the strip of SiteFamily from `md` up.
        'h-[calc(100dvh-var(--header-h)-2.55rem-var(--map-bottom))] md:h-[calc(100dvh-var(--header-h)-2.8125rem-var(--map-bottom))]',
        'lg:mx-0 lg:mt-0 lg:mb-0 lg:grid lg:grid-cols-[380px_1fr] lg:grid-rows-[auto_1fr] lg:gap-x-5 lg:overflow-visible',
      )}
    >
      <h1 className="sr-only">Mapa de comida cerca tuyo</h1>
      <div ref={controls} className="absolute inset-x-0 top-0 z-20 space-y-2 p-3 lg:static lg:col-start-1 lg:row-start-1 lg:space-y-3 lg:p-0 lg:pb-3">
        <form
          role="search"
          action="/mapa"
          onSubmit={(event) => {
            event.preventDefault();
            const submit = submitSearch(text, state);
            if (submit.kind === 'hint') {
              setHint(submit.message);
              input.current?.focus();
              return;
            }
            setHint(null);
            search(submit.state);
            (document.activeElement as HTMLElement | null)?.blur();
          }}
          className="flex items-center gap-2 rounded-full border border-border bg-card p-1 pl-4 shadow-md transition-shadow has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/40 lg:shadow-none"
        >
          <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <label htmlFor="mapa-q" className="sr-only">
            Plato o bebida
          </label>
          <input
            id="mapa-q"
            name="q"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            ref={input}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setHint(null);
            }}
            aria-describedby={hint ? 'mapa-q-hint' : undefined}
            placeholder={result?.dish ? result.dish.name : 'Milanesa, sushi, chivito…'}
            className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={locateMe}
            disabled={locate === 'locating'}
            aria-label="Usar mi ubicación"
            className="size-10 shrink-0 rounded-full"
          >
            {locate === 'locating' ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <LocateFixed aria-hidden="true" />}
          </Button>
          <Button type="submit" className="h-10 shrink-0 rounded-full px-4">
            Buscar
          </Button>
        </form>
        {hint ? (
          <p id="mapa-q-hint" role="status" className="rounded-lg bg-card px-3 py-2 text-sm shadow-md lg:shadow-none">
            {hint}
          </p>
        ) : null}
        {locate === 'denied' ? (
          <p role="alert" className="rounded-lg bg-card px-3 py-2 text-sm shadow-md lg:shadow-none">
            No pudimos usar tu ubicación. Mové el mapa hasta tu zona y tocá «Buscar en esta zona».
          </p>
        ) : null}
        <MapFilters state={state} onChange={changeFilters} />
      </div>

      <div className="absolute inset-0 lg:relative lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:overflow-hidden lg:rounded-xl lg:border lg:border-border">
        <MapCanvas
          pins={shownPins}
          center={{ lat: state.lat, lng: state.lng }}
          radiusKm={state.radio}
          user={user}
          selectedId={selectedId}
          hoveredId={hoveredId}
          fitKey={fitKey}
          padding={padding}
          onSelect={(id) => select(id, 'map')}
          onMoved={(view) => setPending(view)}
          className="h-full w-full"
        />
        {pending && hasSearch ? (
          <div className="pointer-events-none absolute inset-x-0 z-10 flex justify-center" style={{ top: desktop ? 16 : controlsHeight + 8 }}>
            <Button
              type="button"
              onClick={() => {
                moved.current = true;
                search({ ...state, lat: pending.center.lat, lng: pending.center.lng, located: true, radio: pending.radius });
              }}
              className="pointer-events-auto h-10 rounded-full shadow-md"
            >
              <RotateCw aria-hidden="true" />
              Buscar en esta zona
            </Button>
          </div>
        ) : null}
        {loading ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-1/2 z-10 flex justify-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-card px-4 py-2 text-sm shadow-md">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Buscando lugares…
            </span>
          </div>
        ) : null}
      </div>

      <MapSheet
        snap={snap}
        onSnap={setSnap}
        header={header}
        onHeight={setSheetHeight}
        className="absolute inset-x-0 bottom-0 z-30 h-[calc(100%-4.5rem)] lg:static lg:z-auto lg:col-start-1 lg:row-start-2 lg:h-auto lg:min-h-0"
      >
        {!hasSearch ? (
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setText('');
                search({ ...state, lugares: true, q: undefined, plato: undefined, max: undefined, oferta: false, modo: undefined });
              }}
              className="mb-3 h-10 w-full justify-start"
            >
              <Store aria-hidden="true" />
              Ver todos los lugares de la zona, con carta o sin carta
            </Button>
            <ul aria-label="Platos para buscar" className="flex flex-wrap gap-2">
              {DIET_SLUGS.map((diet) => (
                <li key={diet}>
                  <button type="button" onClick={() => changeFilters({ dieta: [diet], apto: false })} className={SUGGESTION}>
                    <DietIcon diet={diet} className="size-4" />
                    {DIETS[diet]}
                  </button>
                </li>
              ))}
              {suggestions.map((dish) => (
                <li key={dish.slug}>
                  <button
                    type="button"
                    onClick={() => {
                      setText('');
                      search({ ...state, plato: dish.slug, q: undefined, lugares: false });
                    }}
                    className={SUGGESTION}
                  >
                    {dish.name}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : shownPins.length === 0 && !loading && !error ? (
          <p className="text-sm text-muted-foreground">
            {result && result.pins.length > 0
              ? state.abierto && hoursLoading
                ? 'Revisando qué lugares están abiertos…'
                : 'Ningún lugar cumple todos los filtros. Probá sacar alguno.'
              : state.lugares
                ? `No vimos lugares para comer a menos de ${state.radio} km. Probá con más distancia o mové el mapa.`
                : `No vimos ${dietNoun ?? dishName?.toLowerCase() ?? 'ese plato'} a menos de ${state.radio} km. Probá con más distancia o mové el mapa.`}
          </p>
        ) : (
          <>
            <ul ref={list} className="space-y-2" aria-label="Lugares en el mapa">
              {shownPins.slice(0, progressive.shown).map((pin) => (
                <li key={pin.id} data-pin={pin.id}>
                  <PinCard pin={pin} open={open.get(pin.id)} selected={pin.id === selectedId} onHover={desktop ? setHoveredId : undefined} onOpen={() => select(pin.id, 'list')} />
                </li>
              ))}
            </ul>
            <LoadMore sentinelRef={progressive.sentinelRef} shown={progressive.shown} total={shownPins.length} batch={LIST_BATCH} onMore={progressive.more} noun="lugares" />
          </>
        )}
        {result?.dish ? (
          <p className="mt-4 text-sm">
            <Link href={result.dish.href} className="underline underline-offset-2">
              Ver los precios de {result.dish.name.toLowerCase()}
            </Link>
          </p>
        ) : null}
        <p className="mt-4 text-xs text-muted-foreground">
          {state.dieta.length > 0 ? `${DIET_HINT} ` : null}
          {state.dieta.includes('sin-tacc') ? `${coeliacRule(state.apto)} ` : null}
          Precios de las cartas online; pueden cambiar. La distancia es en línea recta: el local confirma si llega a tu dirección. Mapa © OpenStreetMap.
        </p>
      </MapSheet>
    </div>
  );
}
