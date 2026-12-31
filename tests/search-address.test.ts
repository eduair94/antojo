import { Children, isValidElement, type ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import SearchPage from '@/app/buscar/page';
import { AskAddress } from '@/components/address/ask-address';
import { FollowRow } from '@/components/follow/follow-row';

vi.mock('@/lib/data', async (original) => ({
  ...(await original<object>()),
  searchSpellings: async () => ({ ok: true, value: { items: [], total: 0 } }),
  searchOwnMenus: async () => ({ items: [], complete: true }),
  searchPlaceNames: async () => [],
}));
vi.mock('@/lib/own-menus', () => ({ ownMenus: async () => null }));
vi.mock('@/lib/location', async (original) => ({
  ...(await original<object>()),
  allZones: async () => [],
  zoneOptions: async () => [],
  placeFromParams: async () => ({ label: 'Montevideo', location: {}, zoneId: 'montevideo' }),
}));
vi.mock('@/lib/diet-lines', async (original) => ({
  ...(await original<object>()),
  menusFor: async () => ({ ok: true, value: { isShown: () => true } }),
}));

function includes(node: ReactNode, component: unknown): boolean {
  return Children.toArray(node).some((child) => isValidElement<{ children?: ReactNode }>(child) && (child.type === component || includes(child.props.children, component)));
}

it('offers to set a typed address instead of following it, even under the strict gluten filter', async () => {
  const page = await SearchPage({ searchParams: Promise.resolve({ q: 'CalleSimulada 99999', dieta: 'sin-tacc', apto: '1' }) });
  expect(includes(page, AskAddress)).toBe(true);
  expect(includes(page, FollowRow)).toBe(false);
});
