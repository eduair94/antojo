import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ProductHit } from '@/lib/catalog';
import { discountFinder } from '@/lib/card-discounts';
import { allDishPages, getDish } from '@/lib/dish';
import type { UnpricedRow } from '@/lib/unpriced';

// The table filters in the browser; what surrounds it is what is tested.
vi.mock('@/components/dish/offer-table', async (original) => ({ ...(await original<object>()), OfferTable: () => null }));
const { DishView } = await import('@/components/dish/dish-view');
const { offerRows } = await import('@/lib/data');

const dish = getDish(allDishPages().find((entry) => !entry.illustration && !entry.curated)!.slug)!;
const PHOTO = 'https://pedidosya.dhmedia.io/image/pedidosya/products/a.jpg?quality=90';
const hit = (vendor: string, price: number) =>
  ({
    product: { id: `p${vendor}`, name: dish.name, price, originalPrice: null, units: null, image: PHOTO, observedAt: '2026-12-26T00:00:00Z' },
    vendor: { id: vendor, name: `Local ${vendor}`, city: 'montevideo', address: null, lat: -34.9, lng: -56.1, distanceMeters: null, deliveryMethods: [], rating: null, url: null },
  }) as unknown as ProductHit;
const hits = [hit('1', 90), hit('2', 110), hit('3', 120)];
const summary = { products: 3, vendors: 3, min: 90, max: 120, avg: 107, median: 110 };
const page = (complete: boolean, unpriced: UnpricedRow[] = [], mapLink?: string) =>
  renderToStaticMarkup(
    createElement(DishView, {
      dish,
      place: 'Montevideo',
      scope: 'en Montevideo',
      path: `/plato/${dish.slug}/montevideo`,
      crumbs: [],
      offers: { ok: true, value: { hits, summary, complete } },
      rows: offerRows(hits),
      mapLink,
      unpriced,
      searchHref: '/buscar',
    }),
  );

