import { Children, createElement, isValidElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import SearchPage from '@/app/buscar/page';
import DishInZonePage from '@/app/plato/[slug]/[zona]/page';
import { DishView } from '@/components/dish/dish-view';
import { MapFilters } from '@/components/map/map-filters';
import { addressMove, parseMapState } from '@/lib/map';
import { scrubBreadcrumb } from '@/lib/sentry-scrub';
import { isUnrecorded, pageFields } from '@/lib/tracking-url';

vi.mock('@/lib/catalog', async (original) => ({
  ...(await original<object>()),
  zones: async () => ({
    items: [
      { id: 'punta-del-este', name: 'Punta del Este', kind: 'city', city: 'punta-del-este', lat: -34.96, lng: -54.94 },
      { id: 'montevideo/pocitos', name: 'Pocitos', kind: 'suburb', city: 'montevideo', lat: -34.91, lng: -56.15 },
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
