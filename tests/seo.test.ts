import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe as group, expect, it } from 'vitest';
import { dishInZoneMetadata, dishMetadata, numbersSentence, soldMost } from '@/lib/dish-seo';
import { describe, fitTitle, pageMetadata } from '@/lib/seo';
import { SITE } from '@/lib/site';

const ramen = { slug: 'ramen', name: 'Ramen', summary: 'Sopa japonesa de fideos en caldo.', drinkType: null };

group('titles and descriptions', () => {
  it('takes the first title that fits whole in a result, and the last when none does', () => {
    expect(fitTitle('Ramen: dónde comer y precios en Uruguay', 'Ramen')).toBe('Ramen: dónde comer y precios en Uruguay');
    expect(fitTitle('x'.repeat(52), 'y'.repeat(51))).toBe('y'.repeat(51));
    expect(fitTitle('x'.repeat(80), 'y'.repeat(70))).toBe('y'.repeat(70));
  });

  it('joins the sentences that fit and never cuts one', () => {
    expect(describe('Uno.', null, false, 'Dos.')).toBe('Uno. Dos.');
    const text = describe('a'.repeat(100), 'b'.repeat(80), 'c'.repeat(40));
    expect(text).toBe(`${'a'.repeat(100)} ${'c'.repeat(40)}`);
  });
});

group('page metadata', () => {
  it('says everything a shared link needs, on every page', () => {
    const meta = pageMetadata({ title: 'Ramen', description: 'Dónde.', path: '/plato/ramen' });
    expect(meta.alternates?.canonical).toBe('/plato/ramen');
    expect(meta.openGraph).toMatchObject({
      type: 'website',
      locale: 'es_UY',
      siteName: 'Antojo',
      url: `${SITE.url}/plato/ramen`,
      title: 'Ramen',
      description: 'Dónde.',
    });
    expect(meta.openGraph?.images).toEqual([
      expect.objectContaining({ url: expect.stringMatching(/^\/og\/plato\/ramen\.jpg\?v=\d+$/), width: 1200, height: 630, type: 'image/jpeg', alt: 'Ramen' }),
    ]);
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image', title: 'Ramen' });
    // An undefined key would erase the layout's robots.
    expect(meta).not.toHaveProperty('robots');
  });

  it('keeps a thin page out of the index, and can borrow the card of another', () => {
    const meta = pageMetadata({ title: 'Buscar', description: 'x', path: '/buscar', index: false, cardOf: '/plato/ramen' });
    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(JSON.stringify(meta.openGraph?.images)).toContain('/og/plato/ramen.jpg');
  });

  it('is what every page uses: one that writes its own openGraph loses the site name and the card', () => {
    const pages = readdirSync('app', { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('page.tsx'));
    expect(pages.length).toBeGreaterThan(20);
    for (const file of pages) {
      const source = readFileSync(join('app', file), 'utf8');
      expect(source, file).toMatch(/\b(pageMetadata|dishMetadata|dishInZoneMetadata|topMetadata|dietMetadata)\(/);
      expect(source, file).not.toMatch(/openGraph:|alternates:/);
    }
  });
});

group('dish pages', () => {
  it('opens with the numbers, the name as written', () => {
    expect(numbersSentence('Coca-Cola', { places: 127, from: 36, median: 150 }, 'de Uruguay')).toBe('Coca-Cola en 127 lugares de Uruguay, desde $36. Precio típico: $150.');
    expect(numbersSentence('Ramen', { places: 1, from: 500, median: 500 }, 'cerca de Pocitos, Montevideo')).toBe('Ramen en 1 lugar cerca de Pocitos, Montevideo, desde $500.');
    expect(numbersSentence('Pizza', { places: 290, from: 70, median: null, atLeast: true }, 'de Montevideo')).toBe('Pizza en al menos 290 lugares de Montevideo, desde $70.');
    expect(numbersSentence('Ramen', { places: 0, from: null, median: null }, 'de Uruguay')).toBe('Ramen de Uruguay: dónde lo venden y a qué precio.');
  });

  it('describes a dish with what it is, and a drink with its own path and verb', () => {
    const numbers = { places: 15, from: 290, median: 680 };
    expect(dishMetadata(ramen, numbers).description).toContain('Sopa japonesa de fideos en caldo.');
    const beer = dishMetadata({ slug: 'ipa', name: 'IPA', summary: '', drinkType: 'cervezas' }, numbers);
    expect(beer.title).toBe('IPA: dónde pedir y precios en Uruguay');
    expect(beer.alternates?.canonical).toBe('/bebida/ipa');
  });

  it('promises no prices for a dish nobody prices', () => {
    const none = { places: 0, from: null, median: null };
    const meta = dishMetadata({ ...ramen, vendors: 0, unpriced: 2 }, none);
    expect(meta.title).toBe('Ramen: dónde comer en Uruguay');
    expect(meta.description).toBe('Ramen en Uruguay: qué locales lo hacen y cómo consultarles. Sopa japonesa de fideos en caldo.');
    // Sold with a price, only not read this time.
    expect(dishMetadata({ ...ramen, vendors: 9, unpriced: 2 }, none).title).toContain('precios');
  });

  it('names the place in a dish-in-zone page', () => {
    const meta = dishInZoneMetadata(ramen, { places: 2, from: 500, median: 600 }, { name: 'Pocitos', label: 'Pocitos, Montevideo', slug: 'pocitos', isCity: false }, false);
    expect(meta.title).toBe('Ramen en Pocitos: dónde comer y precios');
    expect(meta.alternates?.canonical).toBe('/plato/ramen/pocitos');
    expect(meta.robots).toEqual({ index: false, follow: true });
  });

  it('lists the most sold dishes that have a price', () => {
    expect(
      soldMost([
        { name: 'A', median: 100 },
        { name: 'B', median: null },
        { name: 'C', median: 1200 },
      ]),
    ).toBe('Los más vendidos: A ($100), C ($1.200).');
    expect(soldMost([])).toBeNull();
  });
});
