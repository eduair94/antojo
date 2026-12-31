import { describe, expect, it } from 'vitest';
import type { Place, PlaceProductHit, ProductHit } from '@/lib/catalog';
import { isWarnedMenu, warnedMenus } from '@/lib/coeliac-menus';

const at = { lat: -34.9101, lng: -56.1501 };
const vendor = (id: string, name: string, point: { lat: number; lng: number } = at) => ({ id, name, ...point }) as ProductHit['vendor'];
const place = (id: string, name: string, extra: Partial<Place> = {}) => ({ id, name, vendorIds: [], closed: null, ...at, ...extra }) as unknown as Place;
const onApp = (seller: ProductHit['vendor'], name: string, description: string | null = null) =>
  ({ product: { id: name, name, section: null, description }, vendor: seller }) as ProductHit;
const onOwn = (seller: Place, name: string, description: string | null = null) =>
  ({ product: { id: name, name, section: null, description }, place: seller }) as unknown as PlaceProductHit;
const TRACES = 'Elaborado sin gluten (puede contener contaminación cruzada)';
const far = { lat: -34.88, lng: -56.09 };

describe('a menu that warns people with coeliac disease', () => {
  it('is one with a warning on any line, not one that only says "sin gluten"', () => {
    const warned = warnedMenus([onApp(vendor('1', 'Tito'), 'Alfajor', TRACES), onApp(vendor('2', 'Lola'), 'Pizza sin gluten')], []);
    expect(isWarnedMenu(warned, { vendor: vendor('1', 'Tito') })).toBe(true);
    expect(isWarnedMenu(warned, { vendor: vendor('2', 'Lola') })).toBe(false);
  });

  it('speaks for the other menu of the place, whichever of the two warns', () => {
    const google = place('g', 'Otro nombre', { vendorIds: ['1'], ...far });
    expect(isWarnedMenu(warnedMenus([onApp(vendor('1', 'Tito'), 'Alfajor', TRACES)], []), { place: google })).toBe(true);
    expect(isWarnedMenu(warnedMenus([], [onOwn(google, 'Alfajor', TRACES)]), { vendor: vendor('1', 'Tito') })).toBe(true);
  });

  it('is found at the same door when the catalog does not link the two', () => {
    const warned = warnedMenus([onApp(vendor('620332', 'Yin Yang'), 'Maicena', TRACES)], []);
    expect(isWarnedMenu(warned, { place: place('517', 'YinYang Café') })).toBe(true);
    expect(isWarnedMenu(warned, { place: place('518', 'YinYang Café', far) })).toBe(false);
    expect(isWarnedMenu(warned, { place: place('519', 'La vecina') })).toBe(false);
    expect(isWarnedMenu(warnedMenus([], [onOwn(place('517', 'YinYang Café'), 'Maicena', TRACES)]), { vendor: vendor('620332', 'Yin Yang') })).toBe(true);
  });

  it('speaks for the other branches of the business, not for another one with a generic name', () => {
    const warned = warnedMenus([onApp(vendor('1', 'La Dulcería De Xime - Carrasco'), 'Brownie', TRACES), onApp(vendor('2', 'Panadería - Centro'), 'Pan', TRACES)], []);
    expect(isWarnedMenu(warned, { place: place('g', 'La Dulcería de Xime', far) })).toBe(true);
    expect(isWarnedMenu(warned, { vendor: vendor('3', 'La Dulcería De Xime - Pocitos', far) })).toBe(true);
    expect(isWarnedMenu(warned, { vendor: vendor('4', 'Panadería - Unión', far) })).toBe(false);
  });

  it('leaves alone a line nobody knows the place of', () => {
    expect(isWarnedMenu(warnedMenus([onApp(vendor('1', 'Tito'), 'Alfajor', TRACES)], []), { place: null })).toBe(false);
  });
});
