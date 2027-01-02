import { Children, createElement, isValidElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import SearchPage from '@/app/buscar/page';
import DishInZonePage from '@/app/plato/[slug]/[zona]/page';
import { DishView } from '@/components/dish/dish-view';
import { MapFilters } from '@/components/map/map-filters';
import { SearchFilters } from '@/components/search/search-filters';
import { adsAllowed } from '@/lib/ads';
import { parseOfferFilters } from '@/lib/offer-table';
import { addressMove, mapApiHref, offerMapHref, parseMapRequest, parseMapState } from '@/lib/map';
import { CARDS_COOKIE } from '@/lib/my-cards';
import { parseSearch } from '@/lib/search';
import { scrubBreadcrumb } from '@/lib/sentry-scrub';
import { isUnrecorded, pageFields } from '@/lib/tracking-url';

const requestCookies = vi.hoisted(() => vi.fn(() => new Map<string, { value: string }>()));
vi.mock('next/headers', () => ({ cookies: async () => requestCookies() }));
vi.mock('@/lib/catalog', async (original) => ({
  ...(await original<object>()),
  zones: async () => ({
    items: [
      { id: 'punta-del-este', name: 'Punta del Este', kind: 'city', city: 'punta-del-este', lat: -34.96, lng: -54.94 },
      { id: 'montevideo/pocitos', name: 'Pocitos', kind: 'suburb', city: 'montevideo', lat: -34.91, lng: -56.15 },
      { id: 'montevideo', name: 'Montevideo', kind: 'city', city: 'montevideo', lat: -34.9059, lng: -56.1913 },
    ],
  }),
}));
vi.mock('@/lib/data', async (original) => ({
  ...(await original<object>()),
  dishOffers: async () => ({ ok: true, value: { hits: [], complete: true, summary: { vendors: 0 } } }),
  dishRows: async () => [],
  thinAreas: async () => new Set(),
  unpricedPlaces: async () => [],
  searchSpellings: async () => ({ ok: true, value: { items: [], total: 0 } }),
  searchOwnMenus: async () => ({ items: [], complete: true }),
  searchPlaceNames: async () => [],
  searchUnpriced: async () => [],
  kindLines: async () => ({ ok: true, value: { items: [], total: 0 } }),
}));
vi.mock('@/lib/own-menus', () => ({ ownMenus: async () => new Map() }));
vi.mock('@/components/layout/navigation-progress', () => ({ useNavigation: () => ({ navigate: vi.fn() }) }));

function mapLink(node: ReactNode): string | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<{ href?: string; children?: ReactNode; action?: ReactNode }>(child)) continue;
    const { href, children, action } = child.props;
    if (typeof href === 'string' && href.startsWith('/mapa?')) return href;
    const link = mapLink(children) ?? mapLink(action);
    if (link) return link;
  }
}

function destination(page: ReactNode) {
  const link = mapLink(page);
  expect(link).toBeDefined();
  return parseMapState(Object.fromEntries(new URL(link!, 'https://antojate.uy').searchParams));
}

const search = async (params: Record<string, string>) => destination(await SearchPage({ searchParams: Promise.resolve(params) }));

it('opens a typed city even with a saved address, and leaves an unlocated search free to use that address', async () => {
  const state = await search({ q: 'helado en Punta del Este' });
  expect(state).toMatchObject({ q: 'helado', located: true, lat: -34.96, lng: -54.94 });
  expect(addressMove(undefined, { id: 'casa' }, state.located).move).toBe(false);
  expect((await search({ q: 'helado' })).located).toBe(false);
});

it('keeps the resolved barrio, its radius and the filters the map supports', async () => {
  const state = await search({ q: 'sushi', zona: 'pocitos', radio: '1', max: '500', oferta: '1', directo: '1', entrega: '1', orden: 'price_asc' });
  expect(state).toMatchObject({ q: 'sushi', lat: -34.91, lng: -56.15, radio: 1, max: 500, oferta: true, directo: true, modo: 'delivery', orden: 'barato' });
});

it('keeps card choices private when opening the map from a search with saved cards', async () => {
  requestCookies.mockReturnValueOnce(new Map([[CARDS_COOKIE, { value: 'oca-visa' }]]));
  const page = await SearchPage({ searchParams: Promise.resolve({ q: 'sushi', zona: 'pocitos', radio: '1', oferta: '1' }) });
  expect(mapLink(page)).toBe('/mapa?q=sushi&lat=-34.91&lng=-56.15&radio=1&oferta=1');
});

it.each([450, 500])('shows the price ceiling of $%i from search as a single selected map control', async (max) => {
  const state = await search({ q: 'helado', max: String(max) });
  const html = renderToStaticMarkup(createElement(MapFilters, { state, onChange: vi.fn() }));
  const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
  const price = buttons.filter((button) => button.includes(`Hasta $${max}`));
  expect(price).toHaveLength(1);
  expect(price[0]).toContain('aria-pressed="true"');
});

it('uses the resolved point for a diet without words and drops an invalid point', async () => {
  const state = await search({ dieta: 'vegetariano', lat: '-34.93219', lng: '-56.17442', radio: '5' });
  expect(state).toMatchObject({ dieta: ['vegetariano'], lat: -34.9322, lng: -56.1744, located: true, radio: 5 });
  expect((await search({ q: 'sushi', lat: '100', lng: '100' })).located).toBe(false);
});

