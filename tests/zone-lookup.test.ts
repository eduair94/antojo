import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Zone } from '@/lib/catalog';

const zones = vi.fn<() => Promise<{ items: Zone[] }>>();
vi.mock('@/lib/catalog', () => ({ zones: () => zones() }));

const { CatalogUnavailable } = await import('@/lib/keep-last-good');
const { allZones, zoneBySlug } = await import('@/lib/location');

const pocitos = { id: 'montevideo/pocitos', name: 'Pocitos', city: 'montevideo', kind: 'barrio', lat: -34.91, lng: -56.15 } as unknown as Zone;

describe('zoneBySlug', () => {
  afterEach(() => {
    zones.mockReset();
    vi.unstubAllEnvs();
  });

  it('finds a zone by its short slug', async () => {
    zones.mockResolvedValue({ items: [pocitos] });
    expect(await zoneBySlug('pocitos')).toBe(pocitos);
    expect(await zoneBySlug('nowhere')).toBeUndefined();
  });

  it('throws instead of answering "unknown zone" (a cached 404) when the catalog is down', async () => {
    zones.mockRejectedValue(new TypeError('fetch failed'));
    await expect(zoneBySlug('pocitos')).rejects.toBeInstanceOf(CatalogUnavailable);
  });

  it('still lets lists of zones degrade to empty', async () => {
    zones.mockRejectedValue(new TypeError('fetch failed'));
    expect(await allZones()).toEqual([]);
  });

  it('answers undefined during next build, where pages render their inline notice', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    zones.mockRejectedValue(new TypeError('fetch failed'));
    expect(await zoneBySlug('pocitos')).toBeUndefined();
  });
});
