import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADDRESS_TERM, track } from '@/lib/analytics';
import { hasPage } from '@/lib/dish';
import { taxonomyDishes } from '@/lib/taxonomy';
import { gaPageFieldsScript, hasCoordinates, withoutCoordinates } from '@/lib/tracking-url';
import { looksLikeAddress } from '@/lib/typed-address';

/** Read here: the first read of the index takes seconds on a busy machine, more than a test's time. */
const PAGE_NAMES = taxonomyDishes()
  .filter(hasPage)
  .map(({ name }) => name);

const ADDRESSES = [
  'Canelones 1312',
  '8 de Octubre 2700',
  'Av. Italia 2050 apto 3',
  'bulevar artigas 1234, Montevideo',
  'José Ellauri 350',
  'Canelones 1312 entre Ejido y Yaguarón',
  'Canelones 1312 entre 18 de Julio y San José',
  'Av Italia 2050 entre 8 de octubre y Comercio',
  'Av Brasil 2587 u 301',
  'Canelones Nº1312',
  'Canelones #1312',
  'Canelones,1312',
  'precio Canelones 1312',
];
const FOOD = [
  'pizza',
  'agua 600 ml',
  'helado 1500 gramos',
  'pizza hasta 500',
  'pizza entre 300 y 500',
  'milanesa precio 500',
  'empanadas 100 u',
  'combo 1200',
  '100 sandwiches surtidos',
  'milanesa para 2',
  '7up 1500ml',
  '',
  undefined,
  null,
];

describe('looksLikeAddress', () => {
  it('knows a street and its number from a dish and its size', () => {
    for (const text of ADDRESSES) expect(looksLikeAddress(text), text).toBe(true);
    for (const text of FOOD) expect(looksLikeAddress(text), String(text)).toBe(false);
  });

  // A share and not a list: the weekly refresh adds names. On 2027-01-01 it was 3 of 10,697 ("Hamburguesa Hamburgo 1818", "Hamburguesa M-300", "Nix pomelo 500").
  it('takes hardly any name of the whole index for one: they find results, so nobody is asked, and only analytics lose the word', () => {
    expect(PAGE_NAMES.filter(looksLikeAddress).length).toBeLessThan(PAGE_NAMES.length / 2000);
  });
});

// 2026-12-30: a visitor wrote their street in a dish page's box; it stayed in the URL that analytics read.
describe('an address typed where a dish goes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('leaves the measured URL, and the session stops being recorded', () => {
    expect(withoutCoordinates('https://antojate.uy/plato/pizza?texto=Canelones+1312&cerca=0')).toBe('https://antojate.uy/plato/pizza?cerca=0');
    expect(withoutCoordinates('/buscar?q=Canelones+1312')).toBe('/buscar');
    expect(hasCoordinates('/plato/pizza?texto=Canelones+1312')).toBe(true);
    expect(withoutCoordinates('/buscar?q=agua+600+ml')).toBe('/buscar?q=agua+600+ml');
    expect(hasCoordinates('/plato/pizza?texto=canelones')).toBe(false);
  });

  it('leaves the page_view gtag sends by itself', () => {
    const sent: unknown[] = [];
    const run = new Function('location', 'document', 'gtag', gaPageFieldsScript());
    run({ href: 'https://antojate.uy/buscar?q=Canelones+1312&max=500' }, { referrer: 'https://antojate.uy/plato/pizza?texto=Canelones+1312' }, (...args: unknown[]) =>
      sent.push(args),
    );
    expect(sent).toEqual([['set', { page_location: 'https://antojate.uy/buscar?max=500', page_referrer: 'https://antojate.uy/plato/pizza' }]]);
  });

  it('is counted without the street', () => {
    const gtag = vi.fn();
    const clarity = vi.fn();
    vi.stubGlobal('window', { gtag, clarity, location: { href: 'https://antojate.uy/' } });
    track({ name: 'search', params: { search_term: 'Canelones 1312', filters: '' } });
    expect(gtag).toHaveBeenCalledWith('event', 'search', expect.objectContaining({ search_term: ADDRESS_TERM }));
    expect(clarity).toHaveBeenCalledWith('set', 'search_term', ADDRESS_TERM);
    track({ name: 'search', params: { search_term: 'chivito', filters: '' } });
    expect(gtag).toHaveBeenLastCalledWith('event', 'search', expect.objectContaining({ search_term: 'chivito' }));
  });
});