it('keeps a point out of telemetry and discards it when a city takes its place', async () => {
  const point = { q: 'sushi', lat: '-34.93219', lng: '-56.17442', envio: '1' };
  const href = mapLink(await SearchPage({ searchParams: Promise.resolve(point) }))!;
  expect(isUnrecorded(href)).toBe(true);
  expect(pageFields(href, '').page_location).toBe('/mapa?q=sushi');
  expect(scrubBreadcrumb({ category: 'navigation', data: { to: href } }).data?.to).toBe('/mapa?q=sushi');
  expect(await search({ ...point, zona: 'punta-del-este' })).toMatchObject({ lat: -34.96, lng: -54.94 });
});

it('opens the same dish in its barrio with the default barrio radius', async () => {
  const page = await DishInZonePage({ params: Promise.resolve({ slug: 'helado', zona: 'pocitos' }) });
  expect(destination(DishView(page.props))).toMatchObject({ plato: 'helado', located: true, lat: -34.91, lng: -56.15, radio: 2 });
});

it('keeps the default city implicit on a price-only form submission but lets the visitor choose Montevideo', async () => {
  const html = renderToStaticMarkup(
    createElement(SearchFilters, {
      state: parseSearch({ q: 'helado', max: '450' }),
      hasPoint: false,
      idPrefix: 'f-',
      zoneGroups: [{ label: 'Ciudades', options: [{ value: 'montevideo', label: 'Montevideo' }] }],
    }),
  );
  const picker = html.match(/<select[^>]*name="zona"[^>]*>([\s\S]*?)<\/select>/)?.[1];
  expect(picker).toContain('value="montevideo"');
  expect(picker).toMatch(/<option value="" selected=""/);
  expect(await search({ q: 'helado', zona: '', max: '450' })).toMatchObject({ located: false, max: 450 });
  expect(await search({ q: 'helado', zona: 'montevideo' })).toMatchObject({ located: true, lng: -56.1913 });
});

it('keeps the radius chosen without a city and leaves the center available to a saved address', async () => {
  expect(await search({ q: 'sushi', radio: '1' })).toMatchObject({ located: false, radio: 1 });
});

it('carries the current table filters and lets an explicit nearby choice use the saved address', async () => {
  const page = await DishInZonePage({ params: Promise.resolve({ slug: 'helado', zona: 'pocitos' }) });
  const href = mapLink(DishView(page.props))!;
  const filters = parseOfferFilters(new URLSearchParams('max=450&dieta=sin-tacc&apto=1&directo=1&oferta=1&entrega=delivery&orden=precio&texto=privado'));
  const link = offerMapHref(href, filters, true);
  expect(link).not.toContain('privado');
  expect(parseMapState(Object.fromEntries(new URL(link, 'https://antojate.uy').searchParams))).toMatchObject({
    plato: 'helado',
    lat: -34.91,
    lng: -56.15,
    radio: 2,
    max: 450,
    dieta: ['sin-tacc'],
    apto: true,
    directo: true,
    oferta: true,
    modo: 'delivery',
    orden: 'barato',
  });
  const nearby = { ...filters, cerca: true };
  expect(offerMapHref(href, nearby, false)).toBe(link);
  expect(offerMapHref(href, nearby, true)).toBe('/mapa?plato=helado&dieta=sin-tacc&apto=1&orden=barato&max=450&modo=delivery&oferta=1&directo=1');
});

it('distinguishes a late account restore from a person choosing a new address', () => {
  const saved = { id: 'trabajo' };
  expect(addressMove(null, saved, true, { restored: true })).toEqual({ move: false, seen: 'trabajo' });
  expect(addressMove(null, saved, false, { restored: true }).move).toBe(true);
  expect(addressMove(null, saved, true, { restored: false }).move).toBe(true);
});

it('protects a newly chosen center from a late restore and accepts reselecting the same address', () => {
  const home = { id: 'casa' };
  expect(addressMove(null, home, false, { restored: true, moved: true }).move).toBe(false);
  expect(addressMove('casa', home, true, { chosen: true }).move).toBe(true);
  expect(addressMove(undefined, home, true, { chosen: true }).move).toBe(false);
});

it('keeps a location out of ad requests on arrival and when it is in the referrer', () => {
  const point = '/mapa?q=sushi&lat=-34.91&lng=-56.15';
  expect(adsAllowed('/mapa', false, point, '')).toBe(false);
  expect(adsAllowed('/mapa', false, '/mapa?q=sushi', point)).toBe(false);
  expect(adsAllowed('/mapa', false, '/mapa?q=sushi', '')).toBe(true);
});

it('keeps the full set for an older client that toggles offers without another request', () => {
  const old = new URLSearchParams('q=sushi&oferta=1');
  expect(parseMapRequest(old)).toMatchObject({ q: 'sushi', oferta: false });
  const current = parseMapState(Object.fromEntries(old));
  const request = new URL(mapApiHref(current), 'https://antojate.uy');
  expect(request.pathname).toBe('/api/mapa');
  expect(parseMapRequest(request.searchParams)).toEqual(current);
  expect(mapApiHref({ ...current, oferta: false })).toBe('/api/mapa?q=sushi');
});

it('drops invisible price and delivery filters when switching from a diet to every place', () => {
  const state = parseMapState({ lugares: '1', oferta: '1', modo: 'delivery', max: '450', directo: '1' });
  expect(state).toMatchObject({ lugares: true, oferta: false, modo: undefined, max: undefined, directo: true });
});