describe("a dish's page in a city", () => {
  it('renders the actual map link with the chosen center before hydration', () => {
    const link = `/mapa?plato=${dish.slug}&lat=-34.9059&lng=-56.1913`;
    expect(page(true, [], link)).toContain(`href="${link.replaceAll('&', '&amp;')}"`);
    expect(page(true)).toContain(`href="/mapa?plato=${dish.slug}"`);
  });

  it('shows the median of a list read whole', () => {
    expect(page(true)).toMatch(/Mediana<\/dt><dd[^>]*><a href="#lugares"[^>]*>\$110</);
  });

  it('shows no median, and says the list goes on, when only the cheap end was read', () => {
    const html = page(false);
    expect(html).not.toContain('Mediana</dt>');
    expect(html).toContain('Lugares, al menos</dt>');
    expect(html).toMatch(/La lista trae 3 lugares, empezando por los más baratos/);
  });

  it('explains a total that counts the variants, without calling them dearer', () => {
    const base = getDish(allDishPages().find((entry) => entry.variants > 0 && entry.vendors > 20 && !entry.curated)!.slug)!;
    const html = renderToStaticMarkup(
      createElement(DishView, {
        dish: base,
        scope: 'en Uruguay',
        path: `/plato/${base.slug}`,
        crumbs: [],
        offers: { ok: true, value: { hits, summary, complete: true } },
        rows: offerRows(hits),
        searchHref: '/buscar',
        inCountry: true,
      }),
    );
    expect(html).toContain('el total cuenta también los que venden una variante');
    expect(html).not.toContain('empezando por los más baratos');
  });

  it('lists apart, with its source, a place that makes it and does not publish the price', () => {
    const row = {
      dish: { id: 'd', name: dish.name, readFrom: 'text', sourceUrl: 'https://www.instagram.com/p/x/', publishedAt: '2026-12-20T00:00:00Z', seenAt: '2026-12-27T00:00:00Z' },
      place: { id: '77', name: 'Casa Armenia', street: 'Calle 1', city: 'montevideo', cityName: 'Montevideo', distanceMeters: null, vendorIds: [] },
      branches: 1,
    } as unknown as UnpricedRow;
    const html = page(true, [row]);
    expect(html).toContain('Casa Armenia');
    expect(html).toContain('Sin precio publicado');
    expect(html).toContain('href="https://www.instagram.com/p/x/"');
    // It counts for nothing: three places have a price.
    expect(html).toMatch(/Lugares<\/dt><dd[^>]*><a href="#lugares"[^>]*>3</);
    expect(page(true)).not.toContain('Sin precio publicado');
  });

  it("asks for the main photo at the size it is shown, before the page's other images", () => {
    const hero = page(true).match(/<figure class="overflow-hidden[^>]*><img[^>]*>/)![0];
    // 208 px wide from md, twice that for sharp screens.
    expect(hero).toContain('width=416');
    expect(hero.toLowerCase()).toContain('fetchpriority="high"');
  });
});

describe('the header of a dish many places sell', () => {
  const many = Array.from({ length: 20 }, (_, index) => hit(String(index), 300 + index * 40));
  const wide = { products: 20, vendors: 20, min: 300, max: 1060, avg: 680, median: 680 };
  const header = (slug: string, complete: boolean) => {
    const sold = getDish(slug)!;
    return renderToStaticMarkup(
      createElement(DishView, {
        dish: sold,
        scope: 'en Montevideo',
        path: `/plato/${slug}`,
        crumbs: [],
        offers: { ok: true, value: { hits: many, summary: wide, complete } },
        rows: offerRows(many),
        searchHref: '/buscar',
      }),
    ).split('</header>')[0];
  };

  it('shows between which prices half of them are, with the handles that filter by price', () => {
    expect(header('milanesa-napolitana', true)).toContain('La mitad cobra entre $490 y $870');
  });

  it('draws no bars of the cheap end alone', () => {
    expect(header('milanesa-napolitana', false)).not.toContain('La mitad cobra');
  });

  it("keeps the ranking by people's opinions beside the dish, before the list", () => {
    expect(header('milanesa-napolitana', true)).toMatch(/href="\/tops\/[^"]+"/);
  });
});

describe("a row's kitchen", () => {
  const brownie = { ...hits[0], product: { ...hits[0].product, name: 'Brownie sin gluten' } };

  it('is unchecked unless somebody says who warns people with coeliac disease', () => {
    expect(offerRows([brownie])[0].kitchen).toBe('unread');
    expect(offerRows([brownie], undefined, () => 'warns')[0].kitchen).toBe('warns');
    expect(offerRows([brownie], undefined, () => 'clean')[0].kitchen).toBe('clean');
  });

  it("warns by the line's own words too", () => {
    const traces = { ...brownie, product: { ...brownie.product, description: 'Puede contener trazas de gluten' } };
    expect(offerRows([traces], undefined, () => 'clean')[0]).toMatchObject({ diets: ['sin-tacc'], coeliac: 'trazas', kitchen: 'warns' });
  });

  it('says nothing on a line that is not gluten free', () => {
    const milanesa = { ...hits[0], product: { ...hits[0].product, name: 'Milanesa napolitana', image: null } };
    expect(offerRows([milanesa], undefined, () => 'warns')[0]).not.toHaveProperty('kitchen');
  });
});

describe("a row's card discount", () => {
  const offer = { pct: 25, label: '25\u00a0%', text: 'Visa', days: null, daysKnown: true, cap: null, until: null, kind: 'credit' as const, cards: [] };
  const discounts = discountFinder({
    readAt: null,
    places: [{ name: 'Freddo', lat: -34.9, lng: -56.1, page: null, banks: [{ id: 'oca', bank: 'OCA', offers: [offer] }] }],
    brands: {},
  });

  it('is said beside the price, which stays the same', () => {
    const named = (name: string) => ({ ...hits[0], vendor: { ...hits[0].vendor, name } });
    const [freddo, other] = offerRows([named('Freddo - Portones'), named('La Pasiva')], undefined, undefined, discounts);
    expect(freddo).toMatchObject({ price: 90, cards: { best: '25\u00a0%', banks: ['OCA'] } });
    expect(other).not.toHaveProperty('cards');
  });
});
