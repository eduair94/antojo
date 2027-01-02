import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as catalog from '@/lib/catalog';
import { CATEGORY_IMAGES, CUISINE_IMAGES, DIET_IMAGES, DRINK_IMAGES, KIND_IMAGES, topImage } from '@/lib/og/illustrations';
import { cardFor } from '@/lib/og/cards';
import { drawCard } from '@/lib/og/draw';
import { allDishPages } from '@/lib/dish';
import { isEveryday } from '@/lib/dish-facts';
import { cardPath, cardSegments } from '@/lib/og/path';
import { price } from '@/lib/format';
import { clip, drawable, linesAt, titleSize } from '@/lib/og/text';
import * as sharedTops from '@/lib/shared-tops';
import { TOP_FOODS } from '@/lib/tops/foods';

vi.mock('@/lib/catalog', async (original) => {
  const real = await original<typeof catalog>();
  const down = () => vi.fn().mockRejectedValue(new Error('Catalog API 502'));
  return {
    ...real,
    overview: down(),
    placeFacets: down(),
    priceChanges: down(),
    priceStats: down(),
    searchProducts: down(),
    searchPlaceProducts: down(),
    zones: down(),
    vendor: down(),
    place: down(),
  };
});

describe('card addresses', () => {
  it('mirror the page and read back', () => {
    for (const path of [
      '/plato/ramen',
      '/tops/hamburguesas/todas-las-fuentes',
      '/restaurante/bar-tito-123',
      '/mapa',
      '/tops/compartido/00000000000000000000-abcdefghij/1798426396441',
    ]) {
      const address = cardPath(path).split('?')[0].replace('/og/', '');
      expect(`/${cardSegments(address.split('/'))!.join('/')}`).toBe(path);
    }
    expect(cardPath('/')).toMatch(/^\/og\/inicio\.jpg\?v=/);
    expect(cardSegments(['inicio.jpg'])).toEqual([]);
    expect(cardPath('/mapa?lat=-34.9')).not.toContain('lat');
  });

  it('refuse what is not one', () => {
    for (const path of [[], ['ramen'], ['plato', 'ramen.png'], ['..', 'x.jpg'], ['plato', 'a b.jpg'], ['.jpg'], ['a', 'b', 'c', 'd', 'e.jpg']])
      expect(cardSegments(path), path.join('/')).toBeNull();
  });
});

describe('words of a card', () => {
  it('drops what the fonts cannot draw, so nothing is fetched to draw it', () => {
    expect(drawable('🍔 Lo de Ñoño™ — “El 1°” 寿司')).toBe('Lo de Ñoño - "El 1°"');
  });

  it('cuts at a word', () => {
    expect(clip('Bastones de muzzarella', 40)).toBe('Bastones de muzzarella');
    expect(clip('Bastones de muzzarella rebozada', 24)).toBe('Bastones de muzzarella…');
  });

  it('shrinks a long name until it fits', () => {
    expect(titleSize('Ramen', 560, 300)).toBe(120);
    const long = 'Helado de frambuesas bañadas en chocolate con leche y blanco';
    expect(titleSize(long, 560, 300)).toBeLessThan(70);
    expect(linesAt('Supercalifragilistico', 120, 560)).toBe(Infinity);
  });

  it('counts capitals as wider, and gives way to the rest of the card', () => {
    expect(linesAt('API, MCP y skill', 120, 560)).toBe(3);
    expect(titleSize('Burger Time Pocitos', 560, 160)).toBeLessThan(titleSize('Burger Time Pocitos', 560, 300));
  });
});

describe('pictures', () => {
  it('exist for every kind of food, cuisine, drink, place and ranking', () => {
    const images = [CATEGORY_IMAGES, CUISINE_IMAGES, DIET_IMAGES, DRINK_IMAGES, KIND_IMAGES].flatMap((map) => Object.values(map));
    for (const image of [...images, ...TOP_FOODS.map(topImage)]) expect(existsSync(join('public', image)), image).toBe(true);
  });

  it('never paints a ranking by diet with a food the diet leaves out', () => {
    expect(TOP_FOODS.filter(({ slug }) => slug.endsWith('sin-gluten')).map(topImage)).toEqual([DIET_IMAGES['sin-tacc'], DIET_IMAGES['sin-tacc']]);
  });
});

