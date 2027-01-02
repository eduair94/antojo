import { describe, expect, it } from 'vitest';
import { sharedPath } from '@/lib/own-tops';
import { countsAsPageView, gaPageFieldsScript, hasCoordinates, isUnrecorded, pageFields, pageTitle, SHARED_TOP_TITLE, withoutCoordinates } from '@/lib/tracking-url';

describe('withoutCoordinates', () => {
  it('drops lat and lng and keeps every other parameter', () => {
    expect(withoutCoordinates('https://antojo.cambio-uruguay.com/buscar?q=pizza&lat=-34.9011&lng=-56.1645&envio=1')).toBe(
      'https://antojo.cambio-uruguay.com/buscar?q=pizza&envio=1',
    );
  });

  it('keeps relative URLs relative', () => {
    expect(withoutCoordinates('/buscar?lat=-34.9&lng=-56.1&q=sushi#r')).toBe('/buscar?q=sushi#r');
  });

  it('drops coordinates behind an HTML-escaped separator (a link copied as &amp;lat=)', () => {
    expect(withoutCoordinates('/buscar?q=pizza&amp;lat=-34.9011&amp;lng=-56.1645&amp;envio=1')).toBe('/buscar?q=pizza&amp%3Benvio=1');
    expect(hasCoordinates('/buscar?q=pizza&amp;lat=-34.9011')).toBe(true);
  });

  it('drops the code of a sign-in link too, and keeps the recorder away from it', () => {
    const link = 'https://antojate.uy/ingresar?volver=%2Ffavoritos&oobCode=secret&mode=signIn';
    expect(withoutCoordinates(link)).toBe('https://antojate.uy/ingresar?volver=%2Ffavoritos&mode=signIn');
    expect(hasCoordinates(link)).toBe(true);
  });

  it('returns URLs without coordinates untouched', () => {
    expect(withoutCoordinates('https://antojo.cambio-uruguay.com/plato/pizza')).toBe('https://antojo.cambio-uruguay.com/plato/pizza');
    expect(withoutCoordinates('/plato/pizza?zona=centro')).toBe('/plato/pizza?zona=centro');
  });
});

describe('hasCoordinates', () => {
  it('spots lat or lng in absolute and relative URLs', () => {
    expect(hasCoordinates('https://antojo.cambio-uruguay.com/buscar?q=a&lat=-34.9')).toBe(true);
    expect(hasCoordinates('/buscar?lng=-56.1')).toBe(true);
    expect(hasCoordinates(new URL('https://antojo.cambio-uruguay.com/buscar?lat=1&lng=2'))).toBe(true);
  });

  it('is false for URLs without them and for empty input', () => {
    expect(hasCoordinates('/buscar?q=lat')).toBe(false);
    expect(hasCoordinates('https://antojo.cambio-uruguay.com/')).toBe(false);
    expect(hasCoordinates(undefined)).toBe(false);
    expect(hasCoordinates(null)).toBe(false);
  });
});

describe('pageFields', () => {
  const page = 'https://antojo.cambio-uruguay.com/buscar?q=pizza&lat=-34.9011&lng=-56.1645';

  it('states the page URL without coordinates', () => {
    expect(pageFields(page, '')).toEqual({ page_location: 'https://antojo.cambio-uruguay.com/buscar?q=pizza' });
  });

  it('keeps the document referrer, without coordinates', () => {
    expect(pageFields('https://antojo.cambio-uruguay.com/plato/pizza', page)).toEqual({
      page_location: 'https://antojo.cambio-uruguay.com/plato/pizza',
      page_referrer: 'https://antojo.cambio-uruguay.com/buscar?q=pizza',
    });
    expect(pageFields('https://antojo.cambio-uruguay.com/', 'https://www.google.com/').page_referrer).toBe('https://www.google.com/');
  });
});

describe('a top a visitor shared', () => {
  const shared = `https://antojate.uy${sharedPath('a'.repeat(20) + '-' + 'b'.repeat(10))}`;
  it('is measured without its address or its title', () => {
    expect(pageFields(`${shared}?x=1`, shared)).toEqual({
      page_location: 'https://antojate.uy/tops/compartido',
      page_referrer: 'https://antojate.uy/tops/compartido',
      page_title: SHARED_TOP_TITLE,
    });
    expect(pageTitle(shared, 'https://antojate.uy/tops', 'El título de otra persona')).toBe(SHARED_TOP_TITLE);
    expect(pageTitle('https://antojate.uy/tops', shared, 'El título de otra persona')).toBe('/tops');
    expect(pageTitle('https://antojate.uy/tops', 'https://antojate.uy/', 'Tops')).toBe('Tops');
  });
  it('is not recorded, like a page with a point', () => {
    expect(isUnrecorded(new URL(shared).pathname)).toBe(true);
    expect(isUnrecorded('/buscar?lat=-34.9&lng=-56.1')).toBe(true);
    expect(isUnrecorded('/avisos#como')).toBe(true);
    expect(isUnrecorded('https://antojate.uy/admin')).toBe(true);
    expect(isUnrecorded('/descuentos-con-tarjeta?vista=mapa')).toBe(true);
    expect(isUnrecorded('/tops/pizzas')).toBe(false);
  });
});

describe('gaPageFieldsScript', () => {
  /** Runs the inline script as the browser would, and returns what it handed to gtag. */
  function run(href: string, referrer: string): unknown[][] {
    const calls: unknown[][] = [];
    const gtag = (...args: unknown[]) => void calls.push(args);
    new Function('gtag', 'location', 'document', gaPageFieldsScript())(gtag, { href }, { referrer });
    return calls;
  }

  it('pins the same page fields as pageFields, before the tag starts', () => {
    const cases: [string, string][] = [
      ['https://antojo.cambio-uruguay.com/buscar?q=pizza&lat=-34.9011&lng=-56.1645&envio=1', ''],
      ['https://antojo.cambio-uruguay.com/buscar?q=pizza&amp;lat=-34.9&amp;lng=-56.1', 'https://www.google.com/'],
      ['https://antojo.cambio-uruguay.com/plato/pizza', 'https://antojo.cambio-uruguay.com/buscar?lat=-34.9&lng=-56.1&q=sushi'],
      ['https://antojate.uy/tops/compartido/abc-def?fbclid=1', 'https://antojate.uy/tops/compartido/otro'],
    ];
    for (const [href, referrer] of cases) expect(run(href, referrer)).toEqual([['set', pageFields(href, referrer)]]);
  });
});

describe('countsAsPageView', () => {
  it('counts a new path, and new parameters on ordinary pages', () => {
    expect(countsAsPageView('/buscar', '/plato/chivito')).toBe(true);
    expect(countsAsPageView('/buscar?q=pizza', '/buscar?q=sushi')).toBe(true);
  });
  it('does not count the map rewriting its own filters and point into the URL', () => {
    expect(countsAsPageView('/mapa?q=milanesa', '/mapa?q=milanesa&max=300')).toBe(false);
    expect(countsAsPageView('/mapa', '/mapa?lat=-34.9&lng=-56.1')).toBe(false);
    expect(countsAsPageView('/mapa?q=x', '/buscar?q=x')).toBe(true);
  });
});
