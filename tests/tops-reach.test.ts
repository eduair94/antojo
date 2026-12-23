import { describe, expect, it } from 'vitest';
import { bestServed, countReaches, reachSummary } from '@/lib/tops/reach';
import type { TopPoint } from '@/lib/tops/schema';
import type { CatalogBranch, CatalogPlace } from '../scripts/tops/common';
import { points } from '../scripts/tops/points';

const home = { lat: -34.9048, lng: -56.2025 };
/** A place this many kilometres south of home. */
const at = (km: number, delivers: true | null, href = `/local/${km}`): TopPoint => ({ lat: home.lat - km / 111.2, lng: home.lng, href, delivers });

describe('bestServed', () => {
  it('says how the nearest branch stands against the address', () => {
    expect(bestServed([at(1, true)], home)?.reach).toBe('likely');
    expect(bestServed([at(3, true)], home)?.reach).toBe('edge');
    expect(bestServed([at(5, true)], home)?.reach).toBe('far');
  });

  it('does not take for granted that a place off the app delivers', () => {
    expect(bestServed([at(1, null)], home)?.reach).toBe('ask');
    expect(bestServed([at(5, null)], home)?.reach).toBe('far');
  });

  it('prefers a branch that delivers to a nearer place that may not', () => {
    expect(bestServed([at(0.5, null), at(2, true), at(1.5, true), at(9, true)], home)).toMatchObject({ reach: 'likely', href: '/local/1.5' });
  });

  it('gives the nearest one when all are far, and nothing for a brand', () => {
    expect(bestServed([at(40, true), at(12, null)], home)).toMatchObject({ reach: 'far', href: '/local/12' });
    expect(bestServed([], home)).toBeNull();
  });
});

describe('reachSummary', () => {
  it('counts businesses, not branches', () => {
    const counts = countReaches([[at(1, true), at(2, true)], [at(1, null)], [at(3, true)], [at(9, true)], []], home);
    expect(counts).toEqual({ likely: 1, edge: 1, ask: 1, far: 1 });
    expect(reachSummary(counts)).toBe('1 con envío probable, 1 en el límite y 1 para consultar');
  });

  it('leaves out what there is none of', () => {
    expect(reachSummary({ likely: 4, edge: 0, ask: 0, far: 9 })).toBe('4 con envío probable');
    expect(reachSummary({ likely: 0, edge: 0, ask: 0, far: 9 })).toBeNull();
  });
});

describe('points', () => {
  const branch = (id: string, deliveryMethods: string[], lat: number | null = -34.9) => ({ id, name: 'Rudy', lat, lng: -56.1234567, deliveryMethods }) as CatalogBranch;
  const place = (id: string, vendorIds: string[], closed: CatalogPlace['closed'] = null) =>
    ({ id, name: 'Rudy Burgers', vendorIds, closed, lat: -34.91, lng: -56.17 }) as CatalogPlace;

  it('lists each address once: the branch, or the place when it is off the app', () => {
    expect(points([place('77', ['1']), place('88', [])], [branch('1', ['DeliveryModeOwnFleet'])])).toEqual([
      { lat: -34.9, lng: -56.12346, href: '/local/1', delivers: true },
      { lat: -34.91, lng: -56.17, href: '/restaurante/rudy-burgers-88', delivers: null },
    ]);
  });

  it('leaves out closed places, pickup-only branches and branches with no location', () => {
    expect(points([place('77', [], 'temporary')], [branch('1', ['DeliveryModePickUp']), branch('2', ['DeliveryModeOwnFleet'], null)])).toEqual([]);
  });
});
