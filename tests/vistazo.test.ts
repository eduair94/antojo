import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const reads = vi.hoisted(() => ({ dishPrices: vi.fn(), placePeek: vi.fn() }));
vi.mock('@/lib/preview-data', () => ({ dishPeek: (dish: { summary: string; photos: string[] }) => ({ summary: dish.summary, photos: dish.photos }), ...reads }));

import { GET } from '@/app/api/vistazo/route';

const ask = (query: string) => GET(new NextRequest(`https://antojate.uy/api/vistazo?${query}`));
const line = { key: '1-1', href: '/local/1', vendor: 'Trouville', product: 'Milanesa', price: 400, where: null };

beforeEach(() => {
  reads.dishPrices.mockReset();
  reads.placePeek.mockReset();
});

describe('GET /api/vistazo', () => {
  it('describes a dish from the index, without reading the catalog', async () => {
    const response = await ask('plato=milanesa-napolitana');
    expect(response.status).toBe(200);
    expect((await response.json()).summary).toBeTruthy();
    expect(reads.dishPrices).not.toHaveBeenCalled();
  });

  it('keeps an answer only when every read behind it worked', async () => {
    reads.dishPrices.mockResolvedValueOnce({ data: { scope: 'en Montevideo', lines: [line] }, whole: true });
    expect((await ask('plato=milanesa-napolitana&precios=1')).headers.get('Cache-Control')).toContain('s-maxage');
    reads.dishPrices.mockResolvedValueOnce({ data: { scope: 'en Montevideo', lines: [line] }, whole: false });
    const partial = await ask('plato=milanesa-napolitana&precios=1');
    expect(partial.headers.get('Cache-Control')).toBe('no-store');
    expect((await partial.json()).lines).toEqual([line]);
    reads.placePeek.mockResolvedValueOnce({ data: { photos: [] }, whole: false });
    expect((await ask('lugar=9876543210')).headers.get('Cache-Control')).toBe('no-store');
  });

  it('knows neither made-up dishes nor ids that are not ids', async () => {
    expect((await ask('plato=no-existe-este-plato')).status).toBe(404);
    expect((await ask('lugar=../admin')).status).toBe(400);
    expect((await ask('')).status).toBe(400);
    expect(reads.placePeek).not.toHaveBeenCalled();
  });

  it('says so when the catalog fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    reads.placePeek.mockRejectedValueOnce(new Error('down'));
    expect((await ask('lugar=9876543210')).status).toBe(502);
  });
});