describe('the card of a shared top', () => {
  it('shows its first places by number, for its current version only', async () => {
    const top = { address: 'x', title: 'Mis pizzas', author: 'Ana', intro: null, entries: ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco'].map((name) => ({ name })), updatedAt: 5 };
    const read = vi.spyOn(sharedTops, 'readSharedTop').mockResolvedValue(top);
    const card = await cardFor(['tops', 'compartido', 'x', '5']);
    expect(card).toMatchObject({ lead: 'El top de Ana', title: 'Mis pizzas', visual: { rows: [{ label: 'Uno', mark: '1' }, {}, {}, { label: 'Cuatro', mark: '4' }] } });
    expect((await drawCard(card!)).length).toBeLessThan(300_000);
    expect(await cardFor(['tops', 'compartido', 'x', '4'])).toBeNull();
    read.mockResolvedValue(null);
    expect(await cardFor(['tops', 'compartido', 'x', '5'])).toBeNull();
  }, 30_000);
});

describe('cards', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));

  const HUBS = [
    'platos',
    'exoticos',
    'bebidas',
    'tops',
    'videos',
    'descuentos-con-tarjeta',
    'sin-gluten',
    'vegetariano',
    'vegano',
    'barrios',
    'mapa',
    'abierto-ahora',
    'buscar',
    'restaurantes',
    'cadenas',
    'subas',
    'analiticas',
    'negocios',
    'desarrolladores',
    'privacidad',
    'novedades',
    'acerca',
    'contacto',
    'terminos',
  ];

  it('are drawn for the site pages with the catalog down, light enough for WhatsApp', async () => {
    for (const hub of [null, ...HUBS]) {
      const card = await cardFor(hub ? [hub] : []);
      expect(card, hub ?? 'inicio').not.toBeNull();
      const image = await drawCard(card!);
      expect(await sharp(image).metadata()).toMatchObject({ format: 'jpeg', width: 1200, height: 630 });
      expect(image.length, hub ?? 'inicio').toBeLessThan(300_000);
    }
  }, 60_000);

  it('answer a dish with the last known numbers when the catalog fails, and nothing for a page that does not exist', async () => {
    expect(await cardFor(['plato', 'milanesa-napolitana'])).toMatchObject({ title: 'Milanesa napolitana', figure: { label: 'precio típico' } });
    expect(await cardFor(['cocina', 'italiana'])).toMatchObject({ title: 'Italiana', visual: { type: 'board' } });
    // The app's read failed and one own menu answered: still the index's numbers, not "1 lugar".
    const dish = allDishPages().find((entry) => !entry.curated && !isEveryday(entry) && entry.vendors > 5 && entry.median != null && entry.keys?.size)!;
    const own = { product: { id: 'x', name: [...dish.keys!][0], price: 999, currency: 'UYU' }, place: { id: 'p', name: 'Un local', city: 'montevideo', vendorIds: [] } };
    vi.mocked(catalog.searchPlaceProducts).mockResolvedValue({ items: [own as unknown as catalog.PlaceProductHit], total: 1, page: 1, limit: 100 });
    expect(await cardFor(['plato', dish.slug])).toMatchObject({ detail: `${dish.vendors} lugares en Uruguay`, figure: { value: price(dish.median) } });
    for (const path of [['plato', 'no-existe'], ['cocina', 'toString'], ['constructor'], ['mapa', 'x'], ['vegano', 'no-existe'], ['vegano', 'salto', 'x'], ['tops', 'pizzas', 'x']])
      expect(await cardFor(path), path.join('/')).toBeNull();
  });
});
