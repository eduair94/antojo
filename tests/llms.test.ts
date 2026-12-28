import { describe, expect, it } from 'vitest';
import { dishIndex } from '@/lib/llms';
import { FULL_MAX_BYTES, byteLength, llmsFullText, llmsText, longDate, type LlmsSnapshot } from '@/lib/llms-text';
import { SITE } from '@/lib/site';

const snapshot: LlmsSnapshot = {
  generatedAt: '2026-12-21T12:00:00.000Z',
  menus: { products: 142899, withMenu: 3171, branches: 4168, priceChanges: 68651, lastReadAt: '2026-12-21T11:39:08.431Z' },
  places: { total: 15090, onApp: 1646, departments: 19, kinds: [{ label: 'Restaurantes', places: 3700 }], shops: [{ label: 'Licorerías y vinotecas', places: 210 }] },
  menuCities: [
    { slug: 'montevideo', name: 'Montevideo', withMenu: 2082, products: 97039 },
    { slug: 'salto', name: 'Salto', withMenu: 51, products: 2032 },
  ],
  placeCities: [{ slug: 'salto', name: 'Salto', department: 'Salto', places: 442 }],
  barrios: [{ slug: 'pocitos', name: 'Pocitos' }],
  dishPages: 3000,
  drinkPages: 362,
  categories: [{ slug: 'pizzas', label: 'Pizzas', dishes: 328, top: [{ name: 'Pizza muzzarella', path: '/plato/pizza-muzzarella', vendors: 300, median: 420 }] }],
  cuisines: [{ slug: 'uruguaya', label: 'Uruguaya', dishes: 500 }],
  curated: [{ name: 'Chivito al pan', path: '/plato/chivito-al-pan', vendors: 200, median: 650, summary: 'Sándwich de lomo.' }],
  exotic: [],
  drinks: [],
};

/** Every markdown link target in a text. */
const links = (text: string) => [...text.matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1]);

describe('llms.txt', () => {
  const text = llmsText(snapshot);

  it('follows llmstxt.org: one H1, then a blockquote summary', () => {
    const lines = text.split('\n');
    expect(lines[0]).toBe(`# ${SITE.name}`);
    expect(lines[2].startsWith('> ')).toBe(true);
    expect(text.match(/^# /gm)).toHaveLength(1);
    expect(text).toContain('## Optional');
  });

  it('prints the counts it was given, in Spanish formatting', () => {
    expect(text).toContain('142.899 productos con precio de 3.171 cartas');
    expect(text).toContain('- Dónde comprar bebidas: licorerías y vinotecas 210, en ');
    expect(text).toContain('15.090 lugares para comer de Google Maps en 19 departamentos');
    expect(text).toContain('Última carta leída: 21 de diciembre de 2026');
  });

  it('leaves the catalog counts out when the catalog did not answer, instead of guessing', () => {
    const offline = llmsText({ ...snapshot, menus: null, places: null, menuCities: [], placeCities: [], barrios: [] });
    expect(offline).not.toMatch(/undefined|NaN|null/);
    expect(offline).not.toContain('cartas de delivery (de');
    expect(offline).toContain('3.000 platos');
  });

  it('links only to absolute URLs of the site or of the catalog API', () => {
    for (const url of links(text)) expect(url, url).toMatch(/^https:\/\//);
    expect(links(text)).toContain(`${SITE.url}/llms-full.txt`);
  });

  it('never names a person or a phone number', () => {
    expect(text).not.toMatch(/\+?598\s?\d|09\d{7}/);
  });
});

describe('llms-full.txt', () => {
  it('adds the full indexes to everything llms.txt says', () => {
    const full = llmsFullText(snapshot);
    expect(full).toContain('## Tipos de comida');
    expect(full).toContain(`[Pocitos](${SITE.url}/barrio/pocitos)`);
    expect(full).toContain(`[Salto](${SITE.url}/restaurantes/salto): 442 lugares.`);
    expect(full).toContain(`- [Chivito al pan](${SITE.url}/plato/chivito-al-pan): 200 lugares, mediana $650. Sándwich de lomo.`);
  });

  it(`stays under ${FULL_MAX_BYTES} bytes with the real dish index`, () => {
    const index = dishIndex();
    expect(index.dishPages).toBeGreaterThan(1000);
    const full = llmsFullText({ ...snapshot, ...index });
    expect(byteLength(full)).toBeLessThanOrEqual(FULL_MAX_BYTES);
    // The bound trims dish lists, never the indexes.
    expect(full).toContain('## Cocinas');
    expect(full).toContain('## Platos destacados');
  });
});

describe('longDate', () => {
  it("uses Uruguay's clock", () => {
    expect(longDate('2026-12-22T02:00:00.000Z')).toBe('21 de diciembre de 2026');
  });
});
