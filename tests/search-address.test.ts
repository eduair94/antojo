import { Children, isValidElement, type ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import SearchPage from '@/app/buscar/page';
import { AskAddress } from '@/components/address/ask-address';
import { FollowRow } from '@/components/follow/follow-row';
import { allZones } from '@/lib/location';

vi.mock('@/lib/data', async (original) => ({
  ...(await original<object>()),
  searchSpellings: async () => ({ ok: true, value: { items: [], total: 0 } }),
  searchOwnMenus: async () => ({ items: [], complete: true }),
  searchPlaceNames: async () => [],
}));
vi.mock('next/headers', () => ({ cookies: async () => new Map() }));
vi.mock('@/lib/own-menus', () => ({ ownMenus: async () => null }));
vi.mock('@/lib/location', async (original) => ({
  ...(await original<object>()),
  allZones: vi.fn(async () => []),
  zoneOptions: async () => [],
  placeFromParams: async () => ({ label: 'Montevideo', location: {}, zoneId: 'montevideo' }),
}));
vi.mock('@/lib/diet-lines', async (original) => ({
  ...(await original<object>()),
  menusFor: async () => ({ ok: true, value: { isShown: () => true } }),
}));

function includes(node: ReactNode, component: unknown, id?: string): boolean {
  return Children.toArray(node).some(
    (child) =>
      isValidElement<{ children?: ReactNode; id?: string }>(child) &&
      ((child.type === component && (!id || child.props.id === id)) || includes(child.props.children, component, id)),
  );
}

it('offers to set a typed address instead of following it, even under the strict gluten filter', async () => {
  const page = await SearchPage({ searchParams: Promise.resolve({ q: 'CalleSimulada 99999', dieta: 'sin-tacc', apto: '1' }) });
  expect(includes(page, AskAddress)).toBe(true);
  expect(includes(page, FollowRow)).toBe(false);
});

it('can follow both diets at a point by barrio alone, and offers no alert without a nearby barrio', async () => {
  const params = { q: 'para celíacos vegano', lat: '-34.91', lng: '-56.15' };
  vi.mocked(allZones).mockResolvedValueOnce([{ id: 'montevideo/pocitos', name: 'Pocitos', city: 'montevideo', kind: 'neighborhood', lat: -34.91, lng: -56.15 }]);
  const page = await SearchPage({ searchParams: Promise.resolve(params) });
  expect(includes(page, FollowRow, 'busqueda:zona=pocitos&dieta=sin-tacc,vegano&apto=1')).toBe(true);
  expect(includes(await SearchPage({ searchParams: Promise.resolve(params) }), FollowRow)).toBe(false);
});
