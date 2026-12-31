import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WIDE_RADIUS_KM } from '@/lib/addresses';
import type { DietPlace } from '@/lib/diet-places';

vi.mock('server-only', () => ({}));

const nearRows = vi.fn();
const dietPlaceLists = vi.fn();
vi.mock('@/lib/data', () => ({ nearRows }));
vi.mock('@/lib/dish', () => ({ getDish: (slug: string) => (slug === 'papas-fritas' ? { slug } : undefined), getDrink: () => undefined }));
vi.mock('@/lib/diet-reads', () => ({ dietPlaceLists }));

const cerca = (await import('@/app/api/cerca/route')).GET;
const dietas = (await import('@/app/api/dietas/route')).GET;
const ask = async (route: (request: NextRequest) => Promise<Response>, params: Record<string, string>) => {
  const response = await route(new NextRequest(`https://antojate.uy/api?${new URLSearchParams(params)}`));
  return { status: response.status, body: await response.json(), cache: response.headers.get('Cache-Control') };
};

const place = (id: string, lat: number, extra: Partial<DietPlace> = {}): DietPlace => ({
  id,
  path: `/local/${id}`,
  name: id,
  logo: null,
  city: 'canelones',
  street: null,
  zones: [],
  lat,
  lng: -56.25,
  kind: null,
  rating: null,
  delivers: true,
  options: 2,
  also: ['vegetariano'],
  examples: [],
  ...extra,
});

beforeEach(() => {
  nearRows.mockReset().mockResolvedValue({ ok: true, value: { rows: [], complete: true } });
  dietPlaceLists
    .mockReset()
    .mockResolvedValue({ ok: true, value: { vegano: [], vegetariano: [place('app:1', -34.6)], 'sin-tacc': [place('app:2', -34.9), place('app:1', -34.6)] } });
});

describe('GET /api/cerca', () => {
  const at = { plato: 'papas-fritas', lat: '-34.61', lng: '-56.25' };

  it('looks as far as places deliver, or further when asked, and at no other distance', async () => {
    for (const radio of [undefined, String(WIDE_RADIUS_KM), '500', 'x']) await ask(cerca, radio ? { ...at, radio } : at);
    expect(nearRows.mock.calls.map(([, , radius]) => radius)).toEqual([3, WIDE_RADIUS_KM, 3, 3]);
  });
});

describe('GET /api/cerca with kitchens nobody could check', () => {
  it('is asked again in a minute', async () => {
    const at = { plato: 'papas-fritas', lat: '-34.61', lng: '-56.25' };
    expect((await ask(cerca, at)).cache).toContain('s-maxage=600');
    nearRows.mockResolvedValue({ ok: true, value: { rows: [{ kitchen: 'unread' }], complete: true } });
    expect((await ask(cerca, at)).cache).toBe('public, s-maxage=60');
  });
});

describe('GET /api/dietas', () => {
  it('answers the nearest places whose menu states every diet, and the ids of each one', async () => {
    const { status, body, cache } = await ask(dietas, { dieta: 'vegetariano,sin-tacc', lat: '-34.61', lng: '-56.25' });
    expect(status).toBe(200);
    expect(body.places.map(({ id }: DietPlace) => id)).toEqual(['app:1', 'app:2']);
    expect(body.diets).toEqual(['vegetariano', 'sin-tacc']);
    expect(body.menus).toEqual({ vegano: [], vegetariano: ['1'], 'sin-tacc': ['2', '1'] });
    expect(cache).toContain('s-maxage');
  });

  it('with "apto" answers only places fit for people with coeliac disease', async () => {
    const places = [place('app:1', -34.6), { ...place('app:3', -34.7), apt: 1 }];
    dietPlaceLists.mockResolvedValue({ ok: true, value: { vegano: [], vegetariano: [], 'sin-tacc': places } });
    const { body } = await ask(dietas, { dieta: 'sin-tacc', apto: '1' });
    expect([body.apto, body.places.map(({ id }: DietPlace) => id)]).toEqual([true, ['app:3']]);
    expect((await ask(dietas, { dieta: 'sin-tacc' })).body.places).toHaveLength(2);
  });

  it('works without a point, and says no to a diet nobody knows', async () => {
    expect((await ask(dietas, { dieta: 'sin-tacc' })).body.places[0].distance).toBeNull();
    expect((await ask(dietas, { dieta: 'keto' })).status).toBe(400);
    expect(dietPlaceLists).toHaveBeenCalledTimes(1);
  });

  it('does not keep a failed read', async () => {
    dietPlaceLists.mockResolvedValue({ ok: false, error: 'No contesta' });
    const { status, cache } = await ask(dietas, { dieta: 'sin-tacc' });
    expect(status).toBe(502);
    expect(cache).toBeNull();
  });
});
